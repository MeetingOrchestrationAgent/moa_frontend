import { describe, expect, it, vi } from 'vitest';
import { ApiError, CLIENT_ERROR_CODES } from './ApiError';
import { buildUrl, createApiClient } from './client';
import type { CursorPage } from './types';

function jsonResponse(status: number, body?: unknown, headers?: Record<string, string>) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('buildUrl', () => {
  it('슬래시를 정리하고 null/undefined 쿼리는 뺀다', () => {
    expect(buildUrl('/api/', 'meetings', { cursor: null, size: 20, q: undefined })).toBe(
      '/api/meetings?size=20',
    );
  });
});

describe('createApiClient', () => {
  it('성공 응답 본문을 그대로 반환하고 ID 는 문자열로 유지한다', async () => {
    const page: CursorPage<{ id: string }> = {
      items: [{ id: '9007199254740993' }],
      nextCursor: 'abc',
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, page));
    const client = createApiClient({ baseUrl: '/api', fetch: fetchMock });

    await expect(client.get('/meetings', { query: { size: 1 } })).resolves.toEqual(page);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/meetings?size=1',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('JSON 본문과 X-Dev-User, 추가 헤더를 보낸다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204));
    const client = createApiClient({ baseUrl: '/api', devUser: 'user-1', fetch: fetchMock });

    await expect(
      client.post('/questions', { text: 'hi' }, { headers: { 'Idempotency-Key': 'k1' } }),
    ).resolves.toBeUndefined();

    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.body).toBe('{"text":"hi"}');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      'X-Dev-User': 'user-1',
      'Idempotency-Key': 'k1',
    });
  });

  it('토큰이 있으면 Authorization Bearer 헤더를 보낸다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204));
    let token: string | null = 'tok-1';
    const client = createApiClient({
      baseUrl: '/api',
      getAccessToken: () => token,
      fetch: fetchMock,
    });

    await client.get('/v1/users/me');
    token = null;
    await client.get('/v1/users/me');

    expect((fetchMock.mock.calls[0]![1] as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer tok-1',
    });
    expect((fetchMock.mock.calls[1]![1] as RequestInit).headers).not.toHaveProperty(
      'Authorization',
    );
  });

  it('C-05 오류 본문을 ApiError 로 바꾼다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(409, { code: 'QUESTION_LOCKED', message: '이미 진행 중', requestId: 'r-1' }),
      );
    const client = createApiClient({ baseUrl: '/api', fetch: fetchMock });

    const err = await client.post('/questions').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 409,
      code: 'QUESTION_LOCKED',
      message: '이미 진행 중',
      requestId: 'r-1',
      isClientError: true,
    });
  });

  it('형식이 다른 오류 본문은 HTTP_상태 코드로 대신한다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response('<html>bad gateway</html>', { status: 502, statusText: 'Bad Gateway' }),
      );
    const client = createApiClient({ baseUrl: '/api', fetch: fetchMock });

    await expect(client.get('/x')).rejects.toMatchObject({ status: 502, code: 'HTTP_502' });
  });

  it('네트워크 실패는 NETWORK_ERROR 로 바꾼다', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const client = createApiClient({ baseUrl: '/api', fetch: fetchMock });

    await expect(client.get('/x')).rejects.toMatchObject({
      status: 0,
      code: CLIENT_ERROR_CODES.NETWORK_ERROR,
    });
  });
});
