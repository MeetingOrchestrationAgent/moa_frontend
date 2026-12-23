import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  controlCollection,
  createMeetingInvite,
  getMeeting,
  endMeeting,
  getProject,
  submitConsent,
  type CollectionAction,
  type ConsentDecision,
} from '@/shared/api/endpoints';
import type { MeetingDetail } from '@/shared/model';

export const meetingKeys = {
  detail: (meetingId: string) => ['meetings', meetingId] as const,
};
export const projectKeys = {
  list: ['projects', 'list'] as const,
  detail: (projectId: string) => ['projects', projectId] as const,
  members: (projectId: string) => ['projects', projectId, 'members'] as const,
  meetings: (projectId: string) => ['projects', projectId, 'meetings'] as const,
  joinRequests: (projectId: string) => ['projects', projectId, 'join-requests'] as const,
};

/** A02 */
export function useMeetingDetail(meetingId: string) {
  return useQuery({
    queryKey: meetingKeys.detail(meetingId),
    queryFn: ({ signal }) => getMeeting(meetingId, signal),
  });
}

/** 회의 초대 링크 만들기. 매번 새 링크를 받는다 */
export function useCreateInvite(meetingId: string) {
  return useMutation({ mutationFn: () => createMeetingInvite(meetingId) });
}

/** P03. 뒤로가기 글자에 프로젝트 이름을 쓴다 */
export function useProject(projectId: string | undefined) {
  return useQuery({
    queryKey: projectKeys.detail(projectId ?? ''),
    queryFn: ({ signal }) => getProject(projectId!, signal),
    enabled: !!projectId,
  });
}

function usePatchMeeting(meetingId: string) {
  const qc = useQueryClient();
  return (patch: Partial<MeetingDetail>) =>
    qc.setQueryData<MeetingDetail>(meetingKeys.detail(meetingId), (old) =>
      old ? { ...old, ...patch } : old,
    );
}

export function useEndMeeting(meeting: MeetingDetail) {
  const qc = useQueryClient();
  const patch = usePatchMeeting(meeting.meetingId);
  return useMutation({
    mutationFn: () => endMeeting(meeting.meetingId),
    onSuccess: (result) => {
      patch({ ...result, collectionStatus: 'STOPPED' });
      void qc.invalidateQueries({ queryKey: projectKeys.meetings(meeting.projectId) });
    },
  });
}

/** A05. 응답의 동의·수집 상태로 회의 상세를 바로 고친다 */
export function useConsentMutation(meetingId: string) {
  const patch = usePatchMeeting(meetingId);
  return useMutation({
    mutationFn: (decision: ConsentDecision) => submitConsent(meetingId, decision),
    onSuccess: (res) => patch(res),
  });
}

/** A06 */
export function useCollectionMutation(meetingId: string) {
  const patch = usePatchMeeting(meetingId);
  return useMutation({
    mutationFn: (action: CollectionAction) => controlCollection(meetingId, action),
    onSuccess: (res) => patch(res),
  });
}
