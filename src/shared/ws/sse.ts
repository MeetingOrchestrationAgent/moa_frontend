import { ApiError } from '@/shared/api/ApiError';
import { buildUrl } from '@/shared/api/client';
import { tokenStore } from '@/shared/auth/tokenStore';
import { env } from '@/shared/config/env';
import type { RealtimeTransport } from './connection';

/** Spring SseEmitter의 UTF-8 이벤트 스트림. 청크 경계는 줄·글자 경계와 일치하지 않는다. */
export const meetingSse: RealtimeTransport = (meetingId, handlers) => {
  const controller = new AbortController();
  async function subscribe() {
    const token = tokenStore.getAccessToken();
    const headers = new Headers({ Accept: 'text/event-stream' });
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(
      buildUrl(env.apiBaseUrl, `/v1/meetings/${encodeURIComponent(meetingId)}/events`),
      {
        headers,
        signal: controller.signal,
        cache: 'no-store',
      },
    );
    if (!response.ok) {
      throw new ApiError(response.status, {
        code: `HTTP_${response.status}`,
        message: '회의 이벤트 연결 실패',
      });
    }
    if (!response.body || !response.headers.get('Content-Type')?.includes('text/event-stream')) {
      throw new Error('회의 이벤트 스트림 응답이 필요합니다.');
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    let data: string[] = [];
    try {
      while (!controller.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!opened) {
          opened = true;
          handlers.onOpen();
        }
        buffer += value;
        let newline: number;
        while ((newline = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newline).replace(/\r$/, '');
          buffer = buffer.slice(newline + 1);
          if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
          if (!line && data.length) {
            handlers.onMessage(data.join('\n'));
            data = [];
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
  let opened = false;
  void subscribe().then(
    () => {
      if (!controller.signal.aborted) handlers.onClose();
    },
    (error) => {
      if (!controller.signal.aborted) handlers.onClose(error);
    },
  );
  return () => controller.abort();
};
