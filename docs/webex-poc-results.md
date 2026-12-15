# Webex PoC 테스트 결과 (2026-12-14 ~ 12-15)

MOA를 Webex 안에서 띄우고(Embedded App), 회의 음성을 받고(봇), 사용자와 회의를 식별하는 방법을 실제 Webex로 확인한 결과입니다.
ID는 앞 8자리만 적었습니다. 토큰 원문은 남기지 않았습니다.

## 한눈에 보기

| 항목 | 상태 | 결론 |
| --- | --- | --- |
| C-11 Embedded App 등록 | 완료 | sandbox 계정에서 등록, 회의 패널과 사이드바 양쪽에서 MOA가 열림 |
| X-01 사용자 식별 | 확정 | 백엔드가 믿는 사용자 키 = **서명된 앱 토큰의 `com.cisco.user.uuid`**(익명화 ID) |
| X-02 회의 식별 | 세션 키 확정 | 회의 세션 키 = **`getMeeting().instanceId`**. 봇 쪽 값과의 대조는 남음 |
| X-03 봇 음성 수신 | 완료 | 무료 계정 봇이 회의에 입장해 16kHz mono 음성을 받음 |

---

## 1. 테스트 환경

| 항목 | 값 |
| --- | --- |
| Webex 계정 | 개발자 sandbox 조직의 관리자 계정 (무료 개인 계정은 Embedded App 생성 불가) |
| Webex 클라이언트 | Windows 데스크톱 46.12.0.36362, 내장 브라우저 Edge WebView (Chromium 158) |
| Embedded Apps SDK | npm `@webex/embedded-app-sdk` 2.8.0, 클라이언트가 알려 준 `sdkVersion` 2.0.0 |
| 프론트 | `moa_frontend` 진단 화면 `/embedded/webex/debug` (PR #6) |
| 공개 주소 | `npm run dev:tunnel` (cloudflared 임시 터널, 실행할 때마다 주소 바뀜) |
| 봇 | `moa_poc/x03-headless-audio`, Meetings SDK `webex@3.13.1`, 헤드리스 Chromium |

## 2. Embedded App 등록 설정 (C-11)

developer.webex.com → 새 임베디드 앱에 넣은 값입니다.

| 칸 | 값 | 이유 |
| --- | --- | --- |
| 앱 동작 위치 | 회의 + 사이드바 (메시지 해제) | 회의 중 화면은 회의 패널, 회의 밖 화면(목록·요약·지난 회의 Q&A)은 사이드바. 메시지는 Webex 채팅방 탭이라 지금 기획에 없음 |
| 유효한 도메인 | `<터널주소>.trycloudflare.com` | 앱 창에 띄워도 되는 도메인 허용 목록. 없으면 시작 페이지가 막힘 |
| 시작 페이지 URL | `https://<터널주소>.trycloudflare.com/embedded/webex/debug` | 앱을 열면 처음 뜨는 페이지 |
| 회의 / 사이드바 시작 페이지 URL | 비움 | 비우면 시작 페이지 URL을 씀 |
| 레이아웃 | 사이드 패널 | 회의를 보면서 옆에서 쓰는 구조 |
| 사이드바 Always-on | 해제 | 백그라운드 실행·배지 알림용. 지금은 필요 없음 |

주의
- 유효한 도메인에 없는 주소를 시작 페이지에 넣으면 "이 시작 페이지 URL에 해당하는 도메인을 유효한 도메인 필드에 포함하세요" 오류가 납니다.
- 임시 터널은 실행할 때마다 주소가 바뀝니다. 그때마다 유효한 도메인과 시작 페이지 URL 두 칸을 고쳐야 합니다.
- 개발 중인 앱은 만든 계정에서 바로 보였습니다. 다른 계정에서 보려면 Control Hub에서 개발 중인 앱 표시를 켜야 합니다.

## 3. Embedded Apps SDK 실측

### 3-1. 열리는 위치별 결과

| 항목 | 회의 패널 | 사이드바 (회의 밖) |
| --- | --- | --- |
| `displayContext` | `MEETING_SIDEBAR` | `SIDEBAR_EMBEDDED_WINDOW` |
| `getMeeting()` | 성공 | 실패 `BAD_CONTEXT(5)` (회의가 없어서, 정상) |
| `context.getUser()` | 실패 `NOT_SUPPORTED(6)` | 실패 `NOT_SUPPORTED(6)` |
| `application.states.user` | 실제 ID·조직·이메일·이름 있음 | 같음 |
| 앱 토큰 (`states.user.token`) | 있음, 회의 정보 포함 | 있음, 회의 정보 없음 |
| `isPrivateDataAvailable` | `true` | `true` |
| `getSpace()` | 0으로 채운 ID (회의 안이라 없음) | 같음 |

### 3-2. 꼭 알아야 할 SDK 동작

1. **사용자 정보는 `getUser()`가 아니라 `app.application.states.user`로 읽습니다.**
   클라이언트가 SDK 2.x로 연결하면 `getUser()`는 `NOT_SUPPORTED(6)`를 돌려줍니다. 사용자 정보는 초기화 때 `states.user`에 들어옵니다. SDK 타입 문서도 이 방식을 현재 방식으로 안내합니다.
2. **같은 요청을 동시에 두 번 보내면 두 번째는 에러 코드 없이 실패합니다.**
   SDK가 같은 종류의 요청이 진행 중이면 막습니다(`reqmgr.js`). React 개발 모드(StrictMode)는 초기화를 두 번 실행하므로, 진행 중인 요청을 공유해야 합니다.
3. SDK 실패 값은 숫자 코드입니다. 예: 5 `BAD_CONTEXT`, 6 `NOT_SUPPORTED`, 7 `NOT_INITIALIZED`.

### 3-3. 앱 토큰 (`states.user.token`)

Webex가 서명한 JWT입니다.

| 항목 | 값 |
| --- | --- |
| 발급자 `iss` | `https://idbroker-b-us.webex.com/idb` |
| 대상 `aud` | MOA 앱 ID (`ciscospark://us/APPLICATION/eb850960…`) |
| 유효 기간 | 24시간 (`exp - iat`) |
| `pii_enabled` | `false` |

토큰 안의 값은 화면용 정보(`states.user`)와 다릅니다.

| 값 | 화면용 (`states.user`, `getMeeting()`) | 토큰 안 |
| --- | --- | --- |
| 사용자 ID | `f1e6046d…` (실제) | `e568e186…` (익명화) |
| 조직 ID | `4052e141…` (실제) | `6ba3d8ba…` (익명화) |
| 이메일 / 이름 | 있음 | 빈 값 |
| 회의 ID | `meeting.id` 32자리 hex | 익명화 UUID (다른 값) |
| 회의 1회분 ID | `instanceId` | `meetinginstanceid` = `instanceId` (같음) |
| 위조 가능성 | 프론트가 보내는 값이라 조작 가능 | 서명이 있어 조작 불가 |

## 4. X-01 사용자 식별

### 결과

| 비교 | 결과 |
| --- | --- |
| 실제 사용자 ID 형식 | 하이픈 있는 UUID. REST `personId`(base64)를 풀었을 때 나오는 UUID와 같은 형식 |
| REST personId ↔ 회의 참가자 identity (봇으로 확인, 12-15) | UUID가 일치 |
| 토큰 익명화 사용자 ID, 회의 2회 + 사이드바 | 세 번 모두 `e568e186…` 로 같음 |
| 실제 사용자 ID, 회의 2회 + 사이드바 | 세 번 모두 `f1e6046d…` 로 같음 |

### 결론

- 백엔드가 믿고 쓰는 사용자 키는 **서명을 검증한 앱 토큰의 `com.cisco.user.uuid`** 입니다.
- 실제 ID와 이메일은 화면 표시용입니다. 실제 신원이 서버에 꼭 필요하면 Webex OAuth 로그인을 따로 거쳐야 합니다.
- 회의 안과 사이드바 모두 같은 토큰 방식이므로, 사이드바용 인증을 따로 만들 필요가 없습니다.

### 남은 확인

- 토큰 서명 검증용 공개키(JWKS) 주소 확인
- 익명화 ID가 앱 단위로 만들어지는지. 앱을 지우고 다시 만들면 바뀔 수 있으니 **포털에서 앱을 삭제하지 말고 수정만** 합니다.

## 5. X-02 회의 식별

### 결과 (같은 계정으로 즉석 회의 2회)

| 값 | 1회차 | 2회차 | 성격 |
| --- | --- | --- | --- |
| `meeting.id` | `4880b1af…` | `399b19a5…` | 32자리 hex. SDK 문서상 예약 회의의 ID |
| `instanceId` | `d52d2c59…` | `f3c8f94b…` | 회의를 시작할 때마다 새 값. 모든 참가자에게 같은 값 |
| 토큰 `meetinginstanceid` | `d52d2c59…` | `f3c8f94b…` | 두 번 모두 `instanceId`와 같음 |
| locus ID (`url` 끝) | `537298bd…` | `4fbdc2ee…` | Webex 서버의 회의 방 ID |
| `userRoles` | HOST, COHOST, PANELIST, PRESENTER | 같음 | 패널을 연 사람의 권한 |

### 결론

- 회의 세션(전사·요약·Q&A 묶음) 키는 **`instanceId`** 입니다. 서명된 토큰의 값과 같아서 백엔드가 검증할 수 있습니다.
- `meeting.id`는 즉석 회의라 매번 새로 만들어져서, 다시 시작해도 유지되는지는 아직 판단할 수 없습니다.

### 남은 확인

- 예약 회의를 두 번 시작해서 `meeting.id`가 같은지 확인. 정기 회의 묶음 같은 기능이 필요할 때만 합니다.
- 봇 쪽 값과 대조. 봇의 Meetings SDK 결과(`x02_bot_meeting.json`)에도 `locusUrl`, `locusId`, `meetingInfo.meetingId`가 있습니다. 같은 회의에 패널과 봇을 함께 넣어 locus ID가 같은지 확인하면, 패널과 봇을 같은 회의로 묶는 방법이 확정됩니다.

## 6. X-03 봇 음성 수신

| 항목 | 결과 |
| --- | --- |
| 계정 | 무료 개인 계정의 개인 액세스 토큰(12시간) |
| 입장 | 다른 사람이 연 회의에 입장 성공, 로비에서 호스트가 허용한 뒤 미디어 연결 |
| 수신 음성 | 2회. 82.0초, 79.6초. 16kHz, mono, PCM16 |
| 회의 주소 | 개인 회의실 링크, 예약 회의 링크(`j.php?MTID=...`) 모두 가능 |

문제와 해결
- `joinWithMedia()`는 로비에서 409 `Confluence url for the device is null`로 실패했습니다.
  → `join()` → 입장 허용 대기 → `addMedia()` 순서로 바꿔 해결했습니다.
- 호스트가 회의를 시작하지 않은 상태에서는 로비 대기 시간이 초과됩니다. 회의를 먼저 시작해야 합니다.

알려진 한계
- 48kHz를 16kHz로 바꿀 때 단순 선형 보간을 써서 음질이 낮습니다. STT 품질은 B-06에서 다시 봅니다.
- 녹음은 참가자 동의가 있을 때만 공유합니다.

## 7. 설계에 반영할 것 (프론트·백엔드 공유)

| 대상 | 내용 |
| --- | --- |
| 인증 | 프론트는 `states.user.token`을 백엔드에 보내고, 백엔드는 서명·`aud`(MOA 앱 ID)·만료를 검증한 뒤 `com.cisco.user.uuid`를 사용자 키로 씁니다 |
| ERD 사용자 | 사용자 키 = 토큰의 익명화 사용자 ID. 실제 ID·이메일은 참고용 |
| ERD 회의 | 회의 세션 키 = `instanceId`. `meeting.id`와 locus ID는 보조 컬럼 |
| 사이드바 API | 회의 정보가 없으므로 사용자 기준 조회 API(회의 목록, 요약, 지난 회의 Q&A)가 필요합니다. 명세에 있는지 확인이 필요합니다 |
| 프론트 진입 | 시작 페이지는 하나만 두고 `displayContext`로 화면을 나눕니다. `MEETING_SIDEBAR`는 회의 중 화면, `SIDEBAR_EMBEDDED_WINDOW`는 회의 밖 화면 |
| 프론트 SDK | 사용자 정보는 `application.states.user`로 읽습니다. SDK 요청은 중복으로 보내지 않습니다 |
| 권한 | 진행자 전용 기능(봇 초대 등)은 `userRoles`로 화면을 나누고, 서버에서도 다시 확인합니다 |

## 8. 남은 일

1. 봇과 패널을 같은 회의에 넣어 locus ID 대조 (X-02 마무리)
2. 앱 토큰 서명 검증 방법(JWKS 주소) 확인 (백엔드)
3. 예약 회의로 `meeting.id` 유지 여부 확인 (필요할 때만)
4. `docs/webex-dev-setup.md`를 sandbox와 포털 설정값 기준으로 고치기
