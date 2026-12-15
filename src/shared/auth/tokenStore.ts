/**
 * MOA 액세스 토큰 보관. U03 응답의 accessToken, expiresIn 을 저장하고 API 요청의 Bearer 헤더에 쓴다.
 * 패널을 닫았다 열어도 다시 로그인하지 않도록 localStorage 에 둔다.
 */
const STORAGE_KEY = 'moa.auth';

interface StoredToken {
  accessToken: string;
  tokenType: string;
  /** epoch ms. 이 시각이 지나면 없는 것으로 본다 */
  expiresAt: number;
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // 서드파티 iframe 에서 저장소 접근이 막힌 경우
    return null;
  }
}

export function createTokenStore(
  storage: KeyValueStorage | null = defaultStorage(),
  now: () => number = Date.now,
) {
  // 저장소를 못 쓰는 환경에서도 현재 화면 동안은 로그인을 유지한다
  let memory: StoredToken | null = null;

  function read(): StoredToken | null {
    if (!storage) return memory;
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredToken;
    } catch {
      return null;
    }
  }

  return {
    /** 만료 전 토큰만 돌려준다 */
    getAccessToken(): string | null {
      const t = read();
      if (!t) return null;
      if (t.expiresAt <= now()) {
        this.clear();
        return null;
      }
      return t.accessToken;
    },
    save(token: { accessToken: string; tokenType?: string; expiresIn: number }) {
      const value: StoredToken = {
        accessToken: token.accessToken,
        tokenType: token.tokenType ?? 'Bearer',
        expiresAt: now() + token.expiresIn * 1000,
      };
      memory = value;
      storage?.setItem(STORAGE_KEY, JSON.stringify(value));
    },
    clear() {
      memory = null;
      storage?.removeItem(STORAGE_KEY);
    },
  };
}

export type TokenStore = ReturnType<typeof createTokenStore>;

export const tokenStore = createTokenStore();
