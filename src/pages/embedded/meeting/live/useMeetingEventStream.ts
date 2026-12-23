import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { buildUrl } from '@/shared/api/client';
import { toMeetingStatus } from '@/shared/api/endpoints/meetingAdapters';
import { tokenStore } from '@/shared/auth/tokenStore';
import { env } from '@/shared/config/env';
import type { Interaction, MeetingDetail } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { openSseStream, type SseMessage } from '@/shared/sse';
import { parseRealtimeEvent, type ConnectionState, type RealtimeEvent } from '@/shared/ws';
import { meetingKeys } from '../meetingQueries';
import { eventsPath, usesBackendStream } from './backendStream';
import { applyChunk, applyFinished, parseChatEvent, upsertInteraction } from './chatEvents';
import { liveKeys } from './liveQueries';
import { createMeetingEventHandlers } from './meetingEventHandlers';

/** SSE 메시지가 W01 회의 이벤트면 꺼낸다. 회의 상태 값은 명세 값으로 바꾼다 */
export function parseMeetingEvent(message: SseMessage): RealtimeEvent | null {
  const r = parseRealtimeEvent(message.data);
  if (!r.ok) return null;
  const e = r.event;
  if (e.type !== 'MEETING_STATUS_CHANGED') return e;
  return {
    ...e,
    payload: { ...e.payload, meetingStatus: toMeetingStatus(e.payload.meetingStatus) },
  };
}

/**
 * moa_backend 의 회의 이벤트 스트림(SSE) 하나로 실시간 변경을 반영한다 (이슈 #38, #42).
 * - 채팅: 질문 접수·답변 조각·끝 상태를 문답 목록 캐시에 넣고, 끝나면 상세(출처)를 다시 읽는다.
 * - W01 회의 이벤트(상태·전사·참여자 등): useMeetingLive 와 같은 처리로 캐시에 반영한다.
 * 서버는 지난 이벤트를 다시 보내지 않으므로 연결될 때마다(READY) 목록을, 다시 연결되면 회의·전사도 다시 읽는다.
 * 연결 상태를 돌려줘 회의 화면의 연결 띠에 쓴다. 쓰지 않는 모드면 null.
 */
export function useMeetingEventStream(meeting: MeetingDetail): ConnectionState | null {
  const qc = useQueryClient();
  const { meetingId } = meeting;
  const enabled = usesBackendStream(meetingId);
  const [state, setState] = useState<ConnectionState | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const meetingEvents = createMeetingEventHandlers(qc, meetingId);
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
      onState: setState,
      onReconnected: () => {
        refetchList();
        void meetingEvents.onReconnected();
      },
      onMessage: (message) => {
        const e = parseChatEvent(message, meetingId);
        if (!e) {
          const w01 = parseMeetingEvent(message);
          if (w01) meetingEvents.onEvent(w01);
          return;
        }
        switch (e.type) {
          case 'READY':
            refetchList();
            void meetingEvents.onReconnected();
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

  return enabled ? state : null;
}
