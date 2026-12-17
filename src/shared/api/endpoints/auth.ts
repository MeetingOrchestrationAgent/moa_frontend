import type { User } from '@/shared/model';
import { api, buildUrl } from '../client';
import { env } from '@/shared/config/env';

/** 로그인·가입 응답 (moa_backend TokenResponse) */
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
 * 인가가 끝나면 서버는 /auth/complete#status=LOGIN|SIGNUP&ticket=... 으로 돌려보낸다.
 */
export function webexLoginStartUrl(inviteCode?: string): string {
  return buildUrl(env.apiBaseUrl, '/v1/auth/webex/start', { inviteCode });
}

/**
 * U03. POST /api/v1/auth/login — 기존 사용자(status=LOGIN)의 일회용 티켓을 MOA 토큰으로 바꾼다.
 * 티켓은 OAuth 를 시작한 브라우저 세션에 묶여 있어 세션 쿠키를 함께 보낸다.
 * TODO(명세): 노션 명세는 POST /auth/token { loginTicket } 이다. 백엔드 구현(moa_backend PR #7)에 맞췄다 (이슈 #26).
 */
export function exchangeLoginTicket(ticket: string, signal?: AbortSignal) {
  return api.post<TokenResponse>('/v1/auth/login', { ticket }, { signal, credentials: 'include' });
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

export interface SignupRequest extends AgreementsRequest {
  /** status=SIGNUP 으로 받은 일회용 가입 티켓 */
  ticket: string;
}

/**
 * POST /api/v1/auth/signup — 신규 사용자(status=SIGNUP)가 약관에 동의하면 가입시키고 MOA 토큰을 준다.
 * 로그인 티켓과 같이 세션 쿠키가 필요하다. 필수 항목이 false 면 400 REQUIRED_AGREEMENT_MISSING.
 * TODO(명세): 노션 명세에 없다. 백엔드 구현(moa_backend PR #7)에 맞췄다 (이슈 #26).
 */
export function signup(body: SignupRequest) {
  return api.post<TokenResponse>('/v1/auth/signup', body, { credentials: 'include' });
}

/** U04. GET /api/v1/users/me */
export function getMe(signal?: AbortSignal) {
  return api.get<User>('/v1/users/me', { signal });
}
