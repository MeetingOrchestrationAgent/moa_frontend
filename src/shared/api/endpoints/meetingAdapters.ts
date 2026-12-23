import { MEETING_STATUSES, type MeetingStatus } from '@/shared/model';

/**
 * moa_backend 의 회의 상태 값을 명세 값으로 바꾼다 (이슈 #42).
 * 백엔드: IN_PROGRESS·COMPLETED, 명세(프론트): REGISTERED·ACTIVE·ENDING·ENDED.
 * 명세 값(가짜 데이터)은 그대로 둔다. 모르는 값은 진행 중으로 본다.
 */
const BACKEND_MEETING_STATUS: Record<string, MeetingStatus> = {
  ACTIVE: 'IN_PROGRESS',
  ENDED: 'COMPLETED',
};

export function toMeetingStatus(raw: unknown): MeetingStatus {
  if (typeof raw !== 'string') return 'IN_PROGRESS';
  if ((MEETING_STATUSES as readonly string[]).includes(raw)) return raw as MeetingStatus;
  return BACKEND_MEETING_STATUS[raw] ?? 'IN_PROGRESS';
}

/** 회의 응답(Meeting, MeetingDetail 등)의 meetingStatus 만 바꾼다 */
export function withMeetingStatus<T extends { meetingStatus: unknown }>(meeting: T): T {
  return { ...meeting, meetingStatus: toMeetingStatus(meeting.meetingStatus) };
}
