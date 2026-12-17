import { paths } from '@/app/paths';
import { webexLoginStartUrl, type TokenResponse } from '@/shared/api/endpoints';
import { fixtureCallbackHash } from '@/shared/api/fixtures/userStore';
import { env } from '@/shared/config/env';
import { tokenStore } from './tokenStore';

/**
 * U01 Webex 로그인 시작.
 * 콜백은 정해진 React 경로(/auth/complete#status=LOGIN|SIGNUP&ticket=...)로 돌아오므로, 돌아갈 화면은 클라이언트가 기억한다.
 * - redirect: 패널 안에서 그대로 이동 (기본)
 * - popup: 패널(iframe) 안에서 Webex 인가 화면이 막힐 때 새 창으로 연다.
 *   새 창이 토큰을 받으면(로그인, 또는 새 창에서 약관 동의까지 마친 가입) postMessage 로 패널에 넘기고 닫힌다.
 *   가입 티켓은 OAuth 를 시작한 창의 세션에 묶여 있어, 약관 동의도 그 새 창에서 한다.
 */
const RETURN_TO_KEY = 'moa.auth.returnTo';
export const LOGIN_MESSAGE_TYPE = 'moa:login-complete';

export interface LoginMessage {
  type: typeof LOGIN_MESSAGE_TYPE;
  token: Pick<TokenResponse, 'accessToken' | 'tokenType' | 'expiresIn'>;
  /** 새 창에서 회원가입까지 마쳤다 → 패널은 가입 완료(E-01b)를 보여 준다 */
  signedUp?: boolean;
}

/** 새 창 로그인이면 토큰을 연 창(패널)에 넘기고 창을 닫는다. 넘겼으면 true */
export function handOffToOpener(
  token: Pick<TokenResponse, 'accessToken' | 'tokenType' | 'expiresIn'>,
  signedUp = false,
): boolean {
  const opener = window.opener as Window | null;
  if (!opener || opener.closed) return false;
  const message: LoginMessage = {
    type: LOGIN_MESSAGE_TYPE,
    token: {
      accessToken: token.accessToken,
      tokenType: token.tokenType,
      expiresIn: token.expiresIn,
    },
    ...(signedUp ? { signedUp } : {}),
  };
  opener.postMessage(message, window.location.origin);
  window.close();
  return true;
}

export function isLoginMessage(v: unknown): v is LoginMessage {
  return (
    typeof v === 'object' && v !== null && (v as { type?: unknown }).type === LOGIN_MESSAGE_TYPE
  );
}

function loginUrl(): string {
  // dev 가짜 응답 모드: Webex 를 거치지 않고 콜백 결과 화면으로 바로 간다
  if (import.meta.env.DEV && env.useFixtures)
    return `${paths.authComplete}${fixtureCallbackHash()}`;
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

export interface LoginResult {
  /** 새 창에서 회원가입까지 마쳤는가 */
  signedUp: boolean;
}

/** redirect 는 페이지를 떠나므로 끝나지 않는다. popup 은 토큰을 받으면 끝난다. */
export function startWebexLogin(mode: LoginMode, returnTo: string): Promise<LoginResult> {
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
      resolve({ signedUp: event.data.signedUp === true });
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
