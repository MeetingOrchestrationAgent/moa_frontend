import type { Id } from '@/shared/api';
import type {
  AgentStatus,
  CollectionStatus,
  ConsentStatus,
  InteractionStatus,
  MeetingRole,
  MeetingStatus,
} from './status';

/**
 * [API 명세서] v1 「3. Webex Embedded App과 Spring Boot」
 * Meeting = meetingId, projectId, webexMeetingId, title, meetingStatus, agentStatus, startedAt?, endedAt?, rawTranscriptDeleteAt?
 */
export interface Meeting {
  /** UUID 문자열 */
  meetingId: string;
  projectId: Id;
  webexMeetingId: string;
  title: string;
  meetingStatus: MeetingStatus;
  agentStatus: AgentStatus;
  startedAt?: string | null;
  endedAt?: string | null;
  rawTranscriptDeleteAt?: string | null;
}

/**
 * A02 응답. MeetingDetail = Meeting 의 모든 필드 + myParticipantId, myRole, collectionStatus, myConsent,
 * consentSatisfied, activeInteraction?, lastEventSequence?
 */
export interface MeetingDetail extends Meeting {
  myParticipantId: Id;
  myRole: MeetingRole;
  collectionStatus: CollectionStatus;
  myConsent: ConsentStatus;
  /** 현재 수집 대상 전원이 동의했는지 */
  consentSatisfied: boolean;
  activeInteraction?: { interactionId: Id; status: InteractionStatus } | null;
  lastEventSequence?: string | null;
}
