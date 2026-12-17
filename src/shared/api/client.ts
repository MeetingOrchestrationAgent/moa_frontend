import { tokenStore } from '@/shared/auth/tokenStore';
import { env } from '@/shared/config/env';
import { createFixtureFetch } from './fixtures/fixtureFetch';
import { ApiError, CLIENT_ERROR_CODES, isApiErrorBody } from './ApiError';

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** undefined / null 값은 쿼리스트링에서 빠진다 */
  query?: Record<string, QueryValue>;
  /** JSON 으로 직렬화해 보낸다 */
  body?: unknown;
  /** 예: Idempotency-Key (A12) */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** 세션 쿠키를 함께 보낼 때 'include'. 로그인 티켓 교환은 OAuth 를 시작한 브라우저의 세션이 필요하다 */
  credentials?: RequestCredentials;
}

export interface ApiClientConfig {
  baseUrl: string;
  /** C-06 개발용 인증 스텁 사용자. 있으면 X-Dev-User 헤더로 보낸다 */
  devUser?: string;
  /** 로그인 토큰. 있으면 Authorization: Bearer 로 보낸다 (명세 1장 공통 규칙) */
  getAccessToken?: () => string | null;
  fetch?: typeof fetch;
}

export function buildUrl(baseUrl: string, path: string, query?: RequestOptions['query']): string {
  const base = baseUrl.replace(/\/+$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null) params.append(k, String(v));
  }
  const qs = params.toString();
  return `${base}${p}${qs ? `?${qs}` : ''}`;
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function createApiClient(config: ApiClientConfig) {
  const doFetch = config.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', query, body, headers, signal, credentials } = options;
    const finalHeaders: Record<string, string> = { Accept: 'application/json', ...headers };
    if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';
    if (config.devUser) finalHeaders['X-Dev-User'] = config.devUser;
    const token = config.getAccessToken?.();
    if (token) finalHeaders.Authorization = `Bearer ${token}`;

    let res: Response;
    try {
      res = await doFetch(buildUrl(config.baseUrl, path, query), {
        method,
        headers: finalHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
        ...(credentials ? { credentials } : {}),
      });
    } catch (cause) {
      const aborted = cause instanceof DOMException && cause.name === 'AbortError';
      throw new ApiError(
        0,
        aborted
          ? { code: CLIENT_ERROR_CODES.ABORTED, message: '요청이 취소되었습니다.' }
          : { code: CLIENT_ERROR_CODES.NETWORK_ERROR, message: '서버에 연결할 수 없습니다.' },
        { cause },
      );
    }

    const data = await readJson(res);

    if (!res.ok) {
      throw new ApiError(
        res.status,
        isApiErrorBody(data)
          ? data
          : {
              code: `HTTP_${res.status}`,
              message: res.statusText || '요청을 처리하지 못했습니다.',
              requestId: res.headers.get('X-Request-Id') ?? undefined,
            },
      );
    }

    // C-05 성공 응답은 본문을 그대로 반환한다고 가정. 감싸는 형식으로 확정되면 여기서만 벗긴다.
    return data as T;
  }

  return {
    request,
    get: <T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...opts, method: 'GET' }),
    post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...opts, method: 'POST', body }),
    put: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...opts, method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...opts, method: 'PATCH', body }),
    delete: <T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
      request<T>(path, { ...opts, method: 'DELETE' }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** 앱 전역 기본 클라이언트. 백엔드가 없는 동안 dev 모드는 가짜 응답(fixtures)을 쓴다. */
export const api = createApiClient({
  baseUrl: env.apiBaseUrl,
  devUser: env.devUser,
  getAccessToken: () => tokenStore.getAccessToken(),
  // import.meta.env.DEV 를 직접 써야 프로덕션 빌드에서 가짜 응답 코드가 빠진다
  fetch: import.meta.env.DEV && env.useFixtures ? createFixtureFetch() : undefined,
});
