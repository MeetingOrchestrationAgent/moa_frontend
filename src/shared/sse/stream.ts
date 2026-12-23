import type { ConnectionState } from '@/shared/ws';
import { defaultBackoff } from '@/shared/ws';
import { createSseParser, type SseMessage } from './parse';

export interface SseStreamOptions {
  url: string;
  /** 연결할 때마다 다시 읽는다 (토큰 갱신 대비) */
  getHeaders: () => Record<string, string>;
  onMessage: (message: SseMessage) => void;
  onState: (state: ConnectionState) => void;
  /** 끊겼다가 다시 열렸을 때. 서버가 지난 이벤트를 다시 보내지 않으므로 목록을 다시 읽는다 */
  onReconnected: () => void;
  /** 이 HTTP 상태면 다시 시도하지 않는다 */
  isFatalStatus?: (status: number) => boolean;
  backoff?: (attempt: number) => number;
  /**
   * 이 시간 동안 받은 바이트가 없으면 끊긴 연결로 보고 다시 연결한다 (이슈 #50).
   * 프록시(Vite, ngrok)를 거치면 서버가 구독을 끝내도 스트림이 닫히지 않는다. 서버는 15초마다 heartbeat 를 보낸다.
   */
  idleTimeoutMs?: number;
  fetch?: typeof fetch;
}

const DEFAULT_IDLE_TIMEOUT_MS = 45_000;

const defaultFatal = (status: number) => [401, 403, 404].includes(status);

/**
 * 헤더 인증이 필요한 SSE 를 fetch 스트림으로 연다 (EventSource 는 Authorization 헤더를 못 보낸다).
 * 서버가 스트림을 닫거나(타임아웃) 네트워크가 끊기면 다시 연결한다. 닫는 함수를 돌려준다.
 */
export function openSseStream(options: SseStreamOptions): () => void {
  const {
    url,
    getHeaders,
    onMessage,
    onState,
    onReconnected,
    isFatalStatus = defaultFatal,
    backoff = defaultBackoff,
    idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
  } = options;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  let stopped = false;
  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  let everOpened = false;

  const retry = () => {
    if (stopped) return;
    attempt += 1;
    onState(everOpened ? 'reconnecting' : 'connecting');
    timer = setTimeout(() => void open(), backoff(attempt));
  };

  async function open() {
    timer = null;
    controller = new AbortController();
    let res: Response;
    try {
      res = await doFetch(url, {
        headers: { Accept: 'text/event-stream', ...getHeaders() },
        signal: controller.signal,
        cache: 'no-store',
      });
    } catch {
      return retry();
    }
    if (stopped) return;
    if (!res.ok || !res.body) {
      if (isFatalStatus(res.status)) {
        onState('failed');
        return;
      }
      return retry();
    }

    const wasOpened = everOpened;
    everOpened = true;
    attempt = 0;
    onState('open');
    if (wasOpened) onReconnected();

    const parse = createSseParser(onMessage);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    const current = controller;
    let idle: ReturnType<typeof setTimeout> | null = null;
    const watch = () => {
      if (idle) clearTimeout(idle);
      idle = setTimeout(() => {
        current.abort();
        // fetch 구현에 따라 abort 만으로 읽기가 끝나지 않을 수 있어 직접 끝낸다
        void reader.cancel().catch(() => {});
      }, idleTimeoutMs);
    };
    watch();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        watch();
        parse(value);
      }
    } catch {
      // 중단(close), 무응답 감시, 네트워크 끊김
    } finally {
      if (idle) clearTimeout(idle);
    }
    retry();
  }

  onState('connecting');
  void open();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    controller?.abort();
    onState('closed');
  };
}
