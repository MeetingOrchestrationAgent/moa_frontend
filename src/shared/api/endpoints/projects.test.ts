import { describe, expect, it } from 'vitest';
import { ApiError } from '../ApiError';
import { existingMeetingId } from './projects';

const exists = (extra: Record<string, unknown> = {}) =>
  new ApiError(409, { code: 'MEETING_EXISTS', message: '이미 등록된 회의', ...extra });

describe('existingMeetingId', () => {
  it('같은 프로젝트 회의면 409 본문의 meetingId 를 돌려준다', () => {
    expect(existingMeetingId(exists({ meetingId: 'm-1' }))).toBe('m-1');
  });

  it('다른 프로젝트 회의(meetingId 없음)나 다른 오류면 null', () => {
    expect(existingMeetingId(exists())).toBeNull();
    expect(existingMeetingId(exists({ meetingId: '' }))).toBeNull();
    expect(existingMeetingId(new ApiError(409, { code: 'OTHER', message: 'x' }))).toBeNull();
    expect(existingMeetingId(new Error('x'))).toBeNull();
  });

  it('ApiError.details 는 code·message·requestId 밖 필드만 담는다', () => {
    const e = exists({ meetingId: 'm-1', requestId: 'r' });
    expect(e.details).toEqual({ meetingId: 'm-1' });
    expect(e.requestId).toBe('r');
  });
});
