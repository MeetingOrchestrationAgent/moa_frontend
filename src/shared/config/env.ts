/** 브라우저에서 읽는 환경값. VITE_ 값은 번들에 포함되므로 비밀값을 두지 않는다. */
export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  /** C-06 개발용 인증 스텁. dev 모드에서만 사용한다. */
  devUser: import.meta.env.DEV ? import.meta.env.VITE_DEV_USER || undefined : undefined,
} as const;
