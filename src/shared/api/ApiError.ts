import type { ApiErrorBody } from './types';

/** 서버 응답 없이 실패한 경우 (네트워크 단절, CORS, 중단) 의 클라이언트 측 코드 */
export const CLIENT_ERROR_CODES = {
  NETWORK_ERROR: 'NETWORK_ERROR',
  ABORTED: 'ABORTED',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
} as const;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  /** 오류 본문의 code·message·requestId 밖 필드. 예: A01 409 MEETING_EXISTS 의 meetingId */
  readonly details: Readonly<Record<string, unknown>>;

  constructor(status: number, body: ApiErrorBody, options?: { cause?: unknown }) {
    super(body.message, options);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code;
    this.requestId = body.requestId;
    const details: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(body)) {
      if (key !== 'code' && key !== 'message' && key !== 'requestId') details[key] = value;
    }
    this.details = details;
  }

  /** 4xx: 같은 요청을 다시 보내도 결과가 같으므로 재시도하지 않는다 */
  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export function isApiErrorBody(v: unknown): v is ApiErrorBody {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.code === 'string' && typeof o.message === 'string';
}
