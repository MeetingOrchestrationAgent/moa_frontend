/** Webex 회의 정보를 읽지 못함. Webex 밖에서 열었거나 SDK 가 응답하지 않을 때. */
export class WebexContextError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'WebexContextError';
  }
}

export function isWebexContextError(e: unknown): e is WebexContextError {
  return e instanceof WebexContextError;
}
