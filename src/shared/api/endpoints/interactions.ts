import type {
  Interaction,
  InteractionChannel,
  InteractionDetail,
  InteractionStatus,
  InvocationType,
} from '@/shared/model';
import { api } from '../client';
import type { CursorPage, CursorParams } from '../types';

const enc = encodeURIComponent;

export type AskRequest = { channel: 'VOICE' } | { channel: 'CHAT'; questionText: string };

export interface AskResponse {
  interactionId: string;
  meetingId: string;
  channel: InteractionChannel;
  invocationType: InvocationType;
  status: InteractionStatus;
}

/**
 * A12. 질문 접수. 음성 {channel: VOICE}(AI 호출 버튼), 채팅 {channel: CHAT, questionText}.
 * Idempotency-Key 는 필수다. 같은 요청을 다시 보낼 때는 같은 키를 써야 같은 interactionId 를 돌려받는다.
 * 다른 질문이 잠금을 잡고 있으면 409 INTERACTION_IN_PROGRESS.
 */
export function askQuestion(meetingId: string, body: AskRequest, idempotencyKey: string) {
  return api.post<AskResponse>(`/v1/meetings/${enc(meetingId)}/interactions`, body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

/** A13. 진행 중인 질문을 중단한다. 질문자 본인 또는 회의 관리자. 끝난 답변이면 409 */
export function cancelInteraction(meetingId: string, interactionId: string) {
  return api.post<{ interactionId: string; status: InteractionStatus }>(
    `/v1/meetings/${enc(meetingId)}/interactions/${enc(interactionId)}/cancel`,
  );
}

/** A14. 문답 목록 */
export function listInteractions(
  meetingId: string,
  params: CursorParams & { channel?: InteractionChannel } = {},
  signal?: AbortSignal,
) {
  return api.get<CursorPage<Interaction>>(`/v1/meetings/${enc(meetingId)}/interactions`, {
    query: { cursor: params.cursor, size: params.size, channel: params.channel },
    signal,
  });
}

/** A15. 질문·답변·처리 상태·답변 근거 */
export function getInteraction(meetingId: string, interactionId: string, signal?: AbortSignal) {
  return api.get<InteractionDetail>(
    `/v1/meetings/${enc(meetingId)}/interactions/${enc(interactionId)}`,
    { signal },
  );
}
