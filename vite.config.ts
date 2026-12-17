import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // 개발 서버에서 /api 요청을 백엔드로 넘긴다. 경로는 바꾸지 않는다.
  const proxyTarget = env.DEV_PROXY_TARGET || 'http://localhost:8080';

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      // Webex Embedded App은 HTTPS 터널(ngrok, cloudflared)로 dev 서버에 접근한다.
      allowedHosts: true,
      // npm run dev:tunnel 로 띄우면 페이지가 https://<터널>:443 에서 열리므로 HMR 도 443 으로 붙는다.
      hmr: process.env.DEV_TUNNEL === '1' ? { protocol: 'wss', clientPort: 443 } : undefined,
      proxy: {
        '/api': { target: proxyTarget, changeOrigin: true },
        // moa_backend 의 U01 은 Spring Security 인가 시작 주소(/oauth2/authorization/webex)로 302 한다.
        // 같은 출처로 넘겨야 OAuth 세션 쿠키가 콜백·티켓 교환까지 이어진다 (이슈 #26)
        '/oauth2': { target: proxyTarget, changeOrigin: true },
        '/ws': { target: proxyTarget, changeOrigin: true, ws: true },
      },
    },
  };
});
