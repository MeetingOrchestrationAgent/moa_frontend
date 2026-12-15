# MOA Frontend

MOA(Meeting Orchestration Agent) 웹 + Webex 임베디드 앱. 둘이 한 레포·한 빌드를 공유한다.

## 시작

```bash
npm install
cp .env.example .env.local   # 값 채우기 (커밋 금지)
npm run dev                  # http://localhost:5173
```

| 진입점            | 경로              |
| ----------------- | ----------------- |
| 웹                | `/`               |
| Webex 임베디드 앱 | `/embedded/webex` |

dev 서버는 `/api`, `/ws` 를 `DEV_PROXY_TARGET`(기본 `http://localhost:8080`)으로 프록시한다.
Webex Embedded App 은 HTTPS 주소가 필요하므로 `npm run dev:tunnel`(cloudflared 임시 터널)로 dev 서버를 노출한다.
Webex 앱 등록과 PoC(X-01~X-03) 진행 순서는 [docs/webex-dev-setup.md](docs/webex-dev-setup.md) 참고.

개발 모드에서만 `/embedded/webex/debug` 진단 화면(Embedded Apps SDK 의 getUser/getMeeting 원본 값)이 열린다.

## 스크립트

| 명령                              | 설명                      |
| --------------------------------- | ------------------------- |
| `npm run dev`                     | 개발 서버                 |
| `npm run dev:tunnel`              | 개발 서버 + HTTPS 터널    |
| `npm run build`                   | 타입 검사 + 프로덕션 빌드 |
| `npm run lint` / `npm run format` | ESLint / Prettier         |
| `npm test`                        | Vitest                    |

## 구조

```
src/
  app/           라우터, 경로 상수, 전역 Provider(React Query)
  layouts/       WebLayout, EmbeddedLayout
  pages/web/     웹 화면
  pages/embedded/ Webex 임베디드 화면
  shared/api/    API 클라이언트, 공통 타입(오류·커서 페이징)
  shared/config/ 환경값
  styles/        전역 스타일
```

## API 규칙 (C-05)

- 오류는 `{ code, message, requestId }` → `ApiError` 로 던진다. 네트워크 실패는 `NETWORK_ERROR`.
- 커서 페이징은 `CursorPage<T> = { items, nextCursor }`.
- 서버 ID 는 bigint 를 문자열로 받으므로 `Id = string` 으로만 다룬다. `Number()` 변환 금지.
- dev 모드에서 `VITE_DEV_USER` 가 있으면 `X-Dev-User` 헤더를 보낸다 (C-06 인증 스텁).
- `VITE_` 로 시작하는 값은 번들에 포함되므로 비밀값을 두지 않는다.
