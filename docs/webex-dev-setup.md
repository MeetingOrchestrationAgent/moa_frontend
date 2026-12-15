# Webex 개발 환경 설정 (C-11) 과 PoC 실행 순서 (X-01 ~ X-03)

## 1. 준비물

| 항목                  | 용도                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Webex 계정 A (호스트) | 회의 개설, Embedded App 등록, Integration 등록                                                                   |
| Webex 계정 B (참석자) | X-01 에서 두 번째 사람의 ID 비교                                                                                 |
| Webex 계정 C (봇)     | X-03 봇 입장. Webex "Bot" 앱 유형이 아니라 **일반 사용자 계정**을 쓴다 (봇 앱 토큰은 회의 입장이 제한될 수 있음) |
| cloudflared           | Embedded App 의 HTTPS 주소. `winget install Cloudflare.cloudflared`                                              |

## 2. developer.webex.com 등록 (계정 A 로 로그인 → My Webex Apps)

### 2-1. Embedded App

- Create a New App → **Embedded App**
- Where does your app work?: **Meeting**
- Start page URL: `npm run dev:tunnel` 이 출력하는 `https://<임의>.trycloudflare.com/embedded/webex/debug`
  - PoC 가 끝나면 `/embedded/webex` 로 바꾼다
  - 임시 터널 주소는 실행할 때마다 바뀌므로 그때마다 이 값을 고친다
- Valid domains: 위 터널 도메인
- 저장 후 상태는 **In development**. 개발 중인 앱은 등록한 계정과 같은 조직에서 보이는 것으로 알려져 있다. 계정 B 에서 앱이 안 보이면 B 도 같은 방법으로 앱을 등록한다

### 2-2. Integration (OAuth)

- Create a New App → **Integration**
- Redirect URI: `http://localhost:8080/auth/webex/callback` (명세 U02. 백엔드 주소가 정해지면 맞춘다)
- Scopes: `openid`, `email`, `profile`, `spark:people_read` (로그인 + X-01 ① sub)
  - 이후 회의 조회가 필요해지면 `meeting:schedules_read` 등을 추가한다
- 발급된 **Client ID / Client Secret** 은 커밋하지 않는다. 팀 공유는 비공개 채널로 하고, 백엔드 `.env` 에만 둔다
  - 프론트 `.env` 에 넣지 않는다. `VITE_` 값은 브라우저 번들에 그대로 들어간다

### 2-3. 봇 계정 토큰

- 계정 C 로 developer.webex.com 로그인 → Getting Started → **Personal Access Token** 복사 (12시간 유효)
- `moa_poc/x03-headless-audio/.env` 의 `WEBEX_BOT_TOKEN` 에 넣는다

## 3. 회의 한 번으로 X-01 ③④ · X-02 · X-03 수집

1. 프론트 터널 켜기: `moa_frontend` 에서 `npm run dev:tunnel` → 출력된 주소를 2-1 Start page URL 에 저장
2. 계정 A 로 회의 시작. 계정 B 도 입장
3. **X-01 ③ / X-02 임베디드**: A, B 각각 회의 화면의 앱 목록에서 MOA 앱 열기 → 진단 화면에서
   - 라벨(A/B) 입력 → [다운로드] → `embedded_A.json` → `webex-id-poc/out/` 으로
   - [전체 진단값 다운로드] → `x02_embedded_A.json` → `moa_poc/x02-meeting-id/out/` 으로
4. **X-03 / X-01 ④ / X-02 봇**: `moa_poc/x03-headless-audio` 에서 `npm run join`
   - 로비에 걸리면 A 가 입장 허용
   - 녹음되는 동안 A·B 가 말하기. 중간에 A 가 한 번 나갔다 다시 들어오기 (X-01 memberId 변화 확인)
   - 결과: `out/join-*.wav` (들어 보기), `out/members.json` → `webex-id-poc/out/`, `out/x02_bot_meeting.json` → `x02-meeting-id/out/`
5. **X-02 REST**: 회의가 진행 중일 때 `moa_poc/x02-meeting-id` 에서 `node --env-file=.env rest.mjs`
6. **X-01 ①②**: `webex-id-poc` 에서 계정별로 `WEBEX_TOKEN=<A 토큰> node login.mjs A`, B 도 반복
   - ① sub 까지 보려면 2-2 Integration 으로 로그인해 받은 id_token 을 `ID_TOKEN` 으로 넘긴다 (없으면 ②③④ 만 비교)
7. 비교
   - `webex-id-poc`: `node compare.mjs` → users 테이블 판단
   - `moa_poc/x02-meeting-id`: `node compare.mjs` → webexMeetingId 정규화 판단
8. 결론을 ERD·API 명세에 반영 (X-01 → ERD users, X-02 → A01/A03)
