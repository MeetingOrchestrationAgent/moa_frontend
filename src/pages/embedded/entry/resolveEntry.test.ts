import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api';
import { fixtureMeeting, fixtureUser } from '@/shared/api/fixtures/data';
import type { WebexContext } from '@/shared/webex/context';
import { WebexContextError } from '@/shared/webex/WebexContextError';
import { entryRedirect, resolveEntry, type EntryDeps } from './resolveEntry';

const context: WebexContext = {
  meeting: { id: 'webex-meeting-1', instanceId: 'i-1', title: '회의' },
  user: { id: 'u', displayName: '김지훈', email: null },
};

function deps(overrides: Partial<EntryDeps> = {}): EntryDeps {
  return {
    getContext: vi.fn().mockResolvedValue(context),
    getAccessToken: () => 'tok',
    clearToken: vi.fn(),
    getMe: vi.fn().mockResolvedValue(fixtureUser),
    findMeeting: vi.fn().mockResolvedValue(fixtureMeeting),
    joinMeeting: vi.fn().mockResolvedValue({}),
    ...overrides,
  };
}

const apiError = (status: number) => new ApiError(status, { code: `E${status}`, message: 'x' });

describe('resolveEntry', () => {
  it('Webex 밖이면 로그인 확인 전에 멈춘다', async () => {
    const d = deps({ getContext: vi.fn().mockRejectedValue(new WebexContextError('밖')) });
    await expect(resolveEntry(d)).resolves.toMatchObject({ kind: 'outside-webex' });
    expect(d.getMe).not.toHaveBeenCalled();
  });

  it('토큰이 없으면 로그인 화면', async () => {
    const d = deps({ getAccessToken: () => null });
    await expect(resolveEntry(d)).resolves.toEqual({ kind: 'login', reason: 'no-token' });
    expect(d.getMe).not.toHaveBeenCalled();
  });

  it('U04 가 401 이면 토큰을 지우고 로그인 화면', async () => {
    const d = deps({ getMe: vi.fn().mockRejectedValue(apiError(401)) });
    await expect(resolveEntry(d)).resolves.toEqual({ kind: 'login', reason: 'expired' });
    expect(d.clearToken).toHaveBeenCalled();
  });

  it('약관에 동의하지 않은 사용자의 토큰이면 버리고 다시 로그인 (가입은 콜백 SIGNUP 으로 시작)', async () => {
    const d = deps({ getMe: vi.fn().mockResolvedValue({ ...fixtureUser, termsAgreedAt: null }) });
    const r = await resolveEntry(d);
    expect(r).toEqual({ kind: 'login', reason: 'signup' });
    expect(d.clearToken).toHaveBeenCalled();
    expect(d.findMeeting).not.toHaveBeenCalled();
    expect(entryRedirect(r)).toBe('/embedded/webex/login');
  });

  it('약관 필드를 보내지 않는 서버면 가입을 마친 것으로 본다', async () => {
    const { termsAgreedAt: _omit, ...legacy } = fixtureUser;
    void _omit;
    const r = await resolveEntry(deps({ getMe: vi.fn().mockResolvedValue(legacy) }));
    expect(r).toMatchObject({ kind: 'meeting' });
  });

  it('회의를 찾으면 SDK 회의 ID 로 조회한 회의를 돌려준다', async () => {
    const d = deps();
    await expect(resolveEntry(d)).resolves.toMatchObject({
      kind: 'meeting',
      meeting: fixtureMeeting,
    });
    expect(d.findMeeting).toHaveBeenCalledWith('webex-meeting-1', undefined);
    expect(d.joinMeeting).toHaveBeenCalledWith(fixtureMeeting.meetingId);
  });

  it('미등록이면 참가 등록(A21)을 부르지 않는다', async () => {
    const d = deps({ findMeeting: vi.fn().mockResolvedValue(null) });
    await expect(resolveEntry(d)).resolves.toMatchObject({ kind: 'unregistered' });
    expect(d.joinMeeting).not.toHaveBeenCalled();
  });

  it('A21 이 종료된 회의(409 MEETING_ALREADY_ENDED)면 그대로 회의로 간다', async () => {
    const ended = new ApiError(409, { code: 'MEETING_ALREADY_ENDED', message: '종료' });
    await expect(
      resolveEntry(deps({ joinMeeting: vi.fn().mockRejectedValue(ended) })),
    ).resolves.toMatchObject({ kind: 'meeting', meeting: fixtureMeeting });
  });

  it('A21 의 403 은 권한 없음, 401 은 다시 로그인, 그 밖은 오류', async () => {
    await expect(
      resolveEntry(deps({ joinMeeting: vi.fn().mockRejectedValue(apiError(403)) })),
    ).resolves.toMatchObject({ kind: 'forbidden' });
    const d = deps({ joinMeeting: vi.fn().mockRejectedValue(apiError(401)) });
    await expect(resolveEntry(d)).resolves.toEqual({ kind: 'login', reason: 'expired' });
    expect(d.clearToken).toHaveBeenCalled();
    await expect(
      resolveEntry(deps({ joinMeeting: vi.fn().mockRejectedValue(apiError(500)) })),
    ).resolves.toMatchObject({ kind: 'error' });
  });

  it('미등록(null), 403, 500 을 구분한다', async () => {
    await expect(
      resolveEntry(deps({ findMeeting: vi.fn().mockResolvedValue(null) })),
    ).resolves.toMatchObject({ kind: 'unregistered' });
    await expect(
      resolveEntry(deps({ findMeeting: vi.fn().mockRejectedValue(apiError(403)) })),
    ).resolves.toMatchObject({ kind: 'forbidden' });
    await expect(
      resolveEntry(deps({ findMeeting: vi.fn().mockRejectedValue(apiError(500)) })),
    ).resolves.toMatchObject({ kind: 'error' });
  });
});

describe('entryRedirect', () => {
  it('진행 중이면 AI 채팅, 종료면 요약, 미등록이면 프로젝트 목록, 멤버가 아니면 참여 요청', () => {
    const base = { context, user: fixtureUser };
    expect(entryRedirect({ kind: 'meeting', ...base, meeting: fixtureMeeting })).toBe(
      `/embedded/webex/meetings/${fixtureMeeting.meetingId}/chat`,
    );
    expect(
      entryRedirect({
        kind: 'meeting',
        ...base,
        meeting: { ...fixtureMeeting, meetingStatus: 'ENDED' },
      }),
    ).toBe(`/embedded/webex/meetings/${fixtureMeeting.meetingId}/summary`);
    expect(entryRedirect({ kind: 'unregistered', ...base })).toBe('/embedded/webex/projects');
    expect(entryRedirect({ kind: 'login', reason: 'no-token' })).toBe('/embedded/webex/login');
    expect(entryRedirect({ kind: 'forbidden', error: apiError(403) })).toBe('/embedded/webex/join');
    expect(entryRedirect({ kind: 'error', error: apiError(500) })).toBeNull();
  });
});
