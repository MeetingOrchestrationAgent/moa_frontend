import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import { fixtureMeetingDetail } from '@/shared/api/fixtures/data';
import type { SummaryResponse } from '@/shared/model';
import { createMeetingEventHandlers } from '../live/meetingEventHandlers';
import { SummaryTab } from './SummaryTab';
import { summaryQueryOptions } from './summaryQueries';

it('종료된 회의의 A17 상태를 표시하고 다시 연결되면 완료 요약과 참고 근거를 읽는다', async () => {
  const meeting = fixtureMeetingDetail('ended');
  const client = new QueryClient();
  const options = summaryQueryOptions(meeting.meetingId);
  const pending: SummaryResponse = { status: 'PENDING', summary: null, errorCode: null };
  const ready: SummaryResponse = {
    status: 'READY',
    errorCode: null,
    summary: {
      summaryId: '42',
      meetingId: meeting.meetingId,
      summary: '## 핵심 요약\n배포 일정을 확정했습니다.\n\n## 참고 근거\n- 전사 #12',
      createdAt: '2026-12-23T10:00:00Z',
    },
  };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json(pending))
    .mockResolvedValueOnce(Response.json(ready));
  vi.stubGlobal('fetch', fetchMock);

  const render = () => renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={{ meeting }} />}>
            <Route index element={<SummaryTab />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  try {
    await client.fetchQuery({ ...options, staleTime: Infinity });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/api/v1/meetings/${meeting.meetingId}/summary`),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(render()).toContain('요약을 만드는 중입니다');

    await createMeetingEventHandlers(client, meeting.meetingId).onReconnected();
    expect(client.getQueryState(options.queryKey)?.isInvalidated).toBe(true);
    await client.fetchQuery({ ...options, staleTime: Infinity });
    const html = render();
    expect(html).toContain('배포 일정을 확정했습니다.');
    expect(html).toContain('참고 근거');
    expect(html).toContain('전사 #12');
  } finally {
    client.clear();
    vi.unstubAllGlobals();
  }
});
