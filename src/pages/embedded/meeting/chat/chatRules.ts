import type {
  EvidenceSourceType,
  Interaction,
  InteractionStatus,
  MeetingDetail,
} from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';

type MeetingState = Pick<
  MeetingDetail,
  'agentStatus' | 'collectionStatus' | 'activeInteraction' | 'myParticipantId' | 'myRole'
>;

/** 회의의 질문 잠금. MVP 는 회의별 한 건 (명세 A12 비고) */
export function activeInteractionId(m: Pick<MeetingDetail, 'activeInteraction'>): string | null {
  const a = m.activeInteraction;
  return a && !isInteractionFinished(a.status) ? a.interactionId : null;
}

/** AI 호출(A12 VOICE)을 막는 이유. 쓸 수 있으면 null. 음성 호출은 COLLECTING 에서만 허용 */
export function voiceBlockReason(m: MeetingState): string | null {
  if (m.agentStatus !== 'CONNECTED') return 'AI 가 회의에 연결된 뒤 호출할 수 있습니다.';
  if (m.collectionStatus !== 'COLLECTING')
    return '음성을 수집하는 중에만 AI 를 호출할 수 있습니다.';
  if (activeInteractionId(m))
    return '다른 질문에 답하는 중입니다. 답변이 끝나면 호출할 수 있습니다.';
  return null;
}

/** 채팅 질문(A12 CHAT)을 막는 이유. 채팅은 마이크 수집 없이 접수한다 */
export function chatBlockReason(m: MeetingState): string | null {
  if (activeInteractionId(m)) return '다른 질문에 답하는 중입니다. 답변이 끝나면 보낼 수 있습니다.';
  return null;
}

/** E-05a 안내. 종료된 회의는 채팅만 받는다 (이슈 #17 결정) */
export const ENDED_HINT =
  '회의가 종료되어 음성 호출은 쓸 수 없습니다. 이 회의와 프로젝트의 이전 회의를 바탕으로 답변합니다.';
export const ENDED_BUSY = '이전 질문에 답하는 중입니다. 답변이 끝나면 보낼 수 있습니다.';

/** 답변 중단(A13): 질문자 본인 또는 회의 관리자, 아직 끝나지 않은 문답 */
export function canCancel(
  m: MeetingState,
  i: Pick<Interaction, 'askedByParticipantId' | 'status'>,
) {
  if (isInteractionFinished(i.status) || i.status === 'CANCELING') return false;
  return m.myRole === 'HOST' || i.askedByParticipantId === m.myParticipantId;
}

/** 답변 쪽 머리 글자. 끝난 답변은 시각을 쓴다 */
export const ANSWER_STATUS_LABEL: Record<InteractionStatus, string | null> = {
  QUEUED: '질문 접수',
  LISTENING: '질문을 듣는 중',
  GENERATING: '답변 생성 중',
  SPEAKING: '답변 중',
  CANCELING: '중단하는 중',
  CANCELED: null,
  COMPLETED: null,
  FAILED: null,
};

export function isAnswerInProgress(status: InteractionStatus) {
  return ANSWER_STATUS_LABEL[status] !== null;
}

/** 근거 출처 이름. 명세 Evidence 에는 출처 종류·ID·URL 만 있다 */
export const EVIDENCE_LABEL: Record<EvidenceSourceType, string> = {
  TRANSCRIPT: '회의 전사 기록',
  SUMMARY: '회의 요약',
  EXTERNAL: '외부 자료',
  DOCUMENT: '문서',
};

/** 링크 글자: 도메인만 */
export function urlHost(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/** 새 Idempotency-Key. 같은 질문을 다시 보낼 때는 같은 키를 다시 쓴다 */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
