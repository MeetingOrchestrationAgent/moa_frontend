import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@/shared/api';
import {
  askQuestion,
  cancelInteraction,
  getInteraction,
  joinAgent,
  listInteractions,
  listParticipants,
  listTranscripts,
  type AskRequest,
} from '@/shared/api/endpoints';
import type { Interaction, MeetingDetail, Participant } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { meetingKeys } from '../meetingQueries';
import {
  emptyTranscript,
  mergeSegments,
  sortInteractions,
  type TranscriptState,
} from './liveState';

/** meetingKeys.detail 아래에 둔다. 회의 상세만 다시 읽을 때는 exact: true 로 무효화한다 */
export const liveKeys = {
  transcripts: (meetingId: string) => ['meetings', meetingId, 'transcripts'] as const,
  interactions: (meetingId: string) => ['meetings', meetingId, 'interactions'] as const,
  interaction: (meetingId: string, interactionId: string) =>
    ['meetings', meetingId, 'interactions', interactionId] as const,
  participants: (meetingId: string) => ['meetings', meetingId, 'participants'] as const,
  summary: (meetingId: string) => ['meetings', meetingId, 'summary'] as const,
};

const MAX_PAGES = 50;

/** A16 을 끝까지 읽는다 */
export async function loadTranscriptsAfter(
  meetingId: string,
  afterSeq: number,
  signal?: AbortSignal,
) {
  const items = [];
  let after: number | null = afterSeq;
  for (let i = 0; i < MAX_PAGES && after !== null; i += 1) {
    const page = await listTranscripts(meetingId, { afterSeq: after, size: 200 }, signal);
    items.push(...page.items);
    after = page.nextAfterSeq;
  }
  return items;
}

/**
 * 확정 전사 + 중간 전사. 처음에 A16 으로 채우고 그 뒤로는 W01 이벤트로만 고친다 (staleTime 무한).
 */
export function useTranscripts(meetingId: string, enabled = true) {
  return useQuery({
    queryKey: liveKeys.transcripts(meetingId),
    queryFn: async ({ signal }): Promise<TranscriptState> =>
      mergeSegments(emptyTranscript, await loadTranscriptsAfter(meetingId, 0, signal)),
    staleTime: Infinity,
    enabled,
  });
}

async function loadAll<T>(
  load: (cursor: string | null) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const page = await load(cursor);
    items.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return items;
}

/** A14. 이벤트가 상태를 고치고, 모르는 문답이나 끝난 문답이 생기면 다시 읽는다 */
export function useInteractions(meetingId: string, { poll = false } = {}) {
  return useQuery({
    queryKey: liveKeys.interactions(meetingId),
    queryFn: async ({ signal }) =>
      sortInteractions(
        await loadAll((cursor) => listInteractions(meetingId, { cursor, size: 50 }, signal)),
      ),
    staleTime: Infinity,
    // poll: 실시간 연결이 없는 화면(종료된 회의)은 끝나지 않은 답변이 있는 동안 2초마다 다시 읽는다
    refetchInterval: (q) =>
      poll && q.state.data?.some((i) => !isInteractionFinished(i.status)) ? 2000 : false,
  });
}

/** A15. 끝난 답변의 근거 */
export function useInteractionDetail(meetingId: string, interaction: Interaction) {
  return useQuery({
    queryKey: liveKeys.interaction(meetingId, interaction.interactionId),
    queryFn: ({ signal }) => getInteraction(meetingId, interaction.interactionId, signal),
    enabled: interaction.status === 'COMPLETED',
    staleTime: Infinity,
  });
}

/** A07. participantId → 표시 이름 */
export function useParticipants(meetingId: string) {
  return useQuery({
    queryKey: liveKeys.participants(meetingId),
    queryFn: ({ signal }) =>
      loadAll((cursor) => listParticipants(meetingId, { cursor, size: 100 }, signal)),
    select: (list: Participant[]) => new Map(list.map((p) => [p.participantId, p])),
    staleTime: 60_000,
  });
}

/** Participant 에는 이름이 nickname 뿐이다 (명세 Participant) */
export function participantName(
  participants: Map<string, Participant> | undefined,
  participantId: string | null | undefined,
): string | null {
  if (!participantId) return null;
  return participants?.get(participantId)?.nickname ?? null;
}

function usePatchMeeting(meetingId: string) {
  const qc = useQueryClient();
  return (patch: (d: MeetingDetail) => Partial<MeetingDetail>) =>
    qc.setQueryData<MeetingDetail>(meetingKeys.detail(meetingId), (old) =>
      old ? { ...old, ...patch(old) } : old,
    );
}

/** A12. 접수되면 목록과 질문 잠금에 바로 넣는다. 다른 질문이 잠금을 잡았으면(409) 회의 상세를 다시 읽는다 */
export function useAskMutation(meeting: MeetingDetail) {
  const qc = useQueryClient();
  const patchMeeting = usePatchMeeting(meeting.meetingId);
  return useMutation({
    mutationFn: ({ body, key }: { body: AskRequest; key: string }) =>
      askQuestion(meeting.meetingId, body, key),
    onSuccess: (res, { body }) => {
      qc.setQueryData<Interaction[]>(liveKeys.interactions(meeting.meetingId), (old) => {
        if (!old || old.some((x) => x.interactionId === res.interactionId)) return old;
        const now = new Date().toISOString();
        return sortInteractions([
          ...old,
          {
            ...res,
            askedByParticipantId: meeting.myParticipantId,
            questionText: body.channel === 'CHAT' ? body.questionText : null,
            questionStartedAt: now,
          },
        ]);
      });
      if (!isInteractionFinished(res.status)) {
        patchMeeting(() => ({
          activeInteraction: { interactionId: res.interactionId, status: res.status },
        }));
      }
    },
    onError: (e) => {
      if (isApiError(e) && e.status === 409) {
        void qc.invalidateQueries({ queryKey: meetingKeys.detail(meeting.meetingId), exact: true });
      }
    },
  });
}

/** A13 */
export function useCancelMutation(meetingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (interactionId: string) => cancelInteraction(meetingId, interactionId),
    onSuccess: (res) => {
      qc.setQueryData<Interaction[]>(liveKeys.interactions(meetingId), (old) =>
        old?.map((x) => (x.interactionId === res.interactionId ? { ...x, status: res.status } : x)),
      );
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: liveKeys.interactions(meetingId) });
    },
  });
}

/** A04 */
export function useJoinAgentMutation(meetingId: string) {
  const patchMeeting = usePatchMeeting(meetingId);
  return useMutation({
    mutationFn: () => joinAgent(meetingId),
    onSuccess: (res) => patchMeeting(() => ({ agentStatus: res.agentStatus })),
  });
}
