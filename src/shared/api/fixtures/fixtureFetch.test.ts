import { describe, expect, it, vi } from 'vitest';
import { createFixtureFetch, matchPath } from './fixtureFetch';
import type { FixtureHandler } from './handlers';

describe('matchPath', () => {
  it('경로 변수를 뽑는다', () => {
    expect(matchPath('/v1/meetings/:meetingId', '/v1/meetings/abc')).toEqual({ meetingId: 'abc' });
    expect(matchPath('/v1/meetings/:meetingId', '/v1/meetings/abc/end')).toBeNull();
  });
});

describe('createFixtureFetch', () => {
  const handlers: FixtureHandler[] = [
    {
      method: 'GET',
      path: '/v1/ping',
      respond: (req) => ({ status: 200, body: { q: req.query.get('q') } }),
    },
  ];

  it('기본 경로를 떼고 핸들러 응답을 돌려준다', async () => {
    const f = createFixtureFetch(handlers, { latencyMs: 0, baseUrl: '/api', passthrough: vi.fn() });
    const res = await f('/api/v1/ping?q=1');
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ q: '1' });
  });

  it('맞는 핸들러가 없으면 실제 fetch 로 넘긴다', async () => {
    const passthrough = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const f = createFixtureFetch(handlers, { latencyMs: 0, baseUrl: '/api', passthrough });
    await f('/api/v1/dev/events', { method: 'GET' });
    expect(passthrough).toHaveBeenCalledWith('/api/v1/dev/events', { method: 'GET' });
  });
});
