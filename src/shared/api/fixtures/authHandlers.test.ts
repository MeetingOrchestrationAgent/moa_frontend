import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_LOGIN_TICKET } from './data';
import { createFixtureFetch } from './fixtureFetch';
import { fixtureHandlers } from './handlers';
import { fixtureCallbackHash } from './userStore';

const f = createFixtureFetch(fixtureHandlers, {
  latencyMs: 0,
  baseUrl: '/api',
  passthrough: vi.fn(),
});

function post(path: string, body: unknown) {
  return f(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const agreed = { serviceTerms: true, privacy: true, voiceCollection: true, marketing: false };

// 테스트 환경(node)에는 sessionStorage·window 가 없어 메모리로 대신한다
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  vi.stubGlobal('window', { location: { search: '' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('가짜 로그인·가입 (moa_backend 방식, 이슈 #26)', () => {
  it('POST /v1/auth/login 은 티켓이 맞으면 토큰, 아니면 401 INVALID_LOGIN_TICKET', async () => {
    const ok = await post('/v1/auth/login', { ticket: FIXTURE_LOGIN_TICKET });
    expect(ok.status).toBe(200);
    await expect(ok.json()).resolves.toMatchObject({
      tokenType: 'Bearer',
      user: { userId: expect.anything() },
    });

    const bad = await post('/v1/auth/login', { ticket: 'other' });
    expect(bad.status).toBe(401);
    await expect(bad.json()).resolves.toMatchObject({ code: 'INVALID_LOGIN_TICKET' });
  });

  it('POST /v1/auth/signup 은 필수 약관이 빠지면 400, 모두 동의하면 가입된 사용자와 토큰', async () => {
    sessionStorage.setItem('moa.fixture', 'new-user');
    const missing = await post('/v1/auth/signup', {
      ticket: FIXTURE_LOGIN_TICKET,
      ...agreed,
      voiceCollection: false,
    });
    expect(missing.status).toBe(400);
    await expect(missing.json()).resolves.toMatchObject({ code: 'REQUIRED_AGREEMENT_MISSING' });

    const ok = await post('/v1/auth/signup', { ticket: FIXTURE_LOGIN_TICKET, ...agreed });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as {
      accessToken: string;
      user: { termsAgreedAt: string | null };
    };
    expect(body.accessToken).toBeTruthy();
    expect(body.user.termsAgreedAt).toEqual(expect.any(String));
  });

  it('약관 동의 전 사용자면 콜백이 SIGNUP, 아니면 LOGIN', () => {
    sessionStorage.setItem('moa.fixture', 'new-user');
    expect(fixtureCallbackHash()).toBe(`#status=SIGNUP&ticket=${FIXTURE_LOGIN_TICKET}`);
    sessionStorage.setItem('moa.fixture', 'member');
    expect(fixtureCallbackHash()).toBe(`#status=LOGIN&ticket=${FIXTURE_LOGIN_TICKET}`);
  });
});
