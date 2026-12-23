import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import {
  controlCollection,
  endMeeting,
  getMeeting,
  joinAgent,
  joinMeeting,
  listParticipants,
  listTranscripts,
  registerMeeting,
  submitConsent,
} from '@/shared/api/endpoints';
import { tokenStore } from '@/shared/auth/tokenStore';
import type { MeetingDetail, Participant, TranscriptSegment } from '@/shared/model';
import { fixtureMeetingDetail } from '@/shared/api/fixtures/data';
import { parseRealtimeEvent } from '@/shared/ws';
import { meetingSse } from '@/shared/ws/sse';
import { liveKeys } from '../live/liveQueries';
import {
  applyFinal,
  emptyTranscript,
  mergeSegments,
  type TranscriptState,
} from '../live/liveState';
import { TranscriptTab } from './TranscriptTab';

function renderTranscript(
  meeting: MeetingDetail,
  participants: Participant[],
  state: TranscriptState,
) {
  const client = new QueryClient();
  client.setQueryData(liveKeys.transcripts(meeting.meetingId), state);
  client.setQueryData(liveKeys.participants(meeting.meetingId), participants);
  try {
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={{ meeting }} />}>
              <Route index element={<TranscriptTab />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  } finally {
    client.clear();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  tokenStore.clear();
});

it('Spring SSE가 한글 바이트 중간에서 나뉘어도 확정 전사와 화자를 한 번만 표시한다', async () => {
  const meeting = fixtureMeetingDetail('host');
  const segment = {
    segmentId: '22',
    meetingId: meeting.meetingId,
    seq: 2,
    speakerParticipantId: '7',
    speakerStatus: 'ESTIMATED',
    transcriptType: 'SPEECH',
    transcriptStatus: 'FINAL',
    text: '회의 발언입니다',
    startedAt: '2026-12-23T00:00:00Z',
    endedAt: '2026-12-23T00:00:03Z',
  } as const;
  const event = {
    type: 'TRANSCRIPT_FINAL',
    meetingId: meeting.meetingId,
    eventSequence: '12',
    occurredAt: segment.endedAt,
    payload: { utteranceId: 'u1', segment },
  };
  const bytes = new TextEncoder().encode(
    'event:READY\r\ndata:{}\r\n\r\nevent:TRANSCRIPT_FINAL\r\ndata:' +
      JSON.stringify(event) +
      '\r\n\r\n',
  );
  const fetchMock = vi.fn(
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
          },
        }),
        { headers: { 'Content-Type': 'text/event-stream;charset=UTF-8' } },
      ),
  );
  vi.stubGlobal('fetch', fetchMock);
  tokenStore.save({ accessToken: 'test-token', expiresIn: 60 });
  let state = mergeSegments(emptyTranscript, [segment]);
  await new Promise<void>((resolve, reject) => {
    meetingSse(meeting.meetingId, {
      onOpen: () => {},
      onMessage: (data) => {
        const parsed = parseRealtimeEvent(data);
        if (parsed.ok && parsed.event.type === 'TRANSCRIPT_FINAL') {
          state = applyFinal(state, parsed.event.payload);
          expect(state.segments[0]).not.toBe(segment);
        }
      },
      onClose: (error) => (error ? reject(error) : resolve()),
    });
  });
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining('/events'),
    expect.objectContaining({
      headers: new Headers({ Accept: 'text/event-stream', Authorization: 'Bearer test-token' }),
    }),
  );
  expect(state.segments[0]).not.toBe(segment);
  const html = renderTranscript(
    meeting,
    [{ participantId: '7', userId: '1', name: '김민수', role: 'ATTENDEE', isPresent: null }],
    state,
  );
  expect(html).toContain('김민수');
  expect(html).not.toContain('추정');
  expect(html.split(segment.text)).toHaveLength(2);

  const guestSegment: TranscriptSegment = {
    ...segment,
    speakerParticipantId: null,
    speakerStatus: 'UNKNOWN',
    speakerDisplayName: 'Webex 게스트',
  };
  const guestHtml = renderTranscript(meeting, [], mergeSegments(emptyTranscript, [guestSegment]));
  expect(guestHtml).toContain('Webex 게스트');
});

it('회의 등록부터 수집 시작·중지·재개와 종료까지 Spring 경로와 요청 본문을 사용한다', async () => {
  const requests: { path: string; body?: string | null }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(init.method).toBe('POST');
    requests.push({ path: new URL(url, 'http://localhost').pathname, body: init.body as string });
    return Response.json({});
  });
  const registration = {
    webexMeetingId: 'instance-1',
    title: '회의',
    webexJoinUrl: 'https://example.webex.com/meet/test',
  };
  await registerMeeting('1', registration);
  await joinMeeting('m');
  await submitConsent('m', 'ACCEPTED');
  await joinAgent('m');
  for (const action of ['START', 'PAUSE', 'RESUME'] as const) await controlCollection('m', action);
  await endMeeting('m');
  const base = '/api/v1/meetings/m';
  expect(requests).toEqual([
    { path: '/api/v1/projects/1/meetings', body: JSON.stringify(registration) },
    { path: base + '/participants/me' },
    { path: base + '/consent', body: JSON.stringify({ decision: 'ACCEPTED' }) },
    { path: base + '/agent/join' },
    ...['START', 'PAUSE', 'RESUME'].map((action) => ({
      path: base + '/collection',
      body: JSON.stringify({ action }),
    })),
    { path: base + '/end' },
  ]);
});

it.skipIf(!process.env.MOA_TEST_MEETING_ID || !process.env.MOA_TEST_ACCESS_TOKEN)(
  '실제 Spring 회의·참가자·저장 전사 응답으로 화면을 렌더링하고 이벤트 구독을 확인한다',
  async () => {
    const meetingId = process.env.MOA_TEST_MEETING_ID!;
    tokenStore.save({ accessToken: process.env.MOA_TEST_ACCESS_TOKEN!, expiresIn: 60 });
    const [meeting, participants, page] = await Promise.all([
      getMeeting(meetingId),
      listParticipants(meetingId),
      listTranscripts(meetingId),
    ]);
    expect(meeting.meetingId).toBe(meetingId);
    expect(participants.items.length).toBeGreaterThan(0);
    const speech = page.items.find((row) => row.text);
    expect(Boolean(speech)).toBe(true);
    const html = renderTranscript(
      meeting,
      participants.items,
      mergeSegments(emptyTranscript, page.items),
    );
    const escaped = renderToStaticMarkup(<span>{speech!.text}</span>).slice(6, -7);
    expect(html.includes(escaped)).toBe(true);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        stop();
        reject(new Error('SSE READY 시간 초과'));
      }, 5000);
      const stop = meetingSse(meetingId, {
        onOpen: () => {},
        onMessage: (data) => {
          if (JSON.parse(String(data)).meetingId === meetingId) {
            clearTimeout(timer);
            stop();
            resolve();
          }
        },
        onClose: (error) => {
          clearTimeout(timer);
          reject(error ?? new Error('SSE 연결 종료'));
        },
      });
    });
  },
  15000,
);
