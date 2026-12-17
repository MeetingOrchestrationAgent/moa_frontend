import { describe, expect, it } from 'vitest';
import { readAuthCallback } from './completeLogin';

describe('readAuthCallback', () => {
  it('프래그먼트에서 status 와 ticket 을 읽는다', () => {
    expect(readAuthCallback('#status=LOGIN&ticket=abc.def')).toEqual({
      status: 'LOGIN',
      ticket: 'abc.def',
    });
    expect(readAuthCallback('#status=SIGNUP&ticket=xyz')).toEqual({
      status: 'SIGNUP',
      ticket: 'xyz',
    });
  });

  it('값이 없거나 모르는 status 면 null', () => {
    expect(readAuthCallback('')).toBeNull();
    expect(readAuthCallback('#status=LOGIN')).toBeNull();
    expect(readAuthCallback('#ticket=abc')).toBeNull();
    expect(readAuthCallback('#status=OTHER&ticket=abc')).toBeNull();
    // 예전 형식
    expect(readAuthCallback('#loginTicket=abc')).toBeNull();
  });
});
