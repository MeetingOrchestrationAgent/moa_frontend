/**
 * dev 가짜 응답 시나리오. 주소에 ?fixture=<이름> 을 붙이면 탭이 열려 있는 동안 유지된다.
 * 백엔드 없이 진입 분기와 오류 화면을 확인하는 용도다.
 */
export const FIXTURE_SCENARIOS = {
  member: '참석자 · 동의함 · 음성 수집 중 (기본)',
  host: '회의 관리자 · 수집 전 (시작 버튼)',
  'consent-pending': '참석자 · 아직 동의 전 → 동의 화면',
  'waiting-others': '회의 관리자 · 미동의 참석자가 있어 대기',
  paused: '회의 관리자 · 수집 일시중지',
  'agent-lobby': 'AI 가 Webex 대기실에서 입장 허용 대기',
  'agent-failed': 'AI 연결 실패',
  'agent-disconnected': '회의 관리자 · AI 미입장 (AI 입장 버튼)',
  answering: '참석자 · 내 채팅 질문에 답변 생성 중',
  'realtime-drop': '실시간 연결이 몇 초 뒤 한 번 끊김 (재연결 확인)',
  ended: '종료된 회의 · 요약 완료 (E-05, E-05a)',
  'summary-pending': '종료된 회의 · 요약 생성 중 → 몇 초 뒤 완료',
  'summary-failed': '종료된 회의 · 요약 생성 실패',
  'summary-not-requested': '종료된 회의 · 요약 생성 전',
  'summary-unformatted': '종료된 회의 · 양식이 맞지 않는 요약 글',
  'transcript-deleted': '종료된 회의 · 보관 기간이 지나 전사 원문 삭제',
  'new-user': '처음 로그인한 사용자 · 약관 동의 전 → 회원가입',
  unregistered: '이 Webex 회의가 MOA 에 등록되지 않음 → 프로젝트 목록 · 회의 연결 (A01)',
  'project-admin': '프로젝트 관리자(ADMIN) · 이름 변경만 가능',
  'project-member': '프로젝트 멤버(MEMBER) · 설정·멤버 삭제 불가',
  'no-projects': '프로젝트가 하나도 없음 (등록되지 않은 회의)',
  forbidden: '프로젝트 멤버가 아님 → 참여 요청 (보내고 6초 뒤 수락되어 회의로)',
  'join-pending': '프로젝트 멤버가 아님 · 참여 요청 수락 대기 중 (요청 취소)',
  'join-rejected': '프로젝트 멤버가 아님 · 이전 참여 요청이 거절됨',
  expired: '저장된 토큰이 만료됨 (U04 401)',
  'server-error': '서버 오류 (A03 500)',
  outside: 'Webex 밖에서 열림 (SDK 준비 실패)',
} as const;

export type FixtureScenario = keyof typeof FIXTURE_SCENARIOS;

/** 종료된 회의 시나리오 (B-14) */
export const ENDED_SCENARIOS: readonly FixtureScenario[] = [
  'ended',
  'summary-pending',
  'summary-failed',
  'summary-not-requested',
  'summary-unformatted',
  'transcript-deleted',
];

export const isEndedScenario = (s: FixtureScenario) => ENDED_SCENARIOS.includes(s);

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
