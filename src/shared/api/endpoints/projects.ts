import type { Meeting, Member, MeetingStatus, Project } from '@/shared/model';
import { isApiError } from '../ApiError';
import { api } from '../client';
import { withMeetingStatus } from './meetingAdapters';
import type { CursorPage, CursorParams } from '../types';

const enc = encodeURIComponent;
const base = (projectId: string) => `/v1/projects/${enc(projectId)}`;

/** P01. 프로젝트를 만들고 만든 사람을 OWNER 로 등록한다 */
export function createProject(name: string) {
  return api.post<Project>('/v1/projects', { name });
}

/** P02. 내가 속한 프로젝트 */
export function listProjects(params: CursorParams = {}, signal?: AbortSignal) {
  return api.get<CursorPage<Project>>('/v1/projects', {
    query: { cursor: params.cursor, size: params.size },
    signal,
  });
}

/** P03. GET /api/v1/projects/{projectId} — 프로젝트 상세와 내 역할 */
export function getProject(projectId: string, signal?: AbortSignal) {
  return api.get<Project>(base(projectId), { signal });
}

/** P04. 이름 변경. 프로젝트 관리 권한(OWNER·ADMIN) */
export function renameProject(projectId: string, name: string) {
  return api.patch<Project>(base(projectId), { name });
}

/** P09. 프로젝트 삭제 (회의·전사·요약·참여자 함께 삭제). 소유자만 */
export function deleteProject(projectId: string) {
  return api.delete<void>(base(projectId));
}

/** P06. 활성 멤버와 프로젝트 역할 */
export function listMembers(projectId: string, params: CursorParams = {}, signal?: AbortSignal) {
  return api.get<CursorPage<Member>>(`${base(projectId)}/members`, {
    query: { cursor: params.cursor, size: params.size },
    signal,
  });
}

/** P10. 멤버 삭제. 소유자만, 소유자 자신은 409 CANNOT_REMOVE_OWNER. 기존 참가 이력은 남는다 */
export function removeMember(projectId: string, userId: string) {
  return api.delete<void>(`${base(projectId)}/members/${enc(userId)}`);
}

/**
 * A10. 내 참가 기록이 있는 프로젝트 회의.
 * TODO: meetingStatus 거르기는 아직 쓰는 곳이 없다. moa_backend 는 IN_PROGRESS·COMPLETED 를 받으므로 쓸 때 값을 바꿔 보낸다.
 */
export async function listProjectMeetings(
  projectId: string,
  params: CursorParams & { meetingStatus?: MeetingStatus } = {},
  signal?: AbortSignal,
): Promise<CursorPage<Meeting>> {
  const page = await api.get<CursorPage<Meeting>>(`${base(projectId)}/meetings`, {
    query: { cursor: params.cursor, size: params.size, meetingStatus: params.meetingStatus },
    signal,
  });
  return { ...page, items: page.items.map(withMeetingStatus) };
}

/**
 * A01. 지금 열린 Webex 회의를 프로젝트에 등록하고 등록자를 HOST 참가자로 기록한다. 프로젝트 활성 멤버만.
 * 이미 등록된 회의면 409 MEETING_EXISTS 이고, 같은 프로젝트일 때만 본문에 기존 meetingId 가 온다.
 */
export async function registerMeeting(
  projectId: string,
  body: {
    webexMeetingId: string;
    title: string;
    webexJoinUrl?: string;
    /** 예약 회의 ID(Embedded SDK meeting.id). 백엔드가 AI 입장 때 Webex webLink 조회에 쓴다 */
    webexScheduledMeetingId?: string;
  },
) {
  return withMeetingStatus(await api.post<Meeting>(`${base(projectId)}/meetings`, body));
}

/** A01 의 409 MEETING_EXISTS 가 알려 준 기존 회의 ID. 다른 프로젝트 회의라 ID 가 없거나 다른 오류면 null */
export function existingMeetingId(e: unknown): string | null {
  if (!isApiError(e) || e.status !== 409 || e.code !== 'MEETING_EXISTS') return null;
  const id = e.details.meetingId;
  return typeof id === 'string' && id ? id : null;
}
