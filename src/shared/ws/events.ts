/**
 * W01 실시간 이벤트 계약 (C-09).
 * 출처: [API 명세서] v1 「4. 실시간 이벤트 · Embedded Apps SDK」 이벤트 표.
 * 이벤트를 추가·변경할 때는 명세 표를 먼저 고치고, 이 파일과 백엔드 Java DTO 를 같이 바꾼다.
 *
 * 선택 필드(명세의 `?`)는 서버가 null 로 보내거나 생략할 수 있어 `?: T | null` 로 받는다.
 */
import type { Id } from '@/shared/api';
import type {
  AgentStatus,
  CollectionStatus,
  InteractionStatus,
  MeetingStatus,
  SummaryStatus,
  TranscriptSegment,
} from '@/shared/model';

export const REALTIME_EVENT_TYPES = [
  'MEETING_STATUS_CHANGED',
  'AGENT_STATUS_CHANGED',
  'COLLECTION_STATUS_CHANGED',
  'PARTICIPANT_CHANGED',
  'TRANSCRIPT_PARTIAL',
  'TRANSCRIPT_FINAL',
  'INTERACTION_STATUS_CHANGED',
  'SUMMARY_STATUS_CHANGED',
] as const;
export type RealtimeEventType = (typeof REALTIME_EVENT_TYPES)[number];

/** 대상: 해당 회의 참석자 */
export interface MeetingStatusChangedPayload {
  meetingStatus: MeetingStatus;
  startedAt?: string | null;
  endedAt?: string | null;
  rawTranscriptDeleteAt?: string | null;
}

/** 대상: 해당 회의 참석자 */
export interface AgentStatusChangedPayload {
  agentStatus: AgentStatus;
  reasonCode?: string | null;
}

/** 대상: 해당 회의 참석자 */
export interface CollectionStatusChangedPayload {
  collectionStatus: CollectionStatus;
  consentSatisfied: boolean;
  reasonCode?: string | null;
}

/** 대상: 해당 회의 참석자 */
export interface ParticipantChangedPayload {
  participantId: Id;
  isPresent: boolean;
}

/** 대상: 전사 열람 권한이 있는 참석자. 같은 utteranceId 의 최신 값으로 덮어쓴다 */
export interface TranscriptPartialPayload {
  utteranceId: string;
  text: string;
  speakerParticipantId?: Id | null;
  startedAt: string;
}

/** 대상: 전사 열람 권한이 있는 참석자. 같은 utteranceId 의 부분 전사를 대체한다 */
export interface TranscriptFinalPayload {
  utteranceId: string;
  segment: TranscriptSegment;
}

/** 대상: 음성 문답은 회의 참석자, 개인 채팅은 질문자 */
export interface InteractionStatusChangedPayload {
  interactionId: Id;
  status: InteractionStatus;
  reasonCode?: string | null;
}

/** 대상: 해당 회의 참석자 */
export interface SummaryStatusChangedPayload {
  status: SummaryStatus;
  summaryId?: Id | null;
  errorCode?: string | null;
}

export interface RealtimeEventPayloadMap {
  MEETING_STATUS_CHANGED: MeetingStatusChangedPayload;
  AGENT_STATUS_CHANGED: AgentStatusChangedPayload;
  COLLECTION_STATUS_CHANGED: CollectionStatusChangedPayload;
  PARTICIPANT_CHANGED: ParticipantChangedPayload;
  TRANSCRIPT_PARTIAL: TranscriptPartialPayload;
  TRANSCRIPT_FINAL: TranscriptFinalPayload;
  INTERACTION_STATUS_CHANGED: InteractionStatusChangedPayload;
  SUMMARY_STATUS_CHANGED: SummaryStatusChangedPayload;
}

/** 모든 이벤트의 공통 껍데기 */
export interface RealtimeEventEnvelope<T extends RealtimeEventType = RealtimeEventType> {
  type: T;
  meetingId: Id;
  /**
   * 변경 적용 순서. 문자열. 권한별 필터링으로 번호가 건너뛸 수 있다.
   * 이미 반영한 값 이하면 무시한다 (isNewerEventSequence).
   */
  eventSequence: string;
  /** UTC ISO 8601 */
  occurredAt: string;
  payload: RealtimeEventPayloadMap[T];
}

/** type 으로 payload 가 좁혀지는 유니온. switch (event.type) 로 분기한다 */
export type RealtimeEvent = {
  [T in RealtimeEventType]: RealtimeEventEnvelope<T>;
}[RealtimeEventType];

/** 특정 type 의 이벤트만 뽑는다. 예: RealtimeEventOf<'TRANSCRIPT_FINAL'> */
export type RealtimeEventOf<T extends RealtimeEventType> = Extract<RealtimeEvent, { type: T }>;
