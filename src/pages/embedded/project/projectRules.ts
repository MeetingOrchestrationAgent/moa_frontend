import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import type { Meeting, MeetingStatus, Member, ProjectRole } from '@/shared/model';

/**
 * 권한 (명세를 따른다, 이슈 #19 결정)
 * - 이름 변경(P04)·멤버 추가(P07): 프로젝트 관리 권한 = OWNER·ADMIN
 * - 프로젝트 삭제(P09)·멤버 삭제(P10): OWNER. 소유자 자신은 삭제할 수 없다 (409 CANNOT_REMOVE_OWNER)
 */
export const canRename = (role: ProjectRole) => role === 'OWNER' || role === 'ADMIN';
export const canDeleteProject = (role: ProjectRole) => role === 'OWNER';
export const canRemoveMembers = (role: ProjectRole) => role === 'OWNER';

/** 멤버 삭제 버튼을 막는 이유. 버튼을 보여 주지 않을 사람(소유자가 아님)은 따로 판단한다 */
export function removeBlockReason(member: Pick<Member, 'role'>): string | null {
  return member.role === 'OWNER' ? '소유자는 삭제할 수 없습니다' : null;
}

/**
 * A01 에 보낼 Webex 회의 ID 두 가지 (이슈 #48).
 * - webexMeetingId: 회의를 시작할 때마다 새로 생기는 instanceId 로 MOA 회의를 구분한다. 없으면 meeting.id
 * - webexScheduledMeetingId: 예약 회의 ID(meeting.id). instanceId 는 파생 ID 라 Webex 회의 조회 API 가 받지 않아,
 *   백엔드가 AI 입장(A04) 때 봇 입장 주소(webLink)를 이 값으로 찾는다
 */
export function webexMeetingIds(meeting: { id: string; instanceId: string | null }) {
  return {
    webexMeetingId: meeting.instanceId || meeting.id,
    webexScheduledMeetingId: meeting.id || null,
  };
}

/** 프로젝트 하위 화면(멤버·설정·회의) 맨 위 줄 뒤로 가기 옆 위치 표시 */
export const projectContext = (name: string) => `PROJECT - ${name}`;

export const ROLE_LABEL: Record<ProjectRole, string> = {
  OWNER: '소유자',
  ADMIN: '관리자',
  MEMBER: '멤버',
};

/** 소유자 → 관리자 → 멤버 순. 같은 역할은 받은 순서를 지킨다 */
export function sortMembers<T extends Pick<Member, 'role'>>(members: readonly T[]): T[] {
  const rank: Record<ProjectRole, number> = { OWNER: 0, ADMIN: 1, MEMBER: 2 };
  return [...members].sort((a, b) => rank[a.role] - rank[b.role]);
}

/** "김지훈, 이서연, 박민준 외 2명" */
export function memberSummary(names: readonly string[], shown = 3): string {
  if (names.length <= shown) return names.join(', ');
  return `${names.slice(0, shown).join(', ')} 외 ${names.length - shown}명`;
}

export const MEETING_STATUS_LABEL: Record<MeetingStatus, string> = {
  REGISTERED: '예정',
  IN_PROGRESS: '진행 중',
  ENDING: '종료 중',
  COMPLETED: '종료',
};

/** 회의를 누르면: 진행 중·예정이면 AI 채팅(E-03), 끝났으면 요약(E-05) */
export function meetingTarget(m: Pick<Meeting, 'meetingId' | 'meetingStatus'>): string {
  return m.meetingStatus === 'COMPLETED' || m.meetingStatus === 'ENDING'
    ? paths.embedded.meetingSummary(m.meetingId)
    : paths.embedded.meetingChat(m.meetingId);
}

/**
 * 회의 목록 순서 (A10 은 순서를 정하지 않는다): 아직 시작하지 않은 회의 → 시작 시각이 최근인 순
 */
export function sortMeetings<T extends Pick<Meeting, 'startedAt' | 'meetingId'>>(
  meetings: readonly T[],
): T[] {
  const at = (m: T) => (m.startedAt ? Date.parse(m.startedAt) : Infinity);
  return [...meetings].sort((a, b) => at(b) - at(a));
}

export const PROJECT_NAME_MAX = 40;

/** 프로젝트 이름 검사. 쓸 수 있으면 null */
export function projectNameError(name: string): string | null {
  const n = name.trim();
  if (!n) return '프로젝트 이름을 입력해 주세요.';
  if (n.length > PROJECT_NAME_MAX)
    return `프로젝트 이름은 ${PROJECT_NAME_MAX}자까지 쓸 수 있습니다.`;
  return null;
}

/** 회의 이름 최대 길이. 백엔드 A01 의 title 제한(100자)과 같다 */
export const MEETING_TITLE_MAX = 100;

/** 회의 이름 검사. 쓸 수 있으면 null */
export function meetingTitleError(title: string): string | null {
  const t = title.trim();
  if (!t) return '회의 이름을 입력해 주세요.';
  if (t.length > MEETING_TITLE_MAX) return `회의 이름은 ${MEETING_TITLE_MAX}자까지 쓸 수 있습니다.`;
  return null;
}

/**
 * 새 회의의 기본 이름 "{프로젝트 이름}의 {n}번째 회의". n 은 지금 보이는 프로젝트 회의 수 + 1.
 * A10 은 내가 참가한 회의만 돌려주므로, 다른 사람만 참가한 회의가 있으면 실제보다 작을 수 있다.
 */
export function defaultMeetingTitle(projectName: string, meetingCount: number): string {
  const title = `${projectName.trim()}의 ${meetingCount + 1}번째 회의`;
  return title.length > MEETING_TITLE_MAX ? title.slice(0, MEETING_TITLE_MAX) : title;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 2026.10.27 (브라우저 시간대) */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

/** 요청 오류 글: 서버 메시지 또는 기본 안내 */
export function errorText(e: unknown) {
  return isApiError(e) ? e.message : '요청을 처리하지 못했습니다. 다시 시도해 주세요.';
}
