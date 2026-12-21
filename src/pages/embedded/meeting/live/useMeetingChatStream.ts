import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { buildUrl } from '@/shared/api/client';
import { compileLivePaths, isLivePath } from '@/shared/api/livePaths';
import { tokenStore } from '@/shared/auth/tokenStore';
import { env } from '@/shared/config/env';
import type { Interaction, MeetingDetail } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { openSseStream } from '@/shared/sse';
import { meetingKeys } from '../meetingQueries';
import { applyChunk, applyFinished, parseChatEvent, upsertInteraction } from './chatEvents';
import { liveKeys } from './liveQueries';

const eventsPath = (meetingId: string) => `/v1/meetings/${encodeURIComponent(meetingId)}/events`;

/** 가짜 데이터만 쓰는 dev 모드에서는 열지 않는다. 혼합 모드는 이벤트 경로가 실제 백엔드일 때만 연다 */
function usesBackendStream(meetingId: string) {
  if (!env.useFixtures) return true;
  return isLivePath(eventsPath(meetingId), compileLivePaths(env.apiLivePaths));
}

/**
 * 백엔드 회의 이벤트 스트림(SSE)으로 채팅 문답을 실시간 반영한다.
 * 질문 접수·답변 조각·끝 상태를 문답 목록 캐시에 넣고, 끝나면 상세(출처)를 다시 읽는다.
 * 서버는 지난 이벤트를 다시 보내지 않으므로 연결될 때마다(READY) 목록을 다시 읽는다.
 * 실시간 전사 등 명세 W01 이벤트는 useMeetingLive 가 맡는다.
 */
export function useMeetingChatStream(meeting: MeetingDetail) {
  const qc = useQueryClient();
  const { meetingId } = meeting;
  const enabled = usesBackendStream(meetingId);

  useEffect(() => {
    if (!enabled) return;
    const listKey = liveKeys.interactions(meetingId);
    const refetchList = () => void qc.invalidateQueries({ queryKey: listKey, exact: true });
    const setActive = (
      active:
        | MeetingDetail['activeInteraction']
        | ((d: MeetingDetail) => MeetingDetail['activeInteraction']),
    ) =>
      qc.setQueryData<MeetingDetail>(meetingKeys.detail(meetingId), (d) =>
        d ? { ...d, activeInteraction: typeof active === 'function' ? active(d) : active } : d,
      );
    const clearActive = (interactionId: string) =>
      setActive((d) =>
        d.activeInteraction?.interactionId === interactionId ? null : d.activeInteraction,
      );
    const update = (fn: (list: Interaction[]) => Interaction[]) =>
      qc.setQueryData<Interaction[]>(listKey, (old) => (old ? fn(old) : old));

    return openSseStream({
      url: buildUrl(env.apiBaseUrl, eventsPath(meetingId)),
      // api 클라이언트와 같은 인증 헤더
      getHeaders: () => {
        const headers: Record<string, string> = {};
        const token = tokenStore.getAccessToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        if (env.devUser) headers['X-Dev-User'] = env.devUser;
        return headers;
      },
      onState: () => {},
      onReconnected: refetchList,
      onMessage: (message) => {
        const e = parseChatEvent(message, meetingId);
        if (!e) return;
        switch (e.type) {
          case 'READY':
            refetchList();
            break;
          case 'INTERACTION_CREATED':
            update((list) => upsertInteraction(list, e.interaction));
            if (!isInteractionFinished(e.interaction.status)) {
              setActive({
                interactionId: e.interaction.interactionId,
                status: e.interaction.status,
              });
            }
            break;
          case 'AI_CHUNK': {
            let resync = false;
            update((list) => {
              const r = applyChunk(list, e);
              resync = r.resync;
              return r.list;
            });
            if (resync) refetchList();
            break;
          }
          case 'AI_DONE':
          case 'INTERACTION_FAILED':
            update((list) => applyFinished(list, e.interactionId, e.status));
            clearActive(e.interactionId);
            refetchList();
            void qc.invalidateQueries({
              queryKey: liveKeys.interaction(meetingId, e.interactionId),
            });
            break;
          case 'INTERACTION_CANCELED':
            update((list) => upsertInteraction(list, e.interaction));
            clearActive(e.interaction.interactionId);
            refetchList();
            break;
        }
      },
    });
  }, [qc, meetingId, enabled]);
}
