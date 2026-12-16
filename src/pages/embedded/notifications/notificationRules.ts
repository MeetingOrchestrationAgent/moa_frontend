import { paths } from '@/app/paths';
import { displayName, type AppNotification, type ProjectRole } from '@/shared/model';

/** 참여 요청 수락·거절은 멤버 추가(P07)와 같은 권한: 소유자·관리자 */
export const canResolveJoinRequests = (role: ProjectRole | null | undefined) =>
  role === 'OWNER' || role === 'ADMIN';

/** 처리 대기(대기 중인 참여 요청)와 나머지 */
export function splitNotifications(list: AppNotification[]) {
  const pending: AppNotification[] = [];
  const past: AppNotification[] = [];
  for (const n of list) {
    if (n.type === 'JOIN_REQUESTED' && n.joinRequest?.status === 'PENDING') pending.push(n);
    else past.push(n);
  }
  return { pending, past };
}

/** 한 프로젝트의 처리 대기 참여 요청 (E-02c 안내) */
export const pendingJoinCount = (list: AppNotification[], projectId: string) =>
  splitNotifications(list).pending.filter((n) => n.project.projectId === projectId).length;

export const requesterName = (n: AppNotification) =>
  n.joinRequest ? displayName(n.joinRequest.requester) : '사용자';

/** 알림 문장. strong 은 굵게 보여 줄 부분 */
export type TextPart = string | { strong: string };

export function notificationText(n: AppNotification): TextPart[] {
  const who = requesterName(n);
  const status = n.joinRequest?.status;
  switch (n.type) {
    case 'JOIN_REQUESTED':
      if (status === 'PENDING') {
        return [{ strong: who }, ' 님이 ', { strong: n.project.name }, ' 참여를 요청했습니다.'];
      }
      if (status === 'ACCEPTED') return [`${who} 님의 참여 요청을 수락했습니다.`];
      if (status === 'REJECTED') return [`${who} 님의 참여 요청을 거절했습니다.`];
      return [`${who} 님이 참여 요청을 취소했습니다.`];
    case 'JOIN_REQUEST_RESOLVED':
      return [
        { strong: n.project.name },
        status === 'ACCEPTED' ? ' 참여 요청이 수락되었습니다.' : ' 참여 요청이 거절되었습니다.',
      ];
    case 'SUMMARY_READY':
      return [`${n.meeting?.title ?? '회의'} 요약이 준비되었습니다.`];
  }
}

/** 알림 아바타 글자의 바탕이 되는 이름 */
export function avatarName(n: AppNotification): string {
  if (n.type === 'SUMMARY_READY') return '요약';
  if (n.type === 'JOIN_REQUEST_RESOLVED') return n.project.name;
  return requesterName(n);
}

/** 알림 아래 이동 링크 */
export function notificationLink(n: AppNotification): { to: string; label: string } | null {
  if (n.type === 'SUMMARY_READY' && n.meeting) {
    return { to: paths.embedded.meetingSummary(n.meeting.meetingId), label: '요약 보기' };
  }
  if (n.type === 'JOIN_REQUEST_RESOLVED' && n.joinRequest?.status === 'ACCEPTED' && n.meeting) {
    return { to: paths.embedded.meetingChat(n.meeting.meetingId), label: '회의로 가기' };
  }
  return null;
}

/** 오늘이면 14:41, 아니면 11월 19일 16:12 */
export function formatNotificationTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return sameDay ? time : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
}

/** 알림 화면이 열려 있는 동안 다시 조회하는 간격 (이슈 #21) */
export const NOTIFICATIONS_POLL_MS = 5000;
/** 앱 머리 미확인 점 */
export const UNREAD_POLL_MS = 15000;
