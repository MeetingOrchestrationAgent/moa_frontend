import { api } from '../client';

/*
 * 회의 초대 링크로 들어온 사람의 확인·참여 요청 (moa_backend I03·I04).
 * 링크는 백엔드가 `프론트 주소/join/{inviteCode}` 로 만든다 (I01, createMeetingInvite).
 */

const enc = encodeURIComponent;

/** 백엔드 참여 요청 상태 */
export type InviteJoinStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/**
 * I03 응답. 프로젝트 멤버에게만 meetingId·webexJoinUrl 을 준다.
 * 멤버가 아니면 둘 다 null 이고, 이 프로젝트에 보낸 내 최근 요청 상태(승인된 것은 제외)를 준다.
 */
export interface MeetingInviteResolution {
  meetingId: string | null;
  projectMember: boolean;
  webexJoinUrl: string | null;
  joinRequestStatus: InviteJoinStatus | null;
}

/** I04 응답 (moa_backend ProjectJoinRequestResponse) */
export interface InviteJoinRequest {
  requestId: string;
  userId: string;
  name: string | null;
  email: string | null;
  status: InviteJoinStatus;
  requestedAt: string;
}

/**
 * I03. GET /api/v1/meeting-invites/{inviteCode}
 * 없는 링크 404 MEETING_INVITE_NOT_FOUND, 만료 410 MEETING_INVITE_EXPIRED, 종료된 회의 409 MEETING_ALREADY_ENDED.
 */
export function resolveMeetingInvite(inviteCode: string, signal?: AbortSignal) {
  return api.get<MeetingInviteResolution>(`/v1/meeting-invites/${enc(inviteCode)}`, { signal });
}

/**
 * I04. POST /api/v1/meeting-invites/{inviteCode}/join-requests — 프로젝트 참여를 요청한다.
 * 대기·거절된 요청이 있으면 그 요청을 돌려준다. 이미 멤버면 409 MEMBER_ALREADY_EXISTS.
 */
export function requestJoinByInvite(inviteCode: string) {
  return api.post<InviteJoinRequest>(`/v1/meeting-invites/${enc(inviteCode)}/join-requests`);
}
