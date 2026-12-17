import { signupTicketStore } from './signupTicket';
import { tokenStore } from './tokenStore';

/** 로그아웃 때 지울 것들. 테스트에서 바꿔 끼울 수 있게 받는다 */
export interface SessionStores {
  clearToken: () => void;
  clearSignupTicket: () => void;
  /** 불러온 데이터(react-query 캐시). 다른 계정으로 다시 들어왔을 때 이전 계정 데이터가 보이지 않게 지운다 */
  clearCache: () => void;
}

/**
 * 로그아웃: 이 브라우저에 남은 로그인 흔적을 지운다.
 * moa_backend 는 서버에 저장하지 않는 JWT 를 쓰고 로그아웃 API 가 없어, 지운 토큰은 서버에서 만료될 때까지 유효하다 (이슈 #30).
 */
export function clearSession(stores: SessionStores) {
  stores.clearToken();
  stores.clearSignupTicket();
  stores.clearCache();
}

export function defaultSessionStores(clearCache: () => void): SessionStores {
  return {
    clearToken: () => tokenStore.clear(),
    clearSignupTicket: () => signupTicketStore.clear(),
    clearCache,
  };
}
