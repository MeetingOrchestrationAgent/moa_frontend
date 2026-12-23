import type { QueryClient } from '@tanstack/react-query';
import type { Interaction, MeetingDetail, Participant } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import type { RealtimeEvent } from '@/shared/ws';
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

/**
 * W01 회의 이벤트를 React Query 캐시(회의 상세·전사·문답)에 반영하는 함수와,
 * 다시 연결됐을 때 놓친 변경을 다시 읽는 함수. WebSocket(가짜 데이터)과 SSE(moa_backend)가 함께 쓴다.
 */
export function createMeetingEventHandlers(qc: QueryClient, meetingId: string) {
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
        if (speakerId && participants && !participants.some((person) => person.participantId === speakerId)) {
          void qc.invalidateQueries({ queryKey: participantsKey });
        }
        const key = liveKeys.transcripts(meetingId);
        const apply = () => qc.setQueryData<TranscriptState>(key, (s) =>
          s ? applyFinal(s, e.payload) : s,
        );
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

  const onReconnected = async () => {
    void qc.invalidateQueries({ queryKey: meetingKeys.detail(meetingId), exact: true });
    void qc.invalidateQueries({ queryKey: liveKeys.interactions(meetingId), exact: true });
    void qc.invalidateQueries({ queryKey: liveKeys.participants(meetingId), exact: true });
    void qc.invalidateQueries({ queryKey: liveKeys.summary(meetingId), exact: true });
    const key = liveKeys.transcripts(meetingId);
    const query = qc.getQueryCache().find({ queryKey: key, exact: true });
    if (!query) return;
    try {
      if (query.state.fetchStatus === 'fetching') await query.promise;
      const current = qc.getQueryData<TranscriptState>(key);
      if (!current) return;
      // 끊긴 동안 확정된 전사를 마지막 seq 뒤부터 채운다. 남은 중간 전사는 버린다
      const missed = await loadTranscriptsAfter(meetingId, lastSeq(current));
      qc.setQueryData<TranscriptState>(liveKeys.transcripts(meetingId), (s) =>
        s ? mergeSegments({ ...s, partials: [] }, missed) : s,
      );
    } catch {
      void qc.invalidateQueries({ queryKey: liveKeys.transcripts(meetingId) });
    }
  };

  return { onEvent, onReconnected };
}
