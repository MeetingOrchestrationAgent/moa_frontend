import { describe, expect, it, vi } from 'vitest';
import { clearSession } from './logout';

describe('clearSession', () => {
  it('토큰·가입 티켓·불러온 데이터를 모두 지운다', () => {
    const stores = { clearToken: vi.fn(), clearSignupTicket: vi.fn(), clearCache: vi.fn() };
    clearSession(stores);
    expect(stores.clearToken).toHaveBeenCalledOnce();
    expect(stores.clearSignupTicket).toHaveBeenCalledOnce();
    expect(stores.clearCache).toHaveBeenCalledOnce();
  });
});
