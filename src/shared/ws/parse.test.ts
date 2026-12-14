import { describe, expect, expectTypeOf, it } from 'vitest';
import type { RealtimeEvent, TranscriptFinalPayload } from './events';
import { isNewerEventSequence, parseRealtimeEvent } from './parse';

const base = { meetingId: '101', eventSequence: '1', occurredAt: '2026-12-14T05:00:00Z' };

describe('parseRealtimeEvent', () => {
  it('문자열 메시지를 이벤트로 바꾼다', () => {
    const r = parseRealtimeEvent(
      JSON.stringify({
        ...base,
        type: 'PARTICIPANT_CHANGED',
        payload: { participantId: '1', isPresent: false },
      }),
    );
    expect(r).toMatchObject({ ok: true, event: { type: 'PARTICIPANT_CHANGED' } });
  });

  it('JSON 이 아니면 INVALID_JSON', () => {
    expect(parseRealtimeEvent('{oops')).toEqual({ ok: false, reason: 'INVALID_JSON' });
  });

  it('공통 필드가 빠지면 INVALID_ENVELOPE', () => {
    expect(parseRealtimeEvent({ type: 'PARTICIPANT_CHANGED', payload: {} })).toMatchObject({
      ok: false,
      reason: 'INVALID_ENVELOPE',
    });
    // eventSequence 는 문자열이어야 한다
    expect(
      parseRealtimeEvent({ ...base, eventSequence: 1, type: 'PARTICIPANT_CHANGED', payload: {} }),
    ).toMatchObject({ ok: false, reason: 'INVALID_ENVELOPE' });
  });

  it('모르는 type 은 UNKNOWN_TYPE 으로 알려 무시할 수 있게 한다', () => {
    expect(parseRealtimeEvent({ ...base, type: 'INTERACTION_ANSWER_DELTA', payload: {} })).toEqual({
      ok: false,
      reason: 'UNKNOWN_TYPE',
      type: 'INTERACTION_ANSWER_DELTA',
    });
  });

  it('type 으로 payload 타입이 좁혀진다', () => {
    const handle = (e: RealtimeEvent) => {
      if (e.type === 'TRANSCRIPT_FINAL')
        expectTypeOf(e.payload).toEqualTypeOf<TranscriptFinalPayload>();
    };
    expect(handle).toBeTypeOf('function');
  });
});

describe('isNewerEventSequence', () => {
  it('숫자 문자열은 크기로 비교한다 (자릿수가 달라도)', () => {
    expect(isNewerEventSequence('10', '9')).toBe(true);
    expect(isNewerEventSequence('9', '10')).toBe(false);
    expect(isNewerEventSequence('9007199254740993', '9007199254740992')).toBe(true);
  });

  it('같거나 작으면 이미 반영한 이벤트다', () => {
    expect(isNewerEventSequence('5', '5')).toBe(false);
  });

  it('마지막 값이 없으면 새 이벤트다', () => {
    expect(isNewerEventSequence('1', null)).toBe(true);
  });
});
