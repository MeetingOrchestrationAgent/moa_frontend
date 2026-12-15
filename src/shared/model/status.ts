/**
 * 상태값. 출처: [API 명세서] v1 「7. 상태 · 제약 · 오류 > 상태값 초안」, A17.
 * 값 목록은 런타임 검증에도 쓰도록 배열로 두고 타입은 배열에서 뽑는다.
 */

export const MEETING_STATUSES = ['REGISTERED', 'ACTIVE', 'ENDING', 'ENDED'] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const AGENT_STATUSES = [
  'DISCONNECTED',
  'CONNECTING',
  'LOBBY',
  'CONNECTED',
  'RECONNECTING',
  'FAILED',
] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const COLLECTION_STATUSES = ['STOPPED', 'WAITING_CONSENT', 'COLLECTING', 'PAUSED'] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];

export const INTERACTION_STATUSES = [
  'QUEUED',
  'LISTENING',
  'GENERATING',
  'SPEAKING',
  'COMPLETED',
  'CANCELING',
  'CANCELED',
  'FAILED',
] as const;
export type InteractionStatus = (typeof INTERACTION_STATUSES)[number];

/** A17. 요약 생성 상태 */
export const SUMMARY_STATUSES = ['NOT_REQUESTED', 'PENDING', 'READY', 'FAILED'] as const;
export type SummaryStatus = (typeof SUMMARY_STATUSES)[number];

export const SPEAKER_STATUSES = ['IDENTIFIED', 'UNKNOWN', 'NOT_APPLICABLE'] as const;
export type SpeakerStatus = (typeof SPEAKER_STATUSES)[number];

export const TRANSCRIPT_TYPES = ['SPEECH', 'QUESTION', 'GAP'] as const;
export type TranscriptType = (typeof TRANSCRIPT_TYPES)[number];

export const TRANSCRIPT_STATUSES = ['FINAL', 'PAUSED', 'AUDIO_GAP'] as const;
export type TranscriptStatus = (typeof TRANSCRIPT_STATUSES)[number];

/** MeetingDetail.myConsent. 최초 미동의(PENDING)와 기존 동의 철회(REVOKED)를 구분한다 */
export const CONSENT_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

/** 회의 역할 (명세 1장 초안). 회의 관리자는 해당 회의의 HOST */
export const MEETING_ROLES = ['HOST', 'PARTICIPANT'] as const;
export type MeetingRole = (typeof MEETING_ROLES)[number];

/** 프로젝트 역할 (명세 1장 초안) */
export const PROJECT_ROLES = ['OWNER', 'ADMIN', 'MEMBER'] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];
