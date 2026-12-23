import { toInteraction, toInteractionStatus } from '@/shared/api/endpoints';
import type { Interaction, InteractionStatus } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import type { SseMessage } from '@/shared/sse';
import { sortInteractions } from './liveState';

/**
 * 백엔드 회의 이벤트 스트림(GET /meetings/{id}/events, SSE)의 채팅 이벤트.
 * 명세 W01 과 이름·모양이 달라 따로 둔다 (moa_backend docs/meeting-chat.md).
 */
export type ChatStreamEvent =
  | { type: 'READY' }
  | { type: 'INTERACTION_CREATED'; interaction: Interaction }
  | { type: 'AI_CHUNK'; interactionId: string; offset: number; delta: string }
  | { type: 'AI_DONE' | 'INTERACTION_FAILED'; interactionId: string; status: InteractionStatus }
  | { type: 'INTERACTION_CANCELED'; interaction: Interaction };

export function parseChatEvent(message: SseMessage, meetingId: string): ChatStreamEvent | null {
  let data: Record<string, unknown>;
  try {
    data = message.data ? (JSON.parse(message.data) as Record<string, unknown>) : {};
  } catch {
    return null;
  }
  switch (message.event) {
    case 'READY':
      return { type: 'READY' };
    case 'INTERACTION_CREATED':
    case 'INTERACTION_CANCELED':
      if (data.interactionId == null) return null;
      return { type: message.event, interaction: toInteraction(data, meetingId) };
    case 'AI_CHUNK':
      if (data.interactionId == null || typeof data.delta !== 'string') return null;
      return {
        type: 'AI_CHUNK',
        interactionId: String(data.interactionId),
        offset: Number(data.offset ?? 0),
        delta: data.delta,
      };
    case 'AI_DONE':
    case 'INTERACTION_FAILED':
      if (data.interactionId == null) return null;
      return {
        type: message.event,
        interactionId: String(data.interactionId),
        status: toInteractionStatus(
          data.status ?? (message.event === 'AI_DONE' ? 'COMPLETED' : 'FAILED'),
        ),
      };
    default:
      return null;
  }
}

/** 새 문답을 넣거나 이미 있으면 서버 값으로 덮는다. 스트리밍으로 더 길어진 답변은 지키지 않는다 */
export function upsertInteraction(list: Interaction[], next: Interaction): Interaction[] {
  const i = list.findIndex((x) => x.interactionId === next.interactionId);
  if (i === -1) return sortInteractions([...list, next]);
  const prev = list[i]!;
  const merged: Interaction = {
    ...prev,
    ...next,
    // 접수 이벤트의 빈 답변이 이미 받은 조각을 지우지 않게 한다
    answerText:
      (next.answerText ?? '').length >= (prev.answerText ?? '').length
        ? next.answerText
        : prev.answerText,
  };
  return list.map((x, k) => (k === i ? merged : x));
}

export interface ChunkResult {
  list: Interaction[];
  /** 모르는 문답이거나 중간 조각을 놓쳐서 다시 읽어야 함 */
  resync: boolean;
}

/**
 * AI_CHUNK 를 답변에 붙인다. offset 은 자바스크립트 문자열 길이 기준 시작 위치다.
 * 이미 받은 부분은 건너뛰고, 간격이 생기면 resync. 끝난 답변의 뒤늦은 조각은 무시한다.
 */
export function applyChunk(
  list: Interaction[],
  chunk: { interactionId: string; offset: number; delta: string },
): ChunkResult {
  const i = list.findIndex((x) => x.interactionId === chunk.interactionId);
  if (i === -1) return { list, resync: true };
  const prev = list[i]!;
  if (isInteractionFinished(prev.status)) return { list, resync: false };
  const current = prev.answerText ?? '';
  if (chunk.offset > current.length) return { list, resync: true };
  const end = chunk.offset + chunk.delta.length;
  if (end <= current.length) return { list, resync: false };
  const answerText = current + chunk.delta.slice(current.length - chunk.offset);
  const next: Interaction = { ...prev, answerText, status: 'GENERATING' };
  return { list: list.map((x, k) => (k === i ? next : x)), resync: false };
}

/** 끝 상태를 반영한다. 최종 답변과 출처는 상세를 다시 읽어 맞춘다 */
export function applyFinished(
  list: Interaction[],
  interactionId: string,
  status: InteractionStatus,
): Interaction[] {
  return list.map((x) => (x.interactionId === interactionId ? { ...x, status } : x));
}
