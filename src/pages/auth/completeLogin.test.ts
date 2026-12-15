import { describe, expect, it } from 'vitest';
import { readLoginTicket } from './completeLogin';

describe('readLoginTicket', () => {
  it('프래그먼트에서 loginTicket 을 읽는다', () => {
    expect(readLoginTicket('#loginTicket=abc.def')).toBe('abc.def');
    expect(readLoginTicket('')).toBeNull();
  });
});
