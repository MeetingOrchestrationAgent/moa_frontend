import { describe, expect, it } from 'vitest';
import { createTokenStore } from './tokenStore';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('tokenStore', () => {
  it('expiresIn(초) 동안만 토큰을 돌려준다', () => {
    let t = 1_000;
    const store = createTokenStore(memoryStorage(), () => t);
    store.save({ accessToken: 'tok', expiresIn: 60 });

    expect(store.getAccessToken()).toBe('tok');
    t += 59_999;
    expect(store.getAccessToken()).toBe('tok');
    t += 1;
    expect(store.getAccessToken()).toBeNull();
  });

  it('저장소가 없으면 메모리에 보관한다', () => {
    const store = createTokenStore(null, () => 0);
    store.save({ accessToken: 'tok', expiresIn: 10 });
    expect(store.getAccessToken()).toBe('tok');
    store.clear();
    expect(store.getAccessToken()).toBeNull();
  });
});
