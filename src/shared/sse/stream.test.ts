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

  it('한동안 아무것도 받지 못하면 끊긴 연결로 보고 다시 연결한다', async () => {
    // 프록시 너머에서 서버가 구독을 끝내도 닫히지 않는 스트림
    const silent = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('event:READY\ndata:{}\n\n'));
      },
    });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(silent))
      .mockReturnValue(new Promise(() => {}));
    const onReconnected = vi.fn();
    const states: ConnectionState[] = [];

    const close = openSseStream({
      url: '/x',
      getHeaders: () => ({}),
      onMessage: () => {},
      onState: (s) => states.push(s),
      onReconnected,
      backoff: () => 0,
      idleTimeoutMs: 20,
      fetch,
    });
    await new Promise((r) => setTimeout(r, 80));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]![1]!.signal!.aborted).toBe(true);
    expect(states).toContain('reconnecting');
    close();
  });

  it('heartbeat 가 오는 동안에는 연결을 유지한다', async () => {
    let push: (text: string) => void = () => {};
    const alive = new ReadableStream<Uint8Array>({
      start(c) {
        push = (text) => c.enqueue(new TextEncoder().encode(text));
      },
    });
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response(alive));
    const close = openSseStream({
      url: '/x',
      getHeaders: () => ({}),
      onMessage: () => {},
      onState: () => {},
      onReconnected: () => {},
      backoff: () => 0,
      idleTimeoutMs: 40,
      fetch,
    });
    for (let i = 0; i < 4; i += 1) {
      await new Promise((r) => setTimeout(r, 20));
      push(':ping\n\n');
    }

    expect(fetch).toHaveBeenCalledTimes(1);
    close();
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
