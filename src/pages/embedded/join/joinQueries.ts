import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cancelJoinRequest, createJoinRequest, getMyJoinRequest } from '@/shared/api/endpoints';
import type { JoinRequest, JoinTarget } from '@/shared/model';
import { isApiError } from '@/shared/api';
import { getWebexContext } from '@/shared/webex/context';
import { isWebexContextError } from '@/shared/webex/WebexContextError';
import { JOIN_POLL_MS } from './joinRules';

export const joinKey = ['join', 'me'] as const;

export interface JoinData {
  webexMeetingRef: string;
  target: JoinTarget;
}

/** 지금 Webex 회의의 참여 요청 정보. 수락을 기다리는 동안 다시 조회한다 */
export function useJoinTarget() {
  return useQuery({
    queryKey: joinKey,
    queryFn: async ({ signal }): Promise<JoinData> => {
      const context = await getWebexContext();
      const webexMeetingRef = context.meeting.instanceId || context.meeting.id;
      const target = await getMyJoinRequest(webexMeetingRef, signal);
      return { webexMeetingRef, target };
    },
    refetchInterval: (q) =>
      q.state.data?.target.myRequest?.status === 'PENDING' ? JOIN_POLL_MS : false,
    staleTime: 0,
    // Webex 밖(SDK 준비 실패)과 4xx 는 다시 해도 같다
    retry: (count, error: unknown) =>
      !isWebexContextError(error) && !(isApiError(error) && error.isClientError) && count < 2,
  });
}

function useSetMyRequest() {
  const qc = useQueryClient();
  return (request: JoinRequest | null) =>
    qc.setQueryData<JoinData>(joinKey, (prev) =>
      prev ? { ...prev, target: { ...prev.target, myRequest: request } } : prev,
    );
}

export function useSendJoinRequest() {
  const qc = useQueryClient();
  const setMyRequest = useSetMyRequest();
  return useMutation({
    mutationFn: (webexMeetingRef: string) => createJoinRequest(webexMeetingRef),
    onSuccess: setMyRequest,
    // 이미 보낸 요청이 있거나 멤버가 됐으면(409) 최신 상태로
    onError: () => void qc.invalidateQueries({ queryKey: joinKey }),
  });
}

export function useCancelJoinRequest() {
  const qc = useQueryClient();
  const setMyRequest = useSetMyRequest();
  return useMutation({
    mutationFn: (request: JoinRequest) => cancelJoinRequest(request.joinRequestId),
    onSuccess: (_, request) => setMyRequest({ ...request, status: 'CANCELED' }),
    // 그사이 수락·거절됐으면(409) 최신 상태로
    onError: () => void qc.invalidateQueries({ queryKey: joinKey }),
  });
}
