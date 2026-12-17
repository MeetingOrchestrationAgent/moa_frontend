import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  acceptJoinRequest,
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  rejectJoinRequest,
} from '@/shared/api/endpoints';
import { tokenStore } from '@/shared/auth/tokenStore';
import type { JoinRequest } from '@/shared/model';
import { projectKeys } from '../meeting/meetingQueries';
import { NOTIFICATIONS_POLL_MS, UNREAD_POLL_MS } from './notificationRules';

export const notificationKeys = {
  list: ['notifications', 'list'] as const,
  unread: ['notifications', 'unread'] as const,
};

const PAGE = 20;

/** 알림 목록. poll 이면 화면이 열려 있는 동안 다시 조회한다 */
export function useNotifications({ poll = false }: { poll?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: notificationKeys.list,
    queryFn: ({ pageParam, signal }) =>
      listNotifications({ cursor: pageParam, size: PAGE }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: poll ? NOTIFICATIONS_POLL_MS : false,
  });
}

/** 읽지 않은 알림 수 (앱 머리) */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: ({ signal }) => getUnreadNotificationCount(signal),
    select: (d) => d.count,
    enabled: !!tokenStore.getAccessToken(),
    refetchInterval: UNREAD_POLL_MS,
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => qc.setQueryData(notificationKeys.unread, { count: 0 }),
  });
}

export type JoinDecision = 'ACCEPTED' | 'REJECTED';

/** 참여 요청 수락·거절. 수락하면 그 프로젝트 멤버 목록도 다시 읽는다 */
export function useResolveJoinRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ request, decision }: { request: JoinRequest; decision: JoinDecision }) =>
      decision === 'ACCEPTED'
        ? acceptJoinRequest(request.joinRequestId)
        : rejectJoinRequest(request.joinRequestId),
    onSettled: (_, __, { request }) => {
      void qc.invalidateQueries({ queryKey: notificationKeys.list });
      void qc.invalidateQueries({ queryKey: projectKeys.members(request.projectId) });
      void qc.invalidateQueries({ queryKey: projectKeys.joinRequests(request.projectId) });
    },
  });
}
