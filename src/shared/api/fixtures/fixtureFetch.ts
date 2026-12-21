import { env } from '@/shared/config/env';
import { compileLivePaths, isLivePath } from '../livePaths';
import { fixtureHandlers, type FixtureHandler } from './handlers';
import { getFixtureScenario } from './scenario';

/** /v1/meetings/:meetingId 같은 경로를 실제 경로와 맞춰 본다 */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const a = pathname.split('/').filter(Boolean);
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i += 1) {
    const seg = p[i]!;
    const actual = a[i]!;
    if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(actual);
    else if (seg !== actual) return null;
  }
  return params;
}

function parseBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== 'string') return undefined;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

/**
 * 백엔드 없이 화면을 채우는 fetch. 맞는 핸들러가 없으면 실제 네트워크로 보낸다
 * (진단 화면이 쓰는 fake-backend 요청 등).
 */
export function createFixtureFetch(
  handlers: FixtureHandler[] = fixtureHandlers,
  options: {
    latencyMs?: number;
    passthrough?: typeof fetch;
    baseUrl?: string;
    /** 핸들러가 있어도 실제 네트워크로 보낼 경로 (env.apiLivePaths) */
    livePaths?: string;
  } = {},
): typeof fetch {
  const {
    latencyMs = 400,
    passthrough = (...args) => fetch(...args),
    baseUrl = env.apiBaseUrl,
    livePaths = env.apiLivePaths,
  } = options;
  const live = compileLivePaths(livePaths);
  const basePath = new URL(baseUrl, 'http://fixture.local').pathname.replace(/\/+$/, '');

  return async (input, init) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, 'http://fixture.local');
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.startsWith(basePath)
      ? url.pathname.slice(basePath.length)
      : url.pathname;

    if (isLivePath(path, live)) return passthrough(input, init);

    for (const h of handlers) {
      if (h.method !== method) continue;
      const params = matchPath(h.path, path);
      if (!params) continue;

      await new Promise((r) => setTimeout(r, latencyMs));
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

      const res = h.respond({
        params,
        query: url.searchParams,
        headers: new Headers(init?.headers),
        body: parseBody(init?.body),
        scenario: getFixtureScenario(),
      });
      return new Response(res.body === undefined ? null : JSON.stringify(res.body), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return passthrough(input, init);
  };
}
