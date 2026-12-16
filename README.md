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

### 백엔드 없이 임베디드 화면 보기 (가짜 응답)

백엔드(Spring)가 없는 동안 dev 모드는 `src/shared/api/fixtures` 의 가짜 응답과 가짜 Webex 회의 정보를 쓴다.
실제 서버나 fake-backend 에 붙이려면 `.env.local` 에 `VITE_API_FIXTURES=0`. 프로덕션 빌드에는 들어가지 않는다.

- `/embedded/webex?fixture=<시나리오>` 로 진입 분기와 회의 상태를 바꿔 본다: `member`(기본), `ended`, `unregistered`, `forbidden`, `expired`, `server-error`, `outside`
  - 회의 상태(B-11): `host`(수집 전, 회의 관리자), `consent-pending`(내 동의 전), `waiting-others`(다른 참석자 미동의), `paused`, `agent-lobby`, `agent-failed`. 동의·철회·수집 시작/일시중지/재개는 가짜 응답이 상태를 기억한다(시나리오를 바꾸면 처음으로)
  - 회의 중 화면(B-12): `agent-disconnected`(AI 입장 버튼), `answering`(내 채팅 질문에 답변 생성 중), `realtime-drop`(실시간 연결이 한 번 끊겼다 다시 연결됨). dev 모드는 W01 대신 가짜 이벤트 흐름(`src/shared/api/fixtures/liveStore.ts`)이 수집 중일 때 몇 초마다 발언을 흘려보내고, 질문·AI 입장의 진행 상태를 보낸다
  - 회원가입(B-13): `new-user`(처음 로그인한 사용자, 약관 동의 전 → E-01a → E-01b). 동의 여부는 탭이 열려 있는 동안 기억한다
  - 회의 후 화면(B-14): `ended`(요약 완료, 종료 후 채팅), `summary-pending`(요약 생성 중 → 몇 초 뒤 완료), `summary-failed`, `summary-not-requested`, `summary-unformatted`(양식이 맞지 않는 요약 글), `transcript-deleted`(보관 기간이 지나 전사 원문 삭제)
  - 프로젝트 화면(B-15): 기본은 결제 시스템 리뉴얼의 소유자. `project-admin`(관리자), `project-member`(멤버), `no-projects`(프로젝트 없음), `unregistered`(등록되지 않은 Webex 회의 → 프로젝트 상세의 '현재 Webex 회의 연결'). 만들기·이름 변경·삭제·멤버 삭제·회의 연결은 탭이 열려 있는 동안만 기억한다(새로 고침하면 처음으로)
  - 참여 요청·알림(B-16): `forbidden`(멤버 아님 → 참여 요청, 보내고 6초 뒤 수락되어 회의로), `join-pending`(수락 대기, 요청 취소), `join-rejected`(이전 요청 거절됨). 기본 시나리오의 알림 화면에는 처리 대기 참여 요청 1건이 있고, 수락하면 멤버 목록에 추가된다. 참여 요청·알림 API 는 명세에 없어 이슈 #21 에서 제안한 구조다
- `/embedded/webex/dev/ui` 공통 컴포넌트 견본과 시나리오 목록 (디자인 `design/embedded` 와 나란히 비교용)
- Webex 로그인(U01)은 기본이 패널 안 302 이동이다. 패널에서 인가 화면이 막히면 `VITE_LOGIN_MODE=popup` 으로 새 창 로그인을 쓴다.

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
  layouts/       WebLayout, EmbeddedAppLayout(임베디드 다크 테마), EmbeddedLayout(진단 화면)
  pages/web/     웹 화면
  pages/embedded/ Webex 임베디드 화면
  pages/auth/    로그인 콜백 복귀(/auth/complete)
  shared/api/    API 클라이언트, 공통 타입(오류·커서 페이징), endpoints(명세 API 함수), fixtures(dev 가짜 응답)
  shared/auth/   토큰 보관, Webex 로그인 시작
  shared/ui/     임베디드 공통 컴포넌트 (헤더·탭·버튼·아바타·상태 화면)
  shared/webex/  Embedded Apps SDK 연결, 회의·사용자 정보
  shared/config/ 환경값
  styles/        전역 스타일, 디자인 토큰(tokens.css)
```

## API 규칙 (C-05)

- 오류는 `{ code, message, requestId }` → `ApiError` 로 던진다. 네트워크 실패는 `NETWORK_ERROR`.
- 커서 페이징은 `CursorPage<T> = { items, nextCursor }`.
- 서버 ID 는 bigint 를 문자열로 받으므로 `Id = string` 으로만 다룬다. `Number()` 변환 금지.
- 로그인 토큰이 있으면 `Authorization: Bearer` 헤더를 보낸다.
- dev 모드에서 `VITE_DEV_USER` 가 있으면 `X-Dev-User` 헤더를 보낸다 (C-06 인증 스텁).
- `VITE_` 로 시작하는 값은 번들에 포함되므로 비밀값을 두지 않는다.
