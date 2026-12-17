/**
 * 신규 사용자의 일회용 가입 티켓 (콜백 #status=SIGNUP&ticket=...).
 * 약관 동의(E-01a)를 마칠 때 POST /auth/signup 으로 보낸다. 탭(창)마다 따로 두고, 쓰면 지운다.
 * 서버에서 짧게 유지되고(moa.auth.ticket-ttl) OAuth 를 시작한 브라우저 세션에 묶인다.
 */
const KEY = 'moa.auth.signupTicket';

export const signupTicketStore = {
  save(ticket: string) {
    try {
      sessionStorage.setItem(KEY, ticket);
    } catch {
      /* 저장하지 못하면 동의 화면이 다시 로그인으로 보낸다 */
    }
  },
  get(): string | null {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* 무시 */
    }
  },
};
