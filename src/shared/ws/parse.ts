import { REALTIME_EVENT_TYPES } from './events';
import type { RealtimeEvent, RealtimeEventType } from './events';

export type ParseResult =
  | { ok: true; event: RealtimeEvent }
  | { ok: false; reason: 'INVALID_JSON' | 'INVALID_ENVELOPE' | 'UNKNOWN_TYPE'; type?: string };

const KNOWN_TYPES: ReadonlySet<string> = new Set(REALTIME_EVENT_TYPES);

export function isRealtimeEventType(v: unknown): v is RealtimeEventType {
  return typeof v === 'string' && KNOWN_TYPES.has(v);
}

/**
 * WebSocket 메시지(문자열 또는 파싱된 값)를 이벤트로 바꾼다.
 * envelope 형식만 검증하고 payload 내부는 서버 계약을 믿는다.
 * 모르는 type 은 실패로 돌려준다. 서버가 이벤트를 먼저 추가해도 화면이 깨지지 않게 무시하면 된다.
 */
export function parseRealtimeEvent(raw: unknown): ParseResult {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, reason: 'INVALID_JSON' };
    }
  }

  if (typeof data !== 'object' || data === null) return { ok: false, reason: 'INVALID_ENVELOPE' };
  const o = data as Record<string, unknown>;
  if (
    typeof o.type !== 'string' ||
    typeof o.meetingId !== 'string' ||
    typeof o.eventSequence !== 'string' ||
    typeof o.occurredAt !== 'string' ||
    typeof o.payload !== 'object' ||
    o.payload === null
  ) {
    return { ok: false, reason: 'INVALID_ENVELOPE' };
  }
  if (!isRealtimeEventType(o.type)) return { ok: false, reason: 'UNKNOWN_TYPE', type: o.type };

  return { ok: true, event: o as unknown as RealtimeEvent };
}

const DIGITS = /^\d+$/;

/**
 * eventSequence 비교. 숫자 문자열이면 크기로(bigint 범위 안전), 아니면 사전순으로 비교한다.
 * last 가 없으면 항상 새 이벤트다.
 */
export function isNewerEventSequence(next: string, last: string | null | undefined): boolean {
  if (last == null) return true;
  if (DIGITS.test(next) && DIGITS.test(last)) return BigInt(next) > BigInt(last);
  return next > last;
}
