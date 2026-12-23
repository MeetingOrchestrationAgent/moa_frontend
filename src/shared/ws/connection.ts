import { parseRealtimeEvent } from './parse';
import type { RealtimeEvent } from './events';

/**
 * W01 연결 관리. 연결이 끊기면 재시도한다.
 * 소켓 자체는 transport 로 받아서 테스트와 dev 가짜 이벤트 흐름에서 바꿔 끼운다.
 */

export type ConnectionState =
  /** 처음 연결 중 */
  | 'connecting'
  | 'open'
  /** 끊겨서 다시 연결 중 */
  | 'reconnecting'
  /** 권한 문제로 연결이 거절되어 더 시도하지 않음 */
  | 'failed'
  | 'closed';

export interface TransportHandlers {
  onOpen: () => void;
  onMessage: (data: unknown) => void;
  /** 서버나 네트워크가 연결을 닫았다 */
  onClose: (error?: unknown) => void;
}

/** 소켓 하나를 연다. 돌려준 함수를 부르면 닫는다 (이때는 onClose 를 부르지 않는다) */
export type RealtimeTransport = (
  meetingId: string,
  handlers: TransportHandlers,
) => () => void;

export interface MeetingConnectionOptions {
  meetingId: string;
  transport: RealtimeTransport;
  onEvent: (event: RealtimeEvent) => void;
  onState: (state: ConnectionState) => void;
  /** 끊겼다가 다시 열렸을 때. 놓친 변경을 A02·A16 등으로 복구한다 */
  onReconnected?: () => void;
  /** 이 오류면 다시 시도하지 않는다 (예: 401·403) */
  isFatal?: (error: unknown) => boolean;
  /** n 번째 재시도 전 대기(ms) */
  backoff?: (attempt: number) => number;
}

export const defaultBackoff = (attempt: number) => Math.min(1000 * 2 ** (attempt - 1), 30_000);

export function connectMeeting(options: MeetingConnectionOptions): () => void {
  const {
    meetingId,
    transport,
    onEvent,
    onState,
    onReconnected,
    isFatal = () => false,
    backoff = defaultBackoff,
  } = options;

  let stopped = false;
  let closeSocket: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  let everOpened = false;

  const scheduleRetry = () => {
    if (stopped) return;
    attempt += 1;
    onState(everOpened ? 'reconnecting' : 'connecting');
    timer = setTimeout(() => void open(), backoff(attempt));
  };

  function open() {
    timer = null;
    closeSocket = transport(meetingId, {
      onOpen: () => {
        if (stopped) return;
        const reconnected = everOpened;
        everOpened = true;
        attempt = 0;
        onState('open');
        if (reconnected) onReconnected?.();
      },
      onMessage: (data) => {
        if (stopped) return;
        const parsed = parseRealtimeEvent(data);
        // 모르는 type·형식 오류는 버린다. 서버가 이벤트를 먼저 추가해도 화면은 그대로 둔다
        if (parsed.ok && parsed.event.meetingId === meetingId) onEvent(parsed.event);
      },
      onClose: (error) => {
        if (stopped) return;
        closeSocket = null;
        if (isFatal(error)) {
          onState('failed');
          return;
        }
        scheduleRetry();
      },
    });
  }

  onState('connecting');
  void open();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    closeSocket?.();
    closeSocket = null;
    onState('closed');
  };
}
