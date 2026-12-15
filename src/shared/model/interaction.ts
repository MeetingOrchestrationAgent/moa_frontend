import type { Id } from '@/shared/api';
import type {
  EvidenceSourceType,
  InteractionChannel,
  InteractionStatus,
  InvocationType,
  MeetingRole,
} from './status';

/**
 * [API 명세서] v1 「3. Webex Embedded App과 Spring Boot」
 * Interaction = interactionId, meetingId, askedByParticipantId?, channel, invocationType, questionText?,
 * answerText?, status, questionStartedAt?, questionEndedAt?, responseStartedAt?, responseEndedAt?, failReason?
 */
export interface Interaction {
  interactionId: Id;
  meetingId: string;
  /** 호출어 화자를 확인할 수 없을 때만 null */
  askedByParticipantId?: Id | null;
  channel: InteractionChannel;
  invocationType: InvocationType;
  questionText?: string | null;
  answerText?: string | null;
  status: InteractionStatus;
  questionStartedAt?: string | null;
  questionEndedAt?: string | null;
  responseStartedAt?: string | null;
  responseEndedAt?: string | null;
  failReason?: string | null;
}

/** Evidence = evidenceId, sourceType, sourceId?, sourceUrl?, available */
export interface Evidence {
  evidenceId: Id;
  sourceType: EvidenceSourceType;
  sourceId?: Id | null;
  sourceUrl?: string | null;
  /** 원문이 삭제되면 false */
  available: boolean;
}

/** A15 응답: Interaction + evidence */
export interface InteractionDetail extends Interaction {
  evidence: Evidence[];
}

/** Participant = participantId, userId, nickname?, role, isPresent (상태를 재확인 중이면 null) */
export interface Participant {
  participantId: Id;
  userId: Id;
  nickname?: string | null;
  role: MeetingRole;
  isPresent: boolean | null;
}
