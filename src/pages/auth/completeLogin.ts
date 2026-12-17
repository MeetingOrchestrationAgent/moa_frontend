import { exchangeLoginTicket, type TokenResponse } from '@/shared/api/endpoints';
import { takeReturnTo } from '@/shared/auth/login';
import { tokenStore } from '@/shared/auth/tokenStore';

/** 로그인 콜백 결과. LOGIN 은 기존 사용자, SIGNUP 은 약관 동의 전 신규 사용자 */
export interface AuthCallback {
  status: 'LOGIN' | 'SIGNUP';
  ticket: string;
}

/** URL 프래그먼트 (/auth/complete#status=LOGIN|SIGNUP&ticket=...) */
export function readAuthCallback(hash: string): AuthCallback | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const status = params.get('status');
  const ticket = params.get('ticket');
  if (!ticket || (status !== 'LOGIN' && status !== 'SIGNUP')) return null;
  return { status, ticket };
}

export interface CompletedLogin {
  token: TokenResponse;
  /** 돌아갈 내부 경로 */
  returnTo: string | null;
}

// 일회용 티켓이라 StrictMode 의 두 번 실행에서도 한 번만 교환한다
const inflight = new Map<string, Promise<CompletedLogin>>();
let rememberedReturnTo: string | null | undefined;

/** 로그인 전에 기억한 경로. 한 페이지에서 한 번만 꺼낸다. */
export function loginReturnTo(): string | null {
  if (rememberedReturnTo === undefined) rememberedReturnTo = takeReturnTo();
  return rememberedReturnTo;
}

/** U03 로 토큰을 받아 저장한다 */
export function completeLogin(ticket: string): Promise<CompletedLogin> {
  let p = inflight.get(ticket);
  if (!p) {
    p = exchangeLoginTicket(ticket).then((token) => {
      tokenStore.save(token);
      return { token, returnTo: token.returnTo ?? loginReturnTo() };
    });
    inflight.set(ticket, p);
  }
  return p;
}
