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

export interface AgreementsRequest {
  /** [필수] 서비스 이용약관 */
  serviceTerms: boolean;
  /** [필수] 개인정보 수집·이용 */
  privacy: boolean;
  /** [필수] 회의 음성 수집 및 전사 (회의별 동의 A05 는 따로 받는다) */
  voiceCollection: boolean;
  /** [선택] 서비스 소식 수신 */
  marketing: boolean;
}

/**
 * 약관 동의 저장 → 갱신된 User (termsAgreedAt 이 채워진다).
 * TODO(명세): 명세에 없어 B-13(이슈 #15)에서 정한 구조다. 필수 항목이 false 면 400 으로 가정.
 */
export function submitAgreements(body: AgreementsRequest) {
  return api.post<User>('/v1/users/me/agreements', body);
}

/** U04. GET /api/v1/users/me */
export function getMe(signal?: AbortSignal) {
  return api.get<User>('/v1/users/me', { signal });
}
