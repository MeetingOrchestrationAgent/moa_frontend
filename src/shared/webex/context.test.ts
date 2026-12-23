import { describe, expect, it, vi } from 'vitest';
import { isInFrame, loadWebexContext, type WebexAppLike } from './context';
import { WebexContextError } from './WebexContextError';

function app(getMeeting: WebexAppLike['context']['getMeeting']): WebexAppLike {
  return {
    context: { getMeeting, getUser: vi.fn().mockResolvedValue({ id: 'u2' }) },
    application: { states: { user: { id: 'u1', displayName: '김', email: null } } },
  };
}
const noSleep = { sleep: () => Promise.resolve() };

describe('loadWebexContext', () => {
  it('처음 getMeeting 이 실패해도 다시 읽어 성공한다', async () => {
    const getMeeting = vi
      .fn()
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValueOnce({ id: null })
      .mockResolvedValue({ id: 'm1', instanceId: 'i1', title: '회의' });
    const ctx = await loadWebexContext(() => Promise.resolve(app(getMeeting)), noSleep);
    expect(getMeeting).toHaveBeenCalledTimes(3);
    expect(ctx.meeting).toEqual({ id: 'm1', instanceId: 'i1', title: '회의' });
    expect(ctx.user.id).toBe('u1');
  });

  it('끝내 못 읽으면 meeting 사유로 실패한다', async () => {
    const getMeeting = vi.fn().mockResolvedValue({ id: '' });
    const err = await loadWebexContext(() => Promise.resolve(app(getMeeting)), {
      ...noSleep,
      attempts: 3,
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WebexContextError);
    expect((err as WebexContextError).reason).toBe('meeting');
    expect(getMeeting).toHaveBeenCalledTimes(3);
  });

  it('SDK 준비가 실패하면 outside 사유', async () => {
    const err = await loadWebexContext(() => Promise.reject(new Error('timeout')), noSleep).catch(
      (e: unknown) => e,
    );
    expect((err as WebexContextError).reason).toBe('outside');
  });
});

describe('isInFrame', () => {
  it('top 이 자기 자신이면 iframe 이 아니다', () => {
    const w = {};
    expect(isInFrame({ self: w, top: w })).toBe(false);
    expect(isInFrame({ self: w, top: {} })).toBe(true);
  });
});
