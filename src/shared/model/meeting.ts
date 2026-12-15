import type { Id } from '@/shared/api';
import type { AgentStatus, MeetingStatus } from './status';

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
