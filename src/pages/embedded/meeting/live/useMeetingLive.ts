import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { isApiError } from '@/shared/api';
import { issueEventsTicket } from '@/shared/api/endpoints';
import { fixtureTransport } from '@/shared/api/fixtures/liveStore';
import { env } from '@/shared/config/env';
import type { MeetingDetail } from '@/shared/model';
import { connectMeeting, createWebSocketTransport, type ConnectionState } from '@/shared/ws';
import { usesBackendStream } from './backendStream';
import { createMeetingEventHandlers } from './meetingEventHandlers';

function transport() {
  // import.meta.env.DEV 를 직접 써야 프로덕션 빌드에서 가짜 이벤트 흐름이 빠진다
  return import.meta.env.DEV && env.useFixtures
    ? fixtureTransport
    : createWebSocketTransport(env.wsBaseUrl);
}

/** 다시 시도해도 소용없는 티켓 오류 (로그인 만료·권한 없음·회의 없음·서버에 아직 없는 기능) */
const isFatal = (e: unknown) => isApiError(e) && [401, 403, 404, 501].includes(e.status);

/**
 * W01 연결(티켓 + WebSocket). 종료되지 않은 회의(REGISTERED·ACTIVE·ENDING)에서 연다.
 * moa_backend 를 쓸 때는 열지 않는다. 그때 W01 이벤트는 SSE 하나로 오고 useMeetingEventStream 이 맡는다 (이슈 #42).
 */
export function useMeetingLive(meeting: MeetingDetail): ConnectionState | null {
  const qc = useQueryClient();
  const { meetingId } = meeting;
  // 종료 처리 중(ENDING)까지 연다. 종료된 회의(ENDED)는 화면이 다시 읽어서 확인한다 (요약·종료 후 채팅)
  const enabled = meeting.meetingStatus !== 'ENDED' && !usesBackendStream(meetingId);
  const [state, setState] = useState<ConnectionState | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const { onEvent, onReconnected } = createMeetingEventHandlers(qc, meetingId);
    return connectMeeting({
      meetingId,
      getTicket: issueEventsTicket,
      transport: transport(),
      onEvent,
      onState: setState,
      onReconnected: () => void onReconnected(),
      isFatal,
    });
  }, [qc, meetingId, enabled]);

  return enabled ? state : null;
}
