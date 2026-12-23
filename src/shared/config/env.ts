/** 브라우저에서 읽는 환경값. VITE_ 값은 번들에 포함되므로 비밀값을 두지 않는다. */
export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  /** C-06 개발용 인증 스텁. dev 모드에서만 사용한다. */
  devUser: import.meta.env.DEV ? import.meta.env.VITE_DEV_USER || undefined : undefined,
  useFixtures: import.meta.env.DEV && import.meta.env.VITE_API_FIXTURES === '1',
  /**
   * 가짜 데이터 모드에서도 실제 백엔드로 보낼 경로 (쉼표로 구분, src/shared/api/livePaths.ts).
   * 백엔드가 일부 API 만 구현한 동안 화면을 섞어서 확인할 때 쓴다. dev 모드에서만 읽는다.
   */
  apiLivePaths: import.meta.env.DEV ? import.meta.env.VITE_API_LIVE_PATHS || '' : '',
  /**
   * U01 Webex 로그인을 여는 방식. redirect: 패널 안에서 302 로 이동, popup: 새 창.
   * 패널(iframe) 안에서 Webex 인가 화면이 막히면 popup 으로 바꾼다.
   */
  loginMode: (import.meta.env.VITE_LOGIN_MODE === 'popup' ? 'popup' : 'redirect') as
    'redirect' | 'popup',
} as const;
