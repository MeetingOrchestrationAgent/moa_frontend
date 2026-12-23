import { isApiError } from '@/shared/api';
import type { MeetingDetail, ProjectRole } from '@/shared/model';
import { isMeetingLive } from './meetingContext';

/**
 * 초대 링크를 만들 수 있는지. moa_backend 와 같은 기준이다:
 * 진행 중인 회의에서 프로젝트 OWNER, 또는 이 회의의 HOST·ADMIN.
 */
export function canCreateInvite(
  meeting: Pick<MeetingDetail, 'meetingStatus' | 'myRole'>,
  projectRole: ProjectRole | null | undefined,
): boolean {
  if (!isMeetingLive(meeting)) return false;
  return projectRole === 'OWNER' || meeting.myRole === 'HOST' || meeting.myRole === 'ADMIN';
}

/** 초대 링크를 만들지 못했을 때 보여 줄 문장 */
export function inviteErrorText(e: unknown): string {
  if (isApiError(e)) {
    if (e.status === 403) return '초대 링크는 프로젝트 소유자나 회의 관리자만 만들 수 있습니다.';
    if (e.code === 'MEETING_ALREADY_ENDED') return '종료된 회의에는 초대할 수 없습니다.';
    // 백엔드가 발급자의 Webex 토큰으로 회의 정보를 조회한다 (moa_backend#34)
    if (e.code === 'WEBEX_REAUTH_REQUIRED') {
      return 'Webex 로그인이 만료되었습니다. 로그아웃 후 다시 로그인한 뒤 시도해 주세요.';
    }
    if (e.code === 'WEBEX_JOIN_URL_UNAVAILABLE') {
      return 'Webex 회의 정보를 가져오지 못했습니다. Webex 회의 호스트가 링크를 만들어 주세요.';
    }
  }
  return '초대 링크를 만들지 못했습니다. 다시 시도해 주세요.';
}

/** 12월 25일 14:30 (브라우저 시간대) */
export function formatInviteExpiry(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${hh}:${mm}`;
}

/**
 * 글자를 클립보드에 복사한다. Webex 패널(iframe)은 Clipboard API 를 막을 수 있어
 * 실패하면 선택된 입력칸으로 execCommand('copy') 를 한 번 더 시도한다.
 */
export async function copyText(text: string, fallbackInput?: HTMLInputElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!fallbackInput) return false;
    fallbackInput.focus();
    fallbackInput.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}
