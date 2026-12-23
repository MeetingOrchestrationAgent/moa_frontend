import { isApiError } from '@/shared/api';
import type { MeetingInviteResolution } from '@/shared/api/endpoints';

/** 초대 화면 단계 (로그인한 뒤, I03 응답 기준) */
export type InviteStep =
  /** 프로젝트 멤버. 회의로 들어갈 수 있다 */
  | { kind: 'ready'; meetingId: string; webexJoinUrl: string | null }
  /** 멤버가 아니고 요청한 적 없음 → 참여 요청 보내기 */
  | { kind: 'request' }
  /** 승인 대기 */
  | { kind: 'pending' }
  /** 거절됨. moa_backend 는 거절된 요청을 다시 만들지 않아 다시 요청할 수 없다 */
  | { kind: 'rejected' };

export function inviteStep(r: MeetingInviteResolution): InviteStep {
  if (r.projectMember && r.meetingId) {
    return { kind: 'ready', meetingId: r.meetingId, webexJoinUrl: safeWebexUrl(r.webexJoinUrl) };
  }
  if (r.joinRequestStatus === 'PENDING') return { kind: 'pending' };
  if (r.joinRequestStatus === 'REJECTED') return { kind: 'rejected' };
  return { kind: 'request' };
}

/** 승인을 기다리는 동안만 다시 읽는다 */
export function shouldPollInvite(r: MeetingInviteResolution | undefined): boolean {
  return !!r && !r.projectMember && r.joinRequestStatus === 'PENDING';
}

/** 승인 대기 중 다시 읽는 간격 */
export const INVITE_POLL_MS = 3000;

export type InviteErrorKind = 'not-found' | 'expired' | 'ended' | 'unauthorized' | 'other';

export function inviteErrorKind(e: unknown): InviteErrorKind {
  if (!isApiError(e)) return 'other';
  if (e.status === 401) return 'unauthorized';
  if (e.status === 404 || e.code === 'INVALID_INVITE_CODE') return 'not-found';
  if (e.status === 410 || e.code === 'MEETING_INVITE_EXPIRED') return 'expired';
  if (e.code === 'MEETING_ALREADY_ENDED') return 'ended';
  return 'other';
}

/** 새 창으로 열 Webex 참가 주소. https 의 webex.com 주소만 연다 */
export function safeWebexUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || !(host === 'webex.com' || host.endsWith('.webex.com'))) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}
