import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { isApiError } from '@/shared/api';
import { issueEventsTicket } from '@/shared/api/endpoints';
import { fixtureTransport } from '@/shared/api/fixtures/liveStore';
import { env } from '@/shared/config/env';
import type { Interaction, MeetingDetail } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import {
  connectMeeting,
  createWebSocketTransport,
  type ConnectionState,
  type RealtimeEvent,
} from '@/shared/ws';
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
  return import.meta.env.DEV && env.useFixtures
    ? fixtureTransport
    : createWebSocketTransport(env.wsBaseUrl);
}

/** 다시 시도해도 소용없는 티켓 오류 (로그인 만료·권한 없음·회의 없음·서버에 아직 없는 기능) */
const isFatal = (e: unknown) => isApiError(e) && [401, 403, 404, 501].includes(e.status);

/**
 * W01 연결. 종료되지 않은 회의(REGISTERED·ACTIVE·ENDING)에서 연다.
 * 이벤트를 React Query 캐시(회의 상세·전사·문답)에 반영하고, 다시 연결되면 놓친 변경을 다시 읽는다.
 */
export function useMeetingLive(meeting: MeetingDetail): ConnectionState | null {
  const qc = useQueryClient();
  const { meetingId } = meeting;
  // 종료 처리 중(ENDING)까지 연다. 종료된 회의(ENDED)는 화면이 다시 읽어서 확인한다 (요약·종료 후 채팅)
  const enabled = meeting.meetingStatus !== 'ENDED';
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
        case 'TRANSCRIPT_FINAL':
          qc.setQueryData<TranscriptState>(liveKeys.transcripts(meetingId), (s) =>
            s ? applyFinal(s, e.payload) : s,
          );
          break;
        case 'PARTICIPANT_CHANGED':
          void qc.invalidateQueries({ queryKey: liveKeys.participants(meetingId) });
          break;
        case 'SUMMARY_STATUS_CHANGED':
          void qc.invalidateQueries({ queryKey: liveKeys.summary(meetingId) });
          break;
      }
    };

    const onReconnected = async () => {
      void qc.invalidateQueries({ queryKey: meetingKeys.detail(meetingId), exact: true });
      void qc.invalidateQueries({ queryKey: liveKeys.interactions(meetingId), exact: true });
      const current = qc.getQueryData<TranscriptState>(liveKeys.transcripts(meetingId));
      if (!current) return;
      try {
        // 끊긴 동안 확정된 전사를 마지막 seq 뒤부터 채운다. 남은 중간 전사는 버린다
        const missed = await loadTranscriptsAfter(meetingId, lastSeq(current));
        qc.setQueryData<TranscriptState>(liveKeys.transcripts(meetingId), (s) =>
          s ? mergeSegments({ ...s, partials: [] }, missed) : s,
        );
      } catch {
        void qc.invalidateQueries({ queryKey: liveKeys.transcripts(meetingId) });
      }
    };

    return connectMeeting({
      meetingId,
      getTicket: issueEventsTicket,
      transport: transport(),
      onEvent,
      onState: setState,
      onReconnected: () => void onReconnected(),
      isFatal,
    });
  }, [qc, meetingId, enabled]);

  return enabled ? state : null;
}
