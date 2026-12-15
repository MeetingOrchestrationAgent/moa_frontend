/** 브라우저에서 읽는 환경값. VITE_ 값은 번들에 포함되므로 비밀값을 두지 않는다. */
export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  /** C-06 개발용 인증 스텁. dev 모드에서만 사용한다. */
  devUser: import.meta.env.DEV ? import.meta.env.VITE_DEV_USER || undefined : undefined,
  /**
   * 백엔드(Spring)가 없는 동안 dev 모드는 가짜 응답(src/shared/api/fixtures)을 쓴다.
   * 실제 서버나 fake-backend 로 붙이려면 VITE_API_FIXTURES=0. 프로덕션 빌드에서는 항상 꺼진다.
   */
  useFixtures: import.meta.env.DEV && import.meta.env.VITE_API_FIXTURES !== '0',
  /**
   * U01 Webex 로그인을 여는 방식. redirect: 패널 안에서 302 로 이동, popup: 새 창.
   * 패널(iframe) 안에서 Webex 인가 화면이 막히면 popup 으로 바꾼다.
   */
  loginMode: (import.meta.env.VITE_LOGIN_MODE === 'popup' ? 'popup' : 'redirect') as
    'redirect' | 'popup',
} as const;
