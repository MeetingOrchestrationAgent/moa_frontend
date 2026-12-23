const embeddedRoot = '/embedded/webex';
const enc = encodeURIComponent;

/** 라우트 경로 상수. 임베디드 화면 코드(E-xx)는 design/embedded/README.md 기준. */
export const paths = {
  home: '/',
  /** 로그인 콜백이 돌아오는 React 경로 (#status=LOGIN|SIGNUP&ticket=...) */
  authComplete: '/auth/complete',
  /** 회의 초대 링크. moa_backend I01 이 `{프론트 주소}/join/{code}` 로 만든다 */
  invite: (code: string) => `/join/${enc(code)}`,
  embeddedWebex: embeddedRoot,
  /** 개발 모드 전용 PoC 진단 화면 */
  embeddedWebexDebug: `${embeddedRoot}/debug`,

  embedded: {
    /** 진입: 회의 정보 → 로그인 확인 → 현재 회의 조회 후 아래 화면으로 보낸다 (B-10) */
    entry: embeddedRoot,
    /** E-01 MOA 시작하기 */
    login: `${embeddedRoot}/login`,
    /** E-01a 약관 동의 (B-13) */
    signupConsent: `${embeddedRoot}/signup/consent`,
    /** E-01b 회원가입 완료 (B-13) */
    signupDone: `${embeddedRoot}/signup/done`,
    /** E-02 프로젝트 목록 (B-15) */
    projects: `${embeddedRoot}/projects`,
    /** E-02b 프로젝트 상세 (B-15) */
    project: (projectId: string) => `${embeddedRoot}/projects/${enc(projectId)}`,
    /** E-02c 프로젝트 멤버 (B-15) */
    projectMembers: (projectId: string) => `${embeddedRoot}/projects/${enc(projectId)}/members`,
    /** E-02d 프로젝트 설정, E-02e 삭제 확인은 이 화면의 대화상자 (B-15) */
    projectSettings: (projectId: string) => `${embeddedRoot}/projects/${enc(projectId)}/settings`,
    /** E-03 AI 채팅 (B-12), 종료 후 E-05a (B-14) */
    meetingChat: (meetingId: string) => `${embeddedRoot}/meetings/${enc(meetingId)}/chat`,
    /** E-04 실시간 전사 (B-12), 종료 후 전체 전사 기록 */
    meetingTranscript: (meetingId: string) =>
      `${embeddedRoot}/meetings/${enc(meetingId)}/transcript`,
    /** E-05 회의 요약 (B-14) */
    meetingSummary: (meetingId: string) => `${embeddedRoot}/meetings/${enc(meetingId)}/summary`,
    /** E-06 참여 요청, E-06a 요청 완료 (B-16). 멤버가 아니라 프로젝트 ID 를 모르므로 지금 Webex 회의로 찾는다 */
    join: `${embeddedRoot}/join`,
    /** E-07 알림 (B-16) */
    notifications: `${embeddedRoot}/notifications`,
    /** 개발 모드 전용 공통 컴포넌트 견본 */
    devUi: `${embeddedRoot}/dev/ui`,
  },
} as const;
