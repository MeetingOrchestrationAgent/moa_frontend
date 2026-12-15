import type { Meeting } from '@/shared/model';
import { isApiError } from '../ApiError';
import { api } from '../client';

/**
 * A03. Webex 회의 컨텍스트로 MOA 회의를 찾는다. 등록되지 않았으면 null.
 *
 * TODO(명세): A03 은 [API 명세서] v1 표에 없다. WBS B-10 메모의 `GET /meetings/by-webex` 를 경로로 쓰고,
 * 쿼리 이름은 A01 의 webexMeetingRef 를, 응답은 Meeting 을 가정했다. 미등록은 404, 프로젝트 멤버가 아니면 403 으로 가정.
 * 명세가 정해지면 이 함수만 고친다.
 */
export async function findMeetingByWebex(
  webexMeetingRef: string,
  signal?: AbortSignal,
): Promise<Meeting | null> {
  try {
    return await api.get<Meeting>('/v1/meetings/by-webex', { query: { webexMeetingRef }, signal });
  } catch (e) {
    if (isApiError(e) && e.status === 404) return null;
    throw e;
  }
}
