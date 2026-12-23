import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api';
import { inviteErrorKind, inviteStep, safeWebexUrl, shouldPollInvite } from './inviteFlow';

const base = { meetingId: null, projectMember: false, webexJoinUrl: null, joinRequestStatus: null };

describe('inviteStep', () => {
  it('멤버면 회의로 들어간다', () => {
    expect(
      inviteStep({
        ...base,
        projectMember: true,
        meetingId: 'm1',
        webexJoinUrl: 'https://a.webex.com/meet/x',
      }),
    ).toEqual({ kind: 'ready', meetingId: 'm1', webexJoinUrl: 'https://a.webex.com/meet/x' });
  });
  it('멤버가 아니면 요청 상태를 따른다', () => {
    expect(inviteStep(base).kind).toBe('request');
    expect(inviteStep({ ...base, joinRequestStatus: 'PENDING' }).kind).toBe('pending');
    expect(inviteStep({ ...base, joinRequestStatus: 'REJECTED' }).kind).toBe('rejected');
  });
  it('승인 대기일 때만 다시 읽는다', () => {
    expect(shouldPollInvite({ ...base, joinRequestStatus: 'PENDING' })).toBe(true);
    expect(shouldPollInvite(base)).toBe(false);
    expect(shouldPollInvite(undefined)).toBe(false);
  });
});

describe('safeWebexUrl', () => {
  it('https webex.com 주소만 연다', () => {
    expect(safeWebexUrl('https://site.webex.com/meet/x')).toBe('https://site.webex.com/meet/x');
    expect(safeWebexUrl('http://site.webex.com/meet/x')).toBeNull();
    expect(safeWebexUrl('https://evil.example.com/webex.com')).toBeNull();
    expect(safeWebexUrl('https://webex.com.evil.io/')).toBeNull();
    expect(safeWebexUrl('javascript:alert(1)')).toBeNull();
    expect(safeWebexUrl(null)).toBeNull();
  });
});

describe('inviteErrorKind', () => {
  const err = (status: number, code: string) => new ApiError(status, { code, message: '' });
  it('상태 코드로 나눈다', () => {
    expect(inviteErrorKind(err(404, 'MEETING_INVITE_NOT_FOUND'))).toBe('not-found');
    expect(inviteErrorKind(err(410, 'MEETING_INVITE_EXPIRED'))).toBe('expired');
    expect(inviteErrorKind(err(409, 'MEETING_ALREADY_ENDED'))).toBe('ended');
    expect(inviteErrorKind(err(401, 'UNAUTHORIZED'))).toBe('unauthorized');
    expect(inviteErrorKind(err(500, 'INTERNAL'))).toBe('other');
    expect(inviteErrorKind(new Error('x'))).toBe('other');
  });
});
