import { paths } from '@/app/paths';
import { webexLoginStartUrl, type TokenResponse } from '@/shared/api/endpoints';
import { FIXTURE_LOGIN_TICKET } from '@/shared/api/fixtures/data';
import { env } from '@/shared/config/env';
import { tokenStore } from './tokenStore';

/**
 * U01 Webex 로그인 시작.
 * U02 콜백은 정해진 React 경로(/auth/complete#loginTicket=...)로 돌아오므로, 돌아갈 화면은 클라이언트가 기억한다.
 * - redirect: 패널 안에서 그대로 이동 (기본)
 * - popup: 패널(iframe) 안에서 Webex 인가 화면이 막힐 때 새 창으로 연다.
 *   새 창의 /auth/complete 가 토큰을 받으면 postMessage 로 패널에 넘기고 닫힌다.
 */
const RETURN_TO_KEY = 'moa.auth.returnTo';
export const LOGIN_MESSAGE_TYPE = 'moa:login-complete';

export interface LoginMessage {
  type: typeof LOGIN_MESSAGE_TYPE;
  token: Pick<TokenResponse, 'accessToken' | 'tokenType' | 'expiresIn'>;
}

export function isLoginMessage(v: unknown): v is LoginMessage {
  return (
    typeof v === 'object' && v !== null && (v as { type?: unknown }).type === LOGIN_MESSAGE_TYPE
  );
}

function loginUrl(): string {
  // dev 가짜 응답 모드: Webex 를 거치지 않고 콜백 결과 화면으로 바로 간다
  if (import.meta.env.DEV && env.useFixtures)
    return `${paths.authComplete}#loginTicket=${FIXTURE_LOGIN_TICKET}`;
  return webexLoginStartUrl();
}

export function rememberReturnTo(path: string) {
  try {
    sessionStorage.setItem(RETURN_TO_KEY, path);
  } catch {
    /* 저장소를 못 쓰면 처음 화면으로 돌아간다 */
  }
}

export function takeReturnTo(): string | null {
  try {
    const v = sessionStorage.getItem(RETURN_TO_KEY);
    sessionStorage.removeItem(RETURN_TO_KEY);
    // 외부 주소로 보내지 않도록 내부 상대 경로만 받는다
    return v && v.startsWith('/') && !v.startsWith('//') ? v : null;
  } catch {
    return null;
  }
}

export type LoginMode = 'redirect' | 'popup';

/** redirect 는 페이지를 떠나므로 끝나지 않는다. popup 은 토큰을 받으면 끝난다. */
export function startWebexLogin(mode: LoginMode, returnTo: string): Promise<void> {
  rememberReturnTo(returnTo);
  const url = loginUrl();

  if (mode === 'redirect') {
    window.location.assign(url);
    return new Promise(() => {});
  }

  const popup = window.open(url, 'moa-webex-login', 'popup,width=520,height=720');
  if (!popup) {
    return Promise.reject(
      new Error('새 창이 차단되었습니다. 팝업을 허용한 뒤 다시 시도해 주세요.'),
    );
  }

  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !isLoginMessage(event.data)) return;
      tokenStore.save(event.data.token);
      cleanup();
      resolve();
    };
    const timer = window.setInterval(() => {
      if (popup.closed) {
        cleanup();
        reject(new Error('로그인 창이 닫혔습니다.'));
      }
    }, 500);
    function cleanup() {
      window.removeEventListener('message', onMessage);
      window.clearInterval(timer);
    }
    window.addEventListener('message', onMessage);
  });
}
