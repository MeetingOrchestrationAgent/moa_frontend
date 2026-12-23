/**
 * W01 이벤트를 화면 데이터에 반영하는 순수 함수. React Query 캐시를 고칠 때 쓴다.
 */
import type { Interaction, MeetingDetail, TranscriptSegment } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { compareTranscriptChronology } from '@/shared/model/transcript';
import {
  isNewerEventSequence,
  type InteractionStatusChangedPayload,
  type RealtimeEvent,
  type TranscriptFinalPayload,
  type TranscriptPartialPayload,
} from '@/shared/ws';

// ---------- 회의 상세 (A02) ----------

/**
 * 회의·AI·수집 상태와 질문 잠금(activeInteraction)을 반영한다.
 * A02 를 읽은 시점(lastEventSequence)보다 오래된 이벤트는 버린다. 해당 없는 이벤트면 같은 객체를 돌려준다.
 */
export function applyMeetingEvent(detail: MeetingDetail, event: RealtimeEvent): MeetingDetail {
  if (!isNewerEventSequence(event.eventSequence, detail.lastEventSequence)) return detail;
  const seen = { lastEventSequence: event.eventSequence };
  switch (event.type) {
    case 'MEETING_STATUS_CHANGED': {
      const p = event.payload;
      return {
        ...detail,
        ...seen,
        meetingStatus: p.meetingStatus,
        ...(p.startedAt !== undefined && { startedAt: p.startedAt }),
        ...(p.endedAt !== undefined && { endedAt: p.endedAt }),
        ...(p.rawTranscriptDeleteAt !== undefined && {
          rawTranscriptDeleteAt: p.rawTranscriptDeleteAt,
        }),
      };
    }
    case 'AGENT_STATUS_CHANGED':
      return { ...detail, ...seen, agentStatus: event.payload.agentStatus };
    case 'COLLECTION_STATUS_CHANGED':
      return {
        ...detail,
        ...seen,
        collectionStatus: event.payload.collectionStatus,
        consentSatisfied: event.payload.consentSatisfied,
      };
    case 'INTERACTION_STATUS_CHANGED': {
      const { interactionId, status } = event.payload;
      const active = detail.activeInteraction ?? null;
      if (isInteractionFinished(status)) {
        return {
          ...detail,
          ...seen,
          activeInteraction: active?.interactionId === interactionId ? null : active,
        };
      }
      return { ...detail, ...seen, activeInteraction: { interactionId, status } };
    }
    default:
      return detail;
  }
}

// ---------- 전사 (A16 + TRANSCRIPT_*) ----------

export interface TranscriptState {
  /** 확정 전사. 발화 시작 시각순, seq 중복 없음 */
  segments: TranscriptSegment[];
  /** 아직 확정되지 않은 발언. utteranceId 당 하나 */
  partials: TranscriptPartialPayload[];
}

export const emptyTranscript: TranscriptState = { segments: [], partials: [] };

export function lastSeq(state: TranscriptState): number {
  return state.segments.reduce((latest, segment) => Math.max(latest, segment.seq), 0);
}

/** A16 결과나 확정 이벤트를 합친다. 같은 seq 는 새 값으로 바꾼다 */
export function mergeSegments(state: TranscriptState, items: TranscriptSegment[]): TranscriptState {
  if (items.length === 0) return state;
  const bySeq = new Map(state.segments.map((s) => [s.seq, s]));
  for (const s of items) bySeq.set(s.seq, s);
  return { ...state, segments: [...bySeq.values()].sort(compareTranscriptChronology) };
}

/** 같은 발언의 중간 전사는 최신 값으로 덮어쓴다 */
export function applyPartial(state: TranscriptState, p: TranscriptPartialPayload): TranscriptState {
  const i = state.partials.findIndex((x) => x.utteranceId === p.utteranceId);
  const partials =
    i === -1 ? [...state.partials, p] : state.partials.map((x, j) => (j === i ? p : x));
  return { ...state, partials };
}

/** 확정 전사가 오면 같은 발언의 중간 전사를 지운다 */
export function applyFinal(state: TranscriptState, f: TranscriptFinalPayload): TranscriptState {
  return mergeSegments(
    { ...state, partials: state.partials.filter((x) => x.utteranceId !== f.utteranceId) },
    [f.segment],
  );
}

// ---------- 문답 (A14 + INTERACTION_STATUS_CHANGED) ----------

const DIGITS = /^\d+$/;

/** 명세에 A14 정렬 순서가 없어 interactionId(서버 bigint 순번) 오름차순으로 둔다 */
export function sortInteractions<T extends Pick<Interaction, 'interactionId'>>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const x = a.interactionId;
    const y = b.interactionId;
    if (DIGITS.test(x) && DIGITS.test(y)) return BigInt(x) < BigInt(y) ? -1 : x === y ? 0 : 1;
    return x < y ? -1 : x === y ? 0 : 1;
  });
}

/**
 * 목록의 상태만 바꾼다. 목록에 없는 문답이면 known=false (다른 참석자의 음성 호출 등 → 목록을 다시 읽는다)
 */
export function applyInteractionStatus(
  list: Interaction[],
  p: InteractionStatusChangedPayload,
): { list: Interaction[]; known: boolean } {
  const i = list.findIndex((x) => x.interactionId === p.interactionId);
  if (i === -1) return { list, known: false };
  return {
    list: list.map((x, j) => (j === i ? { ...x, status: p.status } : x)),
    known: true,
  };
}
