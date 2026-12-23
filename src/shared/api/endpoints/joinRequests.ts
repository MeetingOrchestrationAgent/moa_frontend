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

/** moa_backend ProjectJoinRequestResponse. 초대 링크(I04)로 보낸 요청이라 회의 ID 가 없다 */
interface BackendJoinRequest {
  requestId: string;
  userId: string;
  name?: string | null;
  email?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
}

function isBackendJoinRequest(v: unknown): v is BackendJoinRequest {
  return typeof v === 'object' && v !== null && 'requestId' in v;
}

/**
 * 백엔드 응답을 화면이 쓰는 JoinRequest 로 바꾼다. 가짜 데이터는 이미 JoinRequest 모양이라 그대로 둔다.
 * 백엔드의 APPROVED 는 화면의 ACCEPTED 다.
 */
export function toJoinRequest(
  raw: BackendJoinRequest | JoinRequest,
  projectId: string,
): JoinRequest {
  if (!isBackendJoinRequest(raw)) return raw;
  return {
    joinRequestId: raw.requestId,
    projectId,
    meetingId: '',
    requester: { userId: raw.userId, name: raw.name ?? null, email: raw.email ?? null },
    status: raw.status === 'APPROVED' ? 'ACCEPTED' : raw.status,
    requestedAt: raw.requestedAt,
  };
}

/** 한 프로젝트의 처리 대기 참여 요청 (moa_backend: 프로젝트 소유자만, 그 외 403). 멤버 화면에서 수락·거절한다 */
export async function listProjectJoinRequests(projectId: string, signal?: AbortSignal) {
  const list = await api.get<(BackendJoinRequest | JoinRequest)[]>(
    `/v1/projects/${enc(projectId)}/join-requests`,
    { query: { status: 'PENDING' }, signal },
  );
  return list.map((r) => toJoinRequest(r, projectId));
}

/**
 * PATCH /api/v1/projects/{projectId}/join-requests/{requestId} — 소유자가 승인(APPROVED)·거절(REJECTED)한다.
 * 승인하면 요청자를 멤버로 추가한다. 이미 다르게 처리됐으면 409 PROJECT_JOIN_REQUEST_ALREADY_DECIDED.
 */
async function decideJoinRequest(
  projectId: string,
  joinRequestId: string,
  status: 'APPROVED' | 'REJECTED',
) {
  const raw = await api.patch<BackendJoinRequest | JoinRequest>(
    `/v1/projects/${enc(projectId)}/join-requests/${enc(joinRequestId)}`,
    { status },
  );
  return toJoinRequest(raw, projectId);
}

/** 소유자가 수락 */
export function acceptJoinRequest(request: Pick<JoinRequest, 'projectId' | 'joinRequestId'>) {
  return decideJoinRequest(request.projectId, request.joinRequestId, 'APPROVED');
}

/** 소유자가 거절 */
export function rejectJoinRequest(request: Pick<JoinRequest, 'projectId' | 'joinRequestId'>) {
  return decideJoinRequest(request.projectId, request.joinRequestId, 'REJECTED');
}
