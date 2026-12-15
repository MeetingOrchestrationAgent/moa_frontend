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

  it('회의를 찾으면 SDK 회의 ID 로 조회한 회의를 돌려준다', async () => {
    const d = deps();
    await expect(resolveEntry(d)).resolves.toMatchObject({
      kind: 'meeting',
      meeting: fixtureMeeting,
    });
    expect(d.findMeeting).toHaveBeenCalledWith('webex-meeting-1', undefined);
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
  it('진행 중이면 AI 채팅, 종료면 요약, 미등록이면 프로젝트 목록', () => {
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
    expect(entryRedirect({ kind: 'forbidden', error: apiError(403) })).toBeNull();
  });
});
