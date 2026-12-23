import type {
  Evidence,
  Interaction,
  InteractionChannel,
  InteractionDetail,
  InteractionStatus,
  InvocationType,
} from '@/shared/model';
import { INTERACTION_STATUSES } from '@/shared/model';
import { api } from '../client';
import type { CursorPage, CursorParams } from '../types';

const enc = encodeURIComponent;

/**
 * 백엔드 채팅 구현(moa_backend #6)은 명세와 상태 값·ID 형식·필드 이름이 다르다.
 * 화면은 명세 모델을 쓰고, 서버 응답은 여기서만 바꾼다. 이미 명세 모양인 응답(가짜 데이터)은 그대로 통과한다.
 */
const BACKEND_STATUS: Record<string, InteractionStatus> = {
  COLLECTING: 'LISTENING',
  PROCESSING: 'GENERATING',
  CANCELLED: 'CANCELED',
};

export function toInteractionStatus(raw: unknown): InteractionStatus {
  const s = String(raw);
  if (s in BACKEND_STATUS) return BACKEND_STATUS[s]!;
  return (INTERACTION_STATUSES as readonly string[]).includes(s)
    ? (s as InteractionStatus)
    : 'FAILED';
}

const idOf = (v: unknown) =>
  (v === null || v === undefined ? v : String(v)) as string | null | undefined;

type RawRecord = Record<string, unknown>;

export function toInteraction(raw: RawRecord, meetingId: string): Interaction {
  const asker =
    raw.askedByParticipantId !== undefined ? raw.askedByParticipantId : raw.askerParticipantId;
  return {
    ...(raw as Partial<Interaction>),
    interactionId: String(raw.interactionId),
    meetingId: (raw.meetingId as string | undefined) ?? meetingId,
    askedByParticipantId: idOf(asker),
    channel: (raw.channel as InteractionChannel | undefined) ?? 'CHAT',
    invocationType: (raw.invocationType as InvocationType | undefined) ?? 'CHAT',
    status: toInteractionStatus(raw.status),
  };
}

function toEvidence(raw: RawRecord): Evidence {
  return {
    ...(raw as Partial<Evidence>),
    evidenceId: String(raw.evidenceId ?? raw.id),
    sourceType: raw.sourceType as Evidence['sourceType'],
    sourceId: idOf(raw.sourceId),
    sourceUrl: (raw.sourceUrl as string | null | undefined) ?? null,
    available: (raw.available as boolean | undefined) ?? true,
  };
}

/** 백엔드 상세는 { interaction, evidence } 로 한 단계 감싼다 */
export function toInteractionDetail(raw: RawRecord, meetingId: string): InteractionDetail {
  const body = (raw.interaction as RawRecord | undefined) ?? raw;
  const evidence = (raw.evidence as RawRecord[] | undefined) ?? [];
  return { ...toInteraction(body, meetingId), evidence: evidence.map(toEvidence) };
}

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
export async function askQuestion(meetingId: string, body: AskRequest, idempotencyKey: string) {
  const raw = await api.post<RawRecord>(`/v1/meetings/${enc(meetingId)}/interactions`, body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  const i = toInteraction(raw, meetingId);
  return {
    ...i,
    channel: (raw.channel as InteractionChannel | undefined) ?? body.channel,
    invocationType:
      (raw.invocationType as InvocationType | undefined) ??
      (body.channel === 'CHAT' ? 'CHAT' : 'BUTTON'),
  } satisfies AskResponse;
}

/** A13. 진행 중인 질문을 중단한다. 질문자 본인 또는 회의 관리자. 끝난 답변이면 409 */
export async function cancelInteraction(meetingId: string, interactionId: string) {
  const raw = await api.post<RawRecord>(
    `/v1/meetings/${enc(meetingId)}/interactions/${enc(interactionId)}/cancel`,
  );
  return { interactionId: String(raw.interactionId), status: toInteractionStatus(raw.status) };
}

/** A14. 문답 목록 */
export async function listInteractions(
  meetingId: string,
  params: CursorParams & { channel?: InteractionChannel } = {},
  signal?: AbortSignal,
): Promise<CursorPage<Interaction>> {
  const page = await api.get<{ items: RawRecord[]; nextCursor: unknown }>(
    `/v1/meetings/${enc(meetingId)}/interactions`,
    { query: { cursor: params.cursor, size: params.size, channel: params.channel }, signal },
  );
  return {
    items: page.items.map((i) => toInteraction(i, meetingId)),
    nextCursor: (idOf(page.nextCursor) ?? null) as string | null,
  };
}

/** A15. 질문·답변·처리 상태·답변 근거 */
export async function getInteraction(
  meetingId: string,
  interactionId: string,
  signal?: AbortSignal,
): Promise<InteractionDetail> {
  const raw = await api.get<RawRecord>(
    `/v1/meetings/${enc(meetingId)}/interactions/${enc(interactionId)}`,
    { signal },
  );
  return toInteractionDetail(raw, meetingId);
}
