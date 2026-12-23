import { useOutletContext } from 'react-router';
import type { MeetingDetail } from '@/shared/model';

/** MeetingLayout 이 탭 화면(Outlet)에 넘기는 값 */
export interface MeetingOutletContext {
  meeting: MeetingDetail;
}

export function useMeetingOutlet() {
  return useOutletContext<MeetingOutletContext>();
}

export function isMeetingLive(m: Pick<MeetingDetail, 'meetingStatus'>) {
  return m.meetingStatus === 'IN_PROGRESS' || m.meetingStatus === 'REGISTERED';
}
