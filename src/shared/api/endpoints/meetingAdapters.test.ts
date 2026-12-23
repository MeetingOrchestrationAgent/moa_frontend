import { describe, expect, it } from 'vitest';
import { toMeetingStatus, withMeetingStatus } from './meetingAdapters';

describe('toMeetingStatus', () => {
  it('moa_backend 값을 명세 값으로 바꾼다', () => {
    expect(toMeetingStatus('IN_PROGRESS')).toBe('IN_PROGRESS');
    expect(toMeetingStatus('COMPLETED')).toBe('COMPLETED');
  });

  it('명세 값(가짜 데이터)은 그대로 둔다', () => {
    for (const s of ['REGISTERED', 'IN_PROGRESS', 'ENDING', 'COMPLETED'] as const) {
      expect(toMeetingStatus(s)).toBe(s);
    }
  });

  it('모르는 값과 빈 값은 진행 중으로 본다', () => {
    expect(toMeetingStatus('SOMETHING_NEW')).toBe('IN_PROGRESS');
    expect(toMeetingStatus(undefined)).toBe('IN_PROGRESS');
  });

  it('withMeetingStatus 는 meetingStatus 만 바꾼다', () => {
    const m = { meetingId: 'm', meetingStatus: 'COMPLETED', title: '회의' };
    expect(withMeetingStatus(m)).toEqual({ meetingId: 'm', meetingStatus: 'COMPLETED', title: '회의' });
  });
});
