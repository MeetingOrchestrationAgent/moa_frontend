import type { User } from '@/shared/model';
import { api, buildUrl } from '../client';
import { env } from '@/shared/config/env';

/** U03 응답 */
export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  /** 초 */
  expiresIn: number;
  user: User;
  /** 초대 로그인 시 MOA 내부 상대 경로 */
  returnTo?: string | null;
}

/**
 * U01. GET /api/v1/auth/webex/start — 서버가 Webex 인가 화면으로 302 한다.
 * fetch 가 아니라 브라우저 이동(또는 새 창)으로 연다.
 */
export function webexLoginStartUrl(inviteCode?: string): string {
  return buildUrl(env.apiBaseUrl, '/v1/auth/webex/start', { inviteCode });
}

/** U03. POST /api/v1/auth/token */
export function exchangeLoginTicket(loginTicket: string, signal?: AbortSignal) {
  return api.post<TokenResponse>('/v1/auth/token', { loginTicket }, { signal });
}

/** U04. GET /api/v1/users/me */
export function getMe(signal?: AbortSignal) {
  return api.get<User>('/v1/users/me', { signal });
}
