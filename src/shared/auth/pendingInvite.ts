/**
 * 초대 링크로 들어와 로그인·회원가입 중인 초대 코드.
 * 회원가입은 콜백(/auth/complete) → 약관 동의 → 가입 완료 순서로 화면을 거치고,
 * 새 창 로그인이면 다른 창에서 진행되므로 탭마다 따로인 sessionStorage 대신 localStorage 에 잠깐 둔다.
 */
const KEY = 'moa.invite.pending';
/** 이보다 오래된 기록은 버린다 (가입을 하다 만 경우) */
const TTL_MS = 60 * 60 * 1000;

export const pendingInvite = {
  save(code: string, now = Date.now()) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ code, savedAt: now }));
    } catch {
      /* 저장하지 못하면 가입 완료 화면에서 초대로 돌아가는 버튼만 빠진다 */
    }
  },
  get(now = Date.now()): string | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const v = JSON.parse(raw) as { code?: unknown; savedAt?: unknown };
      if (typeof v.code !== 'string' || typeof v.savedAt !== 'number' || now - v.savedAt > TTL_MS) {
        localStorage.removeItem(KEY);
        return null;
      }
      return v.code;
    } catch {
      return null;
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* 무시 */
    }
  },
};
