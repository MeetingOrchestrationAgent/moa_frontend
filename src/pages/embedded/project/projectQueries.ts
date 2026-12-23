import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError, loadAllPages } from '@/shared/api';
import {
  createProject,
  deleteProject,
  existingMeetingId,
  findMeetingByWebex,
  joinMeeting,
  listMembers,
  listProjectJoinRequests,
  listProjectMeetings,
  listProjects,
  registerMeeting,
  removeMember,
  renameProject,
} from '@/shared/api/endpoints';
import type { Member, Project } from '@/shared/model';
import { getWebexContext } from '@/shared/webex/context';
import { projectKeys } from '../meeting/meetingQueries';
import { webexMeetingIds } from './projectRules';

export { useProject } from '../meeting/meetingQueries';

const PAGE = 20;

/** P02. 커서로 더 불러온다 */
export function useProjects() {
  return useInfiniteQuery({
    queryKey: projectKeys.list,
    queryFn: ({ pageParam, signal }) => listProjects({ cursor: pageParam, size: PAGE }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** P06. 상세·설정·멤버 화면이 같이 쓴다 */
export function useMembers(projectId: string) {
  return useQuery({
    queryKey: projectKeys.members(projectId),
    queryFn: ({ signal }) =>
      loadAllPages((cursor) => listMembers(projectId, { cursor, size: 100 }, signal)),
  });
}

/** 멤버 화면의 참여 요청 목록을 다시 읽는 간격 */
export const JOIN_REQUESTS_POLL_MS = 5000;

/** 프로젝트 처리 대기 참여 요청 (이슈 #34). 소유자·관리자일 때만 부른다 */
export function useProjectJoinRequests(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: projectKeys.joinRequests(projectId),
    queryFn: ({ signal }) => listProjectJoinRequests(projectId, signal),
    enabled,
    // 초대 링크로 들어온 요청을 화면을 다시 열지 않아도 보도록 주기적으로 다시 읽는다 (알림 API 가 아직 없음)
    refetchInterval: enabled ? JOIN_REQUESTS_POLL_MS : false,
  });
}

/** A10 */
export function useProjectMeetings(projectId: string) {
  return useQuery({
    queryKey: projectKeys.meetings(projectId),
    queryFn: ({ signal }) =>
      loadAllPages((cursor) => listProjectMeetings(projectId, { cursor, size: 50 }, signal)),
  });
}

export type CurrentWebexMeeting =
  | { kind: 'outside' }
  | { kind: 'registered'; meetingId: string; projectId: string }
  | {
      kind: 'unregistered';
      webexMeetingId: string;
      webexScheduledMeetingId: string | null;
      title: string | null;
    }
  /** 다른 프로젝트에 등록돼 있어 볼 수 없거나(403) 확인하지 못함 */
  | { kind: 'unknown' };

/** 지금 열린 Webex 회의와 그 등록 상태 (A03). "현재 Webex 회의 연결" 버튼에 쓴다 */
export function useCurrentWebexMeeting() {
  return useQuery({
    queryKey: ['webex', 'current-meeting'],
    queryFn: async ({ signal }): Promise<CurrentWebexMeeting> => {
      let context;
      try {
        context = await getWebexContext();
      } catch {
        return { kind: 'outside' };
      }
      try {
        const { webexMeetingId, webexScheduledMeetingId } = webexMeetingIds(context.meeting);
        const meeting = await findMeetingByWebex(webexMeetingId, signal);
        return meeting
          ? { kind: 'registered', meetingId: meeting.meetingId, projectId: meeting.projectId }
          : {
              kind: 'unregistered',
              webexMeetingId,
              webexScheduledMeetingId,
              title: context.meeting.title,
            };
      } catch {
        return { kind: 'unknown' };
      }
    },
    retry: false,
    staleTime: 30_000,
  });
}

/** P01. 만든 프로젝트를 목록 맨 앞과 상세 캐시에 넣는다 */
export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createProject(name.trim()),
    onSuccess: (project) => {
      qc.setQueryData(projectKeys.detail(project.projectId), project);
      void qc.invalidateQueries({ queryKey: projectKeys.list });
    },
  });
}

/** P04 */
export function useRenameProject(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => renameProject(projectId, name.trim()),
    onSuccess: (project) => {
      qc.setQueryData<Project>(projectKeys.detail(projectId), project);
      void qc.invalidateQueries({ queryKey: projectKeys.list });
    },
  });
}

/** P09. 지운 프로젝트의 캐시를 버린다 */
export function useDeleteProject(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => deleteProject(projectId),
    onSuccess: () => {
      qc.removeQueries({ queryKey: projectKeys.detail(projectId) });
      void qc.invalidateQueries({ queryKey: projectKeys.list });
      void qc.invalidateQueries({ queryKey: ['webex', 'current-meeting'] });
    },
  });
}

/** P10. 성공하면 목록에서 바로 뺀다. 이미 없는 멤버(404)도 목록을 다시 읽는다 */
export function useRemoveMember(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => removeMember(projectId, userId),
    onSuccess: (_res, userId) => {
      qc.setQueryData<Member[]>(projectKeys.members(projectId), (old) =>
        old?.filter((m) => m.userId !== userId),
      );
    },
    onError: (e) => {
      if (isApiError(e) && (e.status === 404 || e.status === 409)) {
        void qc.invalidateQueries({ queryKey: projectKeys.members(projectId) });
      }
    },
  });
}

/**
 * A01. 등록되면 진입 확인·회의 목록을 다시 읽는다.
 * 같은 프로젝트에 이미 등록된 회의(409 + meetingId)면 내 참가 기록(A21)을 만들고 그 회의로 간다.
 * 다른 프로젝트 회의(409, meetingId 없음)는 오류로 남긴다.
 */
export function useRegisterMeeting(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      webexMeetingId: string;
      webexScheduledMeetingId?: string;
      webexJoinUrl?: string;
      title: string;
    }): Promise<{ meetingId: string }> => {
      try {
        return await registerMeeting(projectId, body);
      } catch (e) {
        const meetingId = existingMeetingId(e);
        if (!meetingId) throw e;
        await joinMeeting(meetingId);
        return { meetingId };
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['webex', 'current-meeting'] });
      void qc.invalidateQueries({ queryKey: projectKeys.meetings(projectId) });
    },
  });
}
