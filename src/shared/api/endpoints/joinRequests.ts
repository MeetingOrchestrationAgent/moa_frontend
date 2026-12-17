import type { JoinRequest, JoinTarget } from '@/shared/model';
import { api } from '../client';

/*
 * 프로젝트 참여 요청 (B-16).
 * TODO(명세): 명세에 없는 API 다. 이슈 #21 에서 제안한 구조이고 명세 추가가 필요하다.
 * 멤버가 아니면 A03 이 403 이라 meetingId 를 알 수 없다. 그래서 회의는 Webex 회의 식별자(webexMeetingRef)로 찾는다.
 */

const enc = encodeURIComponent;

/** 이 Webex 회의가 연결된 프로젝트·소유자·회의와 내 최근 요청. 등록되지 않은 회의면 404 */
export function getMyJoinRequest(webexMeetingRef: string, signal?: AbortSignal) {
  return api.get<JoinTarget>('/v1/join-requests/me', { query: { webexMeetingRef }, signal });
}

/** 참여 요청 보내기. 이미 멤버면 409 ALREADY_MEMBER, 대기 중인 요청이 있으면 409 JOIN_REQUEST_EXISTS */
export function createJoinRequest(webexMeetingRef: string) {
  return api.post<JoinRequest>('/v1/join-requests', { webexMeetingRef });
}

/** 내 요청 취소 (대기 중일 때만) */
export function cancelJoinRequest(joinRequestId: string) {
  return api.delete<void>(`/v1/join-requests/${enc(joinRequestId)}`);
}

/**
 * 한 프로젝트의 처리 대기 참여 요청 (소유자·관리자, 그 외 403). 멤버 화면에서 수락·거절한다 (이슈 #34).
 * TODO(명세): 이슈 #34 에서 추가 제안한 API 다.
 */
export function listProjectJoinRequests(projectId: string, signal?: AbortSignal) {
  return api.get<JoinRequest[]>(`/v1/projects/${enc(projectId)}/join-requests`, {
    query: { status: 'PENDING' },
    signal,
  });
}

/** 소유자가 수락. 요청자를 MEMBER 로 추가한다. 이미 처리됐으면 409 JOIN_REQUEST_ALREADY_RESOLVED */
export function acceptJoinRequest(joinRequestId: string) {
  return api.post<JoinRequest>(`/v1/join-requests/${enc(joinRequestId)}/accept`);
}

/** 소유자가 거절 */
export function rejectJoinRequest(joinRequestId: string) {
  return api.post<JoinRequest>(`/v1/join-requests/${enc(joinRequestId)}/reject`);
}
