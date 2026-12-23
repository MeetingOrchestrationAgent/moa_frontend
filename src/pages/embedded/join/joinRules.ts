import { paths } from '@/app/paths';
import type { JoinRequest, JoinTarget } from '@/shared/model';

/** 참여 요청 화면이 보여 줄 단계 */
export type JoinStep =
  /** E-06 요청 전. 이전 요청이 거절됐으면 rejected */
  | { kind: 'form'; rejected: boolean }
  /** E-06a 수락 대기 */
  | { kind: 'pending'; request: JoinRequest }
  /** 수락됨 → 회의로 이동 */
  | { kind: 'accepted'; to: string };

export function joinStep(target: JoinTarget): JoinStep {
  const r = target.myRequest;
  if (r?.status === 'PENDING') return { kind: 'pending', request: r };
  if (r?.status === 'ACCEPTED')
    return { kind: 'accepted', to: meetingPathAfterJoin(target.meeting) };
  return { kind: 'form', rejected: r?.status === 'REJECTED' };
}

/** 종료된 회의는 요약(E-05), 그 밖에는 AI 채팅(E-03) */
export function meetingPathAfterJoin(meeting: JoinTarget['meeting']): string {
  return meeting.meetingStatus === 'COMPLETED'
    ? paths.embedded.meetingSummary(meeting.meetingId)
    : paths.embedded.meetingChat(meeting.meetingId);
}

/** 수락을 기다리는 동안 다시 조회하는 간격. 실시간 이벤트가 생기면 바꾼다 (이슈 #21) */
export const JOIN_POLL_MS = 3000;

/** 14:41 */
export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
