import type { AppNotification } from '@/shared/model';
import { api } from '../client';
import type { CursorPage, CursorParams } from '../types';

/*
 * 알림 (B-16).
 * TODO(명세): 명세에 없는 API 다. 이슈 #21 에서 제안한 구조이고 명세 추가가 필요하다.
 * 실시간 이벤트가 없어 화면이 열려 있는 동안 주기적으로 다시 조회한다.
 */

/** 내 알림, 최근 순 */
export function listNotifications(params: CursorParams = {}, signal?: AbortSignal) {
  return api.get<CursorPage<AppNotification>>('/v1/notifications', {
    query: { cursor: params.cursor, size: params.size },
    signal,
  });
}

/** 읽지 않은 알림 수 (앱 머리 알림 버튼의 점) */
export function getUnreadNotificationCount(signal?: AbortSignal) {
  return api.get<{ count: number }>('/v1/notifications/unread-count', { signal });
}

/** 알림 화면을 열면 모두 읽음으로 */
export function markAllNotificationsRead() {
  return api.post<void>('/v1/notifications/read-all');
}
