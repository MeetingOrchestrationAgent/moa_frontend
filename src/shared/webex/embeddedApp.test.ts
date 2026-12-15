import { describe, expect, it } from 'vitest';
import { decodeJwtPayload, maskSecret, normalizeWebexId } from './embeddedApp';

const UUID = '5f1e9a2c-1b2c-4d3e-8f90-0123456789ab';

describe('normalizeWebexId', () => {
  it('REST personId(base64) 를 UUID 로 푼다', () => {
    const personId = btoa(`ciscospark://us/PEOPLE/${UUID}`).replace(/=+$/, '');
    expect(normalizeWebexId(personId)).toBe(UUID);
  });

  it('UUID 는 소문자로 맞춘다', () => {
    expect(normalizeWebexId(UUID.toUpperCase())).toBe(UUID);
  });

  it('값이 없으면 null', () => {
    expect(normalizeWebexId(null)).toBeNull();
    expect(normalizeWebexId('')).toBeNull();
  });
});

describe('decodeJwtPayload', () => {
  it('payload(base64url, 한글 포함) 를 읽는다', () => {
    const json = JSON.stringify({ sub: UUID, name: '박유빈' });
    const b64url = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeJwtPayload(`h.${b64url}.s`)).toEqual({ sub: UUID, name: '박유빈' });
  });

  it('형식이 아니면 null', () => {
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
    expect(decodeJwtPayload(null)).toBeNull();
  });
});

describe('maskSecret', () => {
  it('값 대신 길이만 남긴다', () => {
    expect(maskSecret('abcdef')).toBe('(가림, 6자)');
    expect(maskSecret(null)).toBeNull();
  });
});
