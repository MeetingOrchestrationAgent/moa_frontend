import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fixtureTransport } from '@/shared/api/fixtures/liveStore';
import type { MeetingDetail } from '@/shared/model';
import { connectMeeting, type ConnectionState } from '@/shared/ws';
import { usesBackendStream } from './backendStream';
import { createMeetingEventHandlers } from './meetingEventHandlers';

export function useMeetingLive(meeting: MeetingDetail): ConnectionState | null {
  const qc = useQueryClient();
  const { meetingId } = meeting;
  const enabled = meeting.meetingStatus !== 'COMPLETED' && !usesBackendStream(meetingId);
  const [state, setState] = useState<ConnectionState | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const { onEvent, onReconnected } = createMeetingEventHandlers(qc, meetingId);
    return connectMeeting({ meetingId, transport: fixtureTransport, onEvent, onState: setState,
      onReconnected: () => void onReconnected() });
  }, [qc, meetingId, enabled]);
  return enabled ? state : null;
}
