import { describe, expect, it, vi } from 'vitest';
import { decodeJwtPayload, maskSecret, normalizeWebexId, readyWithRetry } from './embeddedApp';

const UUID = '5f1e9a2c-1b2c-4d3e-8f90-0123456789ab';

describe('normalizeWebexId', () => {
  it('REST personId(base64) 를 UUID 로 푼다', () => {
    const personId = btoa(`ciscospark://us/PEOPLE/${UUID}`).replace(/=+$/, '');
    expect(normalizeWebexId(personId)).toBe(UUID);
  });

  it('UUID 는 소문자로 맞춘다', () => {
    expect(normalizeWebexId(UUID.toUpperCase())).toBe(UUID);
  });

  it('값이 없으면 null', () => {
    expect(normalizeWebexId(null)).toBeNull();
    expect(normalizeWebexId('')).toBeNull();
  });
});

describe('decodeJwtPayload', () => {
  it('payload(base64url, 한글 포함) 를 읽는다', () => {
    const json = JSON.stringify({ sub: UUID, name: '박유빈' });
    const b64url = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeJwtPayload(`h.${b64url}.s`)).toEqual({ sub: UUID, name: '박유빈' });
  });

  it('형식이 아니면 null', () => {
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
    expect(decodeJwtPayload(null)).toBeNull();
  });
});

describe('maskSecret', () => {
  it('값 대신 길이만 남긴다', () => {
    expect(maskSecret('abcdef')).toBe('(가림, 6자)');
    expect(maskSecret(null)).toBeNull();
  });
});

describe('readyWithRetry', () => {
  it('시간 안에 끝나지 않으면 새로 시도하고, 끝난 시도를 쓴다', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const ready = () => {
      calls += 1;
      // 첫 시도는 끝나지 않고, 두 번째 시도는 바로 끝난다
      return calls === 1 ? new Promise<string>(() => {}) : Promise.resolve(`app${calls}`);
    };
    const p = readyWithRetry(ready, { attempts: 3, timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(p).resolves.toBe('app2');
    expect(calls).toBe(2);
    vi.useRealTimers();
  });

  it('첫 시도가 시간 안에 끝나면 다시 시도하지 않는다', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const p = readyWithRetry(
      () => {
        calls += 1;
        return Promise.resolve('app');
      },
      { attempts: 3, timeoutMs: 1000 },
    );
    await vi.advanceTimersByTimeAsync(5000);
    await expect(p).resolves.toBe('app');
    expect(calls).toBe(1);
    vi.useRealTimers();
  });

  it('모든 시도가 시간을 넘기면 실패한다 (Webex 밖)', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const p = readyWithRetry(
      () => {
        calls += 1;
        return new Promise<string>(() => {});
      },
      { attempts: 3, timeoutMs: 1000 },
    );
    const assertion = expect(p).rejects.toThrow('3초 안에 준비되지 않았습니다');
    await vi.advanceTimersByTimeAsync(3000);
    await assertion;
    expect(calls).toBe(3);
    vi.useRealTimers();
  });
});
