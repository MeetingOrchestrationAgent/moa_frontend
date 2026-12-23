import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { isApiError } from '@/shared/api';
import { meetingSse } from '@/shared/ws/sse';
import { fixtureTransport } from '@/shared/api/fixtures/liveStore';
import { env } from '@/shared/config/env';
import type { Interaction, MeetingDetail, Participant } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { connectMeeting, type ConnectionState, type RealtimeEvent } from '@/shared/ws';
import { meetingKeys } from '../meetingQueries';
import { liveKeys, loadTranscriptsAfter } from './liveQueries';
import {
  applyFinal,
  applyInteractionStatus,
  applyMeetingEvent,
  applyPartial,
  lastSeq,
  mergeSegments,
  type TranscriptState,
} from './liveState';

function transport() {
  // import.meta.env.DEV 를 직접 써야 프로덕션 빌드에서 가짜 이벤트 흐름이 빠진다
  return import.meta.env.DEV && env.useFixtures ? fixtureTransport : meetingSse;
}

/** 다시 시도해도 소용없는 티켓 오류 (로그인 만료·권한 없음·회의 없음) */
const isFatal = (e: unknown) => isApiError(e) && [401, 403, 404].includes(e.status);

/**
 * W01 연결. 종료되지 않은 회의(REGISTERED·ACTIVE·ENDING)에서 연다.
 * 이벤트를 React Query 캐시(회의 상세·전사·문답)에 반영하고, 다시 연결되면 놓친 변경을 다시 읽는다.
 */
export function useMeetingLive(meeting: MeetingDetail): ConnectionState | null {
  const qc = useQueryClient();
  const { meetingId } = meeting;
  // 종료 처리 중(ENDING)까지 연다. 종료된 회의(ENDED)는 화면이 다시 읽어서 확인한다 (요약·종료 후 채팅)
  const enabled = meeting.meetingStatus !== 'COMPLETED';
  const [state, setState] = useState<ConnectionState | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const onEvent = (e: RealtimeEvent) => {
      switch (e.type) {
        case 'MEETING_STATUS_CHANGED':
        case 'AGENT_STATUS_CHANGED':
        case 'COLLECTION_STATUS_CHANGED':
          qc.setQueryData<MeetingDetail>(meetingKeys.detail(meetingId), (d) =>
            d ? applyMeetingEvent(d, e) : d,
          );
          break;
        case 'INTERACTION_STATUS_CHANGED': {
          qc.setQueryData<MeetingDetail>(meetingKeys.detail(meetingId), (d) =>
            d ? applyMeetingEvent(d, e) : d,
          );
          let known = false;
          qc.setQueryData<Interaction[]>(liveKeys.interactions(meetingId), (old) => {
            if (!old) return old;
            const r = applyInteractionStatus(old, e.payload);
            known = r.known;
            return r.list;
          });
          const finished = isInteractionFinished(e.payload.status);
          // 처음 보는 문답(다른 참석자의 호출 등)이거나 답변이 끝났으면 질문·답변 글을 다시 읽는다
          if (!known || finished) {
            void qc.invalidateQueries({ queryKey: liveKeys.interactions(meetingId), exact: true });
          }
          if (finished) {
            void qc.invalidateQueries({
              queryKey: liveKeys.interaction(meetingId, e.payload.interactionId),
            });
          }
          break;
        }
        case 'TRANSCRIPT_PARTIAL':
          qc.setQueryData<TranscriptState>(liveKeys.transcripts(meetingId), (s) =>
            s ? applyPartial(s, e.payload) : s,
          );
          break;
        case 'TRANSCRIPT_FINAL': {
          const speakerId = e.payload.segment.speakerParticipantId;
          const participantsKey = liveKeys.participants(meetingId);
          const participants = qc.getQueryData<Participant[]>(participantsKey);
          if (
            speakerId &&
            participants &&
            !participants.some((person) => person.participantId === speakerId)
          ) {
            void qc.invalidateQueries({ queryKey: participantsKey });
          }
          const key = liveKeys.transcripts(meetingId);
          const apply = () =>
            qc.setQueryData<TranscriptState>(key, (s) => (s ? applyFinal(s, e.payload) : s));
          // 초기 목록을 읽는 사이 수신된 발언도 조회 결과와 병합한다.
          const query = qc.getQueryCache().find({ queryKey: key, exact: true });
          if (query?.state.fetchStatus === 'fetching') void query.promise?.then(apply, () => {});
          apply();
          break;
        }
        case 'PARTICIPANT_CHANGED':
          void qc.invalidateQueries({ queryKey: liveKeys.participants(meetingId) });
          break;
        case 'SUMMARY_STATUS_CHANGED':
          void qc.invalidateQueries({ queryKey: liveKeys.summary(meetingId) });
          break;
      }
    };

    let syncing = false;
    let stopped = false;
    const refresh = async () => {
      void qc.invalidateQueries({ queryKey: meetingKeys.detail(meetingId), exact: true });
      void qc.invalidateQueries({ queryKey: liveKeys.interactions(meetingId), exact: true });
      void qc.invalidateQueries({ queryKey: liveKeys.participants(meetingId), exact: true });
      if (syncing) return;
      const key = liveKeys.transcripts(meetingId);
      const query = qc.getQueryCache().find({ queryKey: key, exact: true });
      if (!query) return;
      syncing = true;
      try {
        // 끊긴 동안 확정된 전사를 마지막 seq 뒤부터 채운다. 남은 중간 전사는 버린다
        if (query.state.fetchStatus === 'fetching') await query.promise;
        const current = qc.getQueryData<TranscriptState>(key);
        if (!current || stopped) return;
        const missed = await loadTranscriptsAfter(meetingId, lastSeq(current));
        if (stopped) return;
        qc.setQueryData<TranscriptState>(liveKeys.transcripts(meetingId), (s) =>
          s ? mergeSegments({ ...s, partials: [] }, missed) : s,
        );
      } catch {
        if (!stopped) void qc.invalidateQueries({ queryKey: liveKeys.transcripts(meetingId) });
      } finally {
        syncing = false;
      }
    };

    // 스트림 첫 바이트가 터널에서 지연되는 동안에도 저장된 전사를 표시한다.
    let poll: ReturnType<typeof setInterval> | undefined;
    const disconnect = connectMeeting({
      meetingId,
      transport: transport(),
      onEvent,
      onState: (next) => {
        setState(next);
        clearInterval(poll);
        if (next === 'open') void refresh();
        if (next === 'connecting' || next === 'reconnecting') {
          poll = setInterval(() => void refresh(), 5000);
        }
      },
      isFatal,
    });
    return () => {
      stopped = true;
      clearInterval(poll);
      disconnect();
    };
  }, [qc, meetingId, enabled]);

  return enabled ? state : null;
}
