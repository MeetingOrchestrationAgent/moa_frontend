import { describe, expect, it } from 'vitest';
import { compileLivePaths, isLivePath } from './livePaths';

describe('livePaths', () => {
  const live = compileLivePaths(
    ' /v1/auth/**, /v1/users/me ,/v1/meetings/*/interactions/**,/v1/meetings/*/events',
  );

  it.each([
    ['/v1/auth/login', true],
    ['/v1/auth', true],
    ['/v1/users/me', true],
    ['/v1/meetings/abc/interactions', true],
    ['/v1/meetings/abc/interactions/12/cancel', true],
    ['/v1/meetings/abc/events', true],
    ['/v1/meetings/abc', false],
    ['/v1/meetings/abc/participants', false],
    ['/v1/meetings/a/b/events', false],
    ['/v1/users/me/x', false],
  ])('%s → %s', (path, expected) => {
    expect(isLivePath(path, live)).toBe(expected);
  });

  it('비어 있으면 아무 경로도 고르지 않는다', () => {
    expect(isLivePath('/v1/auth/login', compileLivePaths(''))).toBe(false);
    expect(isLivePath('/v1/auth/login', compileLivePaths(undefined))).toBe(false);
  });
});
