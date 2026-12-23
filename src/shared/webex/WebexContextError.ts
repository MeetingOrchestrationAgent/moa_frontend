/**
 * Webex 회의 정보를 읽지 못함.
 * - outside: Webex 밖(일반 브라우저)에서 열었거나 SDK 가 끝내 준비되지 않음
 * - meeting: 회의 패널 안인데 회의 정보를 읽지 못함 (회의 참여 전 등)
 */
export type WebexContextErrorReason = 'outside' | 'meeting';

export class WebexContextError extends Error {
  readonly reason: WebexContextErrorReason;

  constructor(message: string, options?: { cause?: unknown; reason?: WebexContextErrorReason }) {
    super(message, options);
    this.name = 'WebexContextError';
    this.reason = options?.reason ?? 'outside';
  }
}

export function isWebexContextError(e: unknown): e is WebexContextError {
  return e instanceof WebexContextError;
}
