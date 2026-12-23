import { compileLivePaths, isLivePath } from '@/shared/api/livePaths';
import { env } from '@/shared/config/env';

export const eventsPath = (meetingId: string) =>
  `/v1/meetings/${encodeURIComponent(meetingId)}/events`;

/**
 * moa_backend 의 회의 이벤트 스트림(SSE)을 쓰는지.
 * 가짜 데이터만 쓰는 dev 모드는 쓰지 않고(WebSocket 가짜 흐름), 혼합 모드는 이벤트 경로가 실제 백엔드일 때만 쓴다.
 */
export function usesBackendStream(meetingId: string) {
  if (!env.useFixtures) return true;
  return isLivePath(eventsPath(meetingId), compileLivePaths(env.apiLivePaths));
}
