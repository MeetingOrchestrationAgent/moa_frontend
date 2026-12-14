import { Application } from '@webex/embedded-app-sdk';

/** Webex 밖(일반 브라우저)에서 열면 onReady 가 끝나지 않으므로 시간 제한을 둔다 */
const READY_TIMEOUT_MS = 8_000;

let readyPromise: Promise<Application> | null = null;

/**
 * Embedded Apps SDK 를 한 번만 초기화해 돌려준다.
 * Webex 회의 사이드바 안에서만 성공한다.
 */
export function getEmbeddedApp(): Promise<Application> {
  if (!readyPromise) {
    const app = new Application();
    readyPromise = Promise.race([
      app.onReady().then(() => app),
      new Promise<never>((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                `Embedded Apps SDK 가 ${READY_TIMEOUT_MS / 1000}초 안에 준비되지 않았습니다. Webex 회의 안에서 열었는지 확인하세요.`,
              ),
            ),
          READY_TIMEOUT_MS,
        ),
      ),
    ]).catch((e: unknown) => {
      readyPromise = null; // 다시 시도할 수 있게 한다
      throw e;
    });
  }
  return readyPromise;
}

/**
 * Webex ID 를 비교 가능한 UUID 로 맞춘다.
 * REST personId 는 base64("ciscospark://us/PEOPLE/<uuid>") 형태라 풀어서 마지막 경로를 쓴다.
 */
export function normalizeWebexId(id: string | null | undefined): string | null {
  if (!id) return null;
  let s = id.trim();
  if (s.startsWith('Y2lzY29zcGFyazovL')) {
    try {
      s = atob(s.replace(/-/g, '+').replace(/_/g, '/')).split('/').pop() ?? s;
    } catch {
      /* 그대로 둔다 */
    }
  }
  return s.toLowerCase();
}

/** JWT payload 를 서명 검증 없이 읽는다 (화면 확인용) */
export function decodeJwtPayload(jwt: string | null | undefined): Record<string, unknown> | null {
  const part = jwt?.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** 토큰류는 화면·내보내기에서 길이만 남긴다 */
export function maskSecret(v: string | null | undefined): string | null {
  return v ? `(가림, ${v.length}자)` : null;
}
