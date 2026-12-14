/**
 * 서버 ID. 백엔드는 bigint ID 를 문자열로 직렬화한다 (C-05).
 * JS number 로 변환하면 2^53 이상에서 정밀도가 깨지므로 항상 문자열로 다룬다.
 */
export type Id = string;

/** C-05 공통 오류 응답 본문 */
export interface ApiErrorBody {
  code: string;
  message: string;
  requestId?: string;
}

/** C-05 커서 페이징 응답. 다음 페이지가 없으면 nextCursor 는 null. */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

/** 커서 페이징 요청 파라미터 */
export interface CursorParams {
  cursor?: string | null;
  size?: number;
}
