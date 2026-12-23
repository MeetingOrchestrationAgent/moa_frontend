import { describe, expect, it, vi } from 'vitest';
import type { ConnectionState } from '@/shared/ws';
import type { SseMessage } from './parse';
import { openSseStream } from './stream';

function streamResponse(chunks: string[], status = 200) {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      const enc = new TextEncoder();
      chunks.forEach((x) => c.enqueue(enc.encode(x)));
      c.close();
    },
  });
  return new Response(body, { status });
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('openSseStream', () => {
  it('헤더를 붙여 열고 메시지를 넘기며, 서버가 닫으면 다시 연결한다', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(streamResponse(['event:READY\ndata:{}\n\n']))
      .mockResolvedValueOnce(streamResponse(['event:AI_DONE\ndata:{"interactionId":1}\n\n']))
      .mockReturnValue(new Promise(() => {}));
    const messages: SseMessage[] = [];
    const states: ConnectionState[] = [];
    const onReconnected = vi.fn();

    const close = openSseStream({
      url: '/api/v1/meetings/m1/events',
      getHeaders: () => ({ Authorization: 'Bearer t' }),
      onMessage: (m) => messages.push(m),
      onState: (s) => states.push(s),
      onReconnected,
      backoff: () => 0,
      fetch,
    });
    for (let i = 0; i < 10; i += 1) await tick();

    expect(fetch.mock.calls[0]![1]!.headers).toMatchObject({ Authorization: 'Bearer t' });
    expect(messages.map((m) => m.event)).toEqual(['READY', 'AI_DONE']);
    expect(onReconnected).toHaveBeenCalledTimes(1);
    expect(states).toContain('reconnecting');
    close();
    expect(states.at(-1)).toBe('closed');
  });

  it('인증·권한 오류면 다시 시도하지 않는다', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(streamResponse([], 403));
    const states: ConnectionState[] = [];
    openSseStream({
      url: '/x',
      getHeaders: () => ({}),
      onMessage: () => {},
      onState: (s) => states.push(s),
      onReconnected: () => {},
      backoff: () => 0,
      fetch,
    });
    for (let i = 0; i < 5; i += 1) await tick();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toBe('failed');
  });
});
