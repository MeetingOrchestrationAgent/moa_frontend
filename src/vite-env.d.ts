/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_WS_BASE_URL?: string;
  readonly VITE_DEV_USER?: string;
  readonly VITE_API_FIXTURES?: string;
  readonly VITE_API_LIVE_PATHS?: string;
  readonly VITE_LOGIN_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
