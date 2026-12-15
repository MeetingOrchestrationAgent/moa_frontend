import { describe, expect, it } from 'vitest';
import { allAgreed, noneAgreed, requiredAgreed, toggleAll } from './terms';

describe('약관 동의 규칙', () => {
  it('필수 3개를 모두 켜야 가입할 수 있다 (선택은 상관없음)', () => {
    expect(requiredAgreed(noneAgreed)).toBe(false);
    const required = { ...noneAgreed, serviceTerms: true, privacy: true, voiceCollection: true };
    expect(requiredAgreed(required)).toBe(true);
    expect(requiredAgreed({ ...required, privacy: false, marketing: true })).toBe(false);
    expect(allAgreed(required)).toBe(false);
  });

  it('전체 동의는 하나라도 빠졌으면 모두 켜고, 모두 켜져 있으면 모두 끈다', () => {
    const some = { ...noneAgreed, privacy: true };
    const all = toggleAll(some);
    expect(allAgreed(all)).toBe(true);
    expect(toggleAll(all)).toEqual(noneAgreed);
  });
});
