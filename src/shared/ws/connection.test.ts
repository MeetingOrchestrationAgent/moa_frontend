import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectMeeting, type ConnectionState, type TransportHandlers } from './connection';

const event = (seq: string, meetingId = 'm1') => ({
  type: 'AGENT_STATUS_CHANGED',
  meetingId,
  eventSequence: seq,
  occurredAt: '2026-12-15T00:00:00Z',
  payload: { agentStatus: 'CONNECTED' },
});

function setup(getTicket = vi.fn(async () => ({ ticket: 't' }))) {
  const sockets: { handlers: TransportHandlers; close: ReturnType<typeof vi.fn> }[] = [];
  const states: ConnectionState[] = [];
  const events: unknown[] = [];
  const onReconnected = vi.fn();
  const stop = connectMeeting({
    meetingId: 'm1',
    getTicket,
    transport: (_m, _t, handlers) => {
      const close = vi.fn();
      sockets.push({ handlers, close });
      return close;
    },
    onEvent: (e) => events.push(e),
    onState: (s) => states.push(s),
    onReconnected,
    isFatal: (e) => e === 'forbidden',
    backoff: () => 1000,
  });
  return { sockets, states, events, onReconnected, stop, getTicket };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('connectMeeting', () => {
  it('티켓을 받아 열고, 같은 회의 이벤트만 넘긴다', async () => {
    const c = setup();
    await vi.advanceTimersByTimeAsync(0);
    c.sockets[0]!.handlers.onOpen();
    c.sockets[0]!.handlers.onMessage(JSON.stringify(event('1')));
    c.sockets[0]!.handlers.onMessage(JSON.stringify(event('2', 'other')));
    c.sockets[0]!.handlers.onMessage('not json');
    expect(c.states).toEqual(['connecting', 'open']);
    expect(c.events).toHaveLength(1);
  });

  it('끊기면 새 티켓으로 다시 열고 복구를 알린다', async () => {
    const c = setup();
    await vi.advanceTimersByTimeAsync(0);
    c.sockets[0]!.handlers.onOpen();
    c.sockets[0]!.handlers.onClose();
    expect(c.states.at(-1)).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.getTicket).toHaveBeenCalledTimes(2);
    c.sockets[1]!.handlers.onOpen();
    expect(c.states.at(-1)).toBe('open');
    expect(c.onReconnected).toHaveBeenCalledTimes(1);
  });

  it('권한 오류면 더 시도하지 않는다', async () => {
    const c = setup(vi.fn(async () => Promise.reject('forbidden')));
    await vi.advanceTimersByTimeAsync(5000);
    expect(c.states).toEqual(['connecting', 'failed']);
    expect(c.getTicket).toHaveBeenCalledTimes(1);
  });

  it('티켓 발급이 일시적으로 실패하면 다시 시도한다', async () => {
    const getTicket = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue({ ticket: 't' });
    const c = setup(getTicket);
    await vi.advanceTimersByTimeAsync(1000);
    expect(getTicket).toHaveBeenCalledTimes(2);
    expect(c.sockets).toHaveLength(1);
  });

  it('닫으면 소켓을 닫고 다시 열지 않는다', async () => {
    const c = setup();
    await vi.advanceTimersByTimeAsync(0);
    c.sockets[0]!.handlers.onOpen();
    c.stop();
    expect(c.sockets[0]!.close).toHaveBeenCalled();
    expect(c.states.at(-1)).toBe('closed');
    await vi.advanceTimersByTimeAsync(5000);
    expect(c.sockets).toHaveLength(1);
  });
});
