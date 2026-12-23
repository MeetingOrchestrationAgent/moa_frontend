import { describe, expect, it } from 'vitest';
import { parseMeetingEvent } from './useMeetingEventStream';

const envelope = (type: string, payload: object) =>
  JSON.stringify({
    type,
    meetingId: 'm',
    eventSequence: '1',
    occurredAt: '2026-12-23T00:00:00Z',
    payload,
  });

describe('parseMeetingEvent', () => {
  it('W01 회의 이벤트를 꺼내고 회의 상태 값을 명세 값으로 바꾼다', () => {
    const e = parseMeetingEvent({
      event: 'MEETING_STATUS_CHANGED',
      data: envelope('MEETING_STATUS_CHANGED', { meetingStatus: 'COMPLETED' }),
    });
    expect(e).toMatchObject({
      type: 'MEETING_STATUS_CHANGED',
      payload: { meetingStatus: 'COMPLETED' },
    });
  });

  it('다른 W01 이벤트는 그대로 돌려준다', () => {
    const e = parseMeetingEvent({
      event: 'PARTICIPANT_CHANGED',
      data: envelope('PARTICIPANT_CHANGED', { participantId: 'p', isPresent: true }),
    });
    expect(e).toMatchObject({ type: 'PARTICIPANT_CHANGED', payload: { participantId: 'p' } });
  });

  it('채팅 이벤트·모르는 이벤트·깨진 데이터는 null', () => {
    expect(
      parseMeetingEvent({ event: 'AI_CHUNK', data: '{"interactionId":1,"offset":0,"delta":"a"}' }),
    ).toBeNull();
    expect(parseMeetingEvent({ event: 'X', data: envelope('NEW_THING', {}) })).toBeNull();
    expect(parseMeetingEvent({ event: 'READY', data: 'not json' })).toBeNull();
  });
});
