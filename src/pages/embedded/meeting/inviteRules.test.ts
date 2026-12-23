import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api';
import { canCreateInvite, formatInviteExpiry, inviteErrorText } from './inviteRules';

const live = { meetingStatus: 'IN_PROGRESS', myRole: 'ATTENDEE' } as const;

describe('canCreateInvite', () => {
  it('진행 중인 회의의 HOST·ADMIN 은 만들 수 있다', () => {
    expect(canCreateInvite({ ...live, myRole: 'HOST' }, 'MEMBER')).toBe(true);
    expect(canCreateInvite({ ...live, myRole: 'ADMIN' }, null)).toBe(true);
  });

  it('프로젝트 OWNER 는 회의 역할과 상관없이 만들 수 있다', () => {
    expect(canCreateInvite(live, 'OWNER')).toBe(true);
  });

  it('일반 참가자와 프로젝트 역할을 모를 때는 만들 수 없다', () => {
    expect(canCreateInvite(live, 'MEMBER')).toBe(false);
    expect(canCreateInvite(live, null)).toBe(false);
  });

  it('종료된 회의에서는 만들 수 없다', () => {
    expect(canCreateInvite({ meetingStatus: 'COMPLETED', myRole: 'HOST' }, 'OWNER')).toBe(false);
  });
});

describe('inviteErrorText', () => {
  const err = (status: number, code: string) =>
    new ApiError(status, { code, message: 'x', requestId: 'r' });

  it('오류마다 안내 문장을 고른다', () => {
    expect(inviteErrorText(err(403, 'FORBIDDEN'))).toContain('회의 관리자만');
    expect(inviteErrorText(err(409, 'MEETING_ALREADY_ENDED'))).toContain('종료된 회의');
    expect(inviteErrorText(err(409, 'WEBEX_JOIN_URL_UNAVAILABLE'))).toContain('Webex 회의 호스트');
    expect(inviteErrorText(err(409, 'WEBEX_REAUTH_REQUIRED'))).toContain('다시 로그인');
    expect(inviteErrorText(new Error('network'))).toBe(
      '초대 링크를 만들지 못했습니다. 다시 시도해 주세요.',
    );
  });
});

describe('formatInviteExpiry', () => {
  it('월·일·시각으로 보여 준다', () => {
    const d = new Date(2026, 11, 25, 9, 5);
    expect(formatInviteExpiry(d.toISOString())).toBe('12월 25일 09:05');
  });
});
