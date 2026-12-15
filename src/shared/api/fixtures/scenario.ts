/**
 * dev 가짜 응답 시나리오. 주소에 ?fixture=<이름> 을 붙이면 탭이 열려 있는 동안 유지된다.
 * 백엔드 없이 진입 분기와 오류 화면을 확인하는 용도다.
 */
export const FIXTURE_SCENARIOS = {
  member: '로그인 후 진행 중인 회의 (기본)',
  ended: '연결된 회의가 이미 종료됨',
  unregistered: '이 Webex 회의가 MOA 에 등록되지 않음 (A03 404)',
  forbidden: '프로젝트 멤버가 아님 (A03 403)',
  expired: '저장된 토큰이 만료됨 (U04 401)',
  'server-error': '서버 오류 (A03 500)',
  outside: 'Webex 밖에서 열림 (SDK 준비 실패)',
} as const;

export type FixtureScenario = keyof typeof FIXTURE_SCENARIOS;

const STORAGE_KEY = 'moa.fixture';

function isScenario(v: string | null): v is FixtureScenario {
  return v != null && Object.hasOwn(FIXTURE_SCENARIOS, v);
}

export function getFixtureScenario(): FixtureScenario {
  if (typeof window === 'undefined') return 'member';
  const fromUrl = new URLSearchParams(window.location.search).get('fixture');
  if (isScenario(fromUrl)) {
    sessionStorage.setItem(STORAGE_KEY, fromUrl);
    return fromUrl;
  }
  const saved = sessionStorage.getItem(STORAGE_KEY);
  return isScenario(saved) ? saved : 'member';
}

export function setFixtureScenario(s: FixtureScenario) {
  sessionStorage.setItem(STORAGE_KEY, s);
}
