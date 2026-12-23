import { queryOptions, useQuery } from '@tanstack/react-query';
import { getSummary } from '@/shared/api/endpoints';
import { liveKeys } from '../live/liveQueries';

/**
 * A17. 생성 중(PENDING)이면 5초마다 다시 읽는다.
 * 종료된 회의는 실시간 연결을 열지 않아 SUMMARY_STATUS_CHANGED 를 못 받을 수 있기 때문이다.
 * 연결이 열려 있으면(종료 처리 중) 이벤트를 받는 즉시 다시 읽는다 (useMeetingLive).
 */
export function summaryQueryOptions(meetingId: string) {
  return queryOptions({
    queryKey: liveKeys.summary(meetingId),
    queryFn: ({ signal }) => getSummary(meetingId, signal),
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' ? 5000 : false),
  });
}

export function useSummary(meetingId: string) {
  return useQuery(summaryQueryOptions(meetingId));
}
