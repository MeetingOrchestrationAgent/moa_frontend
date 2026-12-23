import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pendingInvite } from './pendingInvite';

describe('pendingInvite', () => {
  beforeAll(() => {
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
  });
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => pendingInvite.clear());
  it('저장한 코드를 돌려주고, 1시간이 지나면 버린다', () => {
    pendingInvite.save('abc', 1000);
    expect(pendingInvite.get(1000 + 59 * 60 * 1000)).toBe('abc');
    expect(pendingInvite.get(1000 + 61 * 60 * 1000)).toBeNull();
    expect(pendingInvite.get(1000)).toBeNull();
  });
  it('지우면 없다', () => {
    pendingInvite.save('abc');
    pendingInvite.clear();
    expect(pendingInvite.get()).toBeNull();
  });
});
