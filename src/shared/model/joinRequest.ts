import type { Id } from '@/shared/api';
import type { MeetingStatus } from './status';

/*
 * 프로젝트 참여 요청 (B-16, 이슈 #21).
 * TODO(명세): 참여 요청 API 는 명세에 없다. 이슈 #21 에서 제안한 구조이고 명세 추가가 필요하다.
 */

export const JOIN_REQUEST_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELED'] as const;
export type JoinRequestStatus = (typeof JOIN_REQUEST_STATUSES)[number];

export interface JoinRequester {
  userId: Id;
  name?: string | null;
  nickname?: string | null;
  email?: string | null;
}

export interface JoinRequest {
  joinRequestId: Id;
  projectId: Id;
  /** 요청을 보낸 회의 */
  meetingId: Id;
  requester: JoinRequester;
  status: JoinRequestStatus;
  /** UTC ISO 8601 */
  requestedAt: string;
  resolvedAt?: string | null;
}

/**
 * 멤버가 아닌 사람이 참여 요청 화면에서 보는 정보.
 * 멤버가 아니면 회의·프로젝트 조회(A02, A03, P03)가 403 이라, 화면에 필요한 것만 이 응답에 담는다.
 */
export interface JoinTarget {
  project: { projectId: Id; name: string };
  owner: { userId: Id; nickname?: string | null };
  meeting: { meetingId: Id; title: string; meetingStatus: MeetingStatus };
  /** 이 회의에서 보낸 가장 최근 내 요청. 보낸 적 없으면 null */
  myRequest: JoinRequest | null;
}
