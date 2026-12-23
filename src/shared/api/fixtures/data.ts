import type { Meeting, MeetingDetail, Project, User } from '@/shared/model';
import { isEndedScenario, type FixtureScenario } from './scenario';

/** 화면 속 사람·회의는 디자인(design/embedded)의 가짜 예시다. */
export const fixtureUser: User = {
  userId: '1001',
  name: '김지훈',
  nickname: null,
  email: 'jihoon.kim@company.com',
  authProvider: 'WEBEX',
  createdAt: '2026-10-27T01:00:00Z',
  termsAgreedAt: '2026-10-27T01:00:00Z',
};

export const fixtureProject: Project = {
  projectId: '2001',
  name: '결제 시스템 리뉴얼',
  createdAt: '2026-10-27T01:00:00Z',
  endedAt: null,
  myRole: 'OWNER',
};

/** 진행 중 회의. 시작 시각은 지금으로부터 35분 전으로 잡아 경과 시간이 디자인과 비슷하게 보이게 한다 */
export const fixtureMeeting: Meeting = {
  meetingId: '8b0f7a52-3c1e-4d6a-9f21-5e7c2b9d4a10',
  projectId: fixtureProject.projectId,
  webexMeetingId: '0f3c1d2e4b5a69788796a5b4c3d2e1f0',
  title: '3차 스프린트 계획 회의',
  meetingStatus: 'IN_PROGRESS',
  agentStatus: 'CONNECTED',
  startedAt: '2026-11-26T05:00:00Z',
  endedAt: null,
  rawTranscriptDeleteAt: null,
};

export const FIXTURE_LOGIN_TICKET = 'dev-fixture-login-ticket';

const base: MeetingDetail = {
  ...fixtureMeeting,
  myParticipantId: '3001',
  myRole: 'ATTENDEE',
  collectionStatus: 'COLLECTING',
  myConsent: 'ACCEPTED',
  consentSatisfied: true,
  activeInteraction: null,
  lastEventSequence: '0',
};

/** 시나리오별 A02 초기 상태 */
export function fixtureMeetingDetail(scenario: FixtureScenario, now = Date.now()): MeetingDetail {
  const startedAt = new Date(now - (35 * 60 + 2) * 1000).toISOString();
  const d: MeetingDetail = { ...base, startedAt };
  if (isEndedScenario(scenario)) {
    return {
      ...d,
      meetingStatus: 'COMPLETED',
      agentStatus: 'DISCONNECTED',
      collectionStatus: 'STOPPED',
      startedAt: '2026-11-26T05:00:00Z',
      endedAt: '2026-11-26T06:10:00Z',
      rawTranscriptDeleteAt: '2026-12-26T06:10:00Z',
    };
  }
  switch (scenario) {
    case 'host':
      return { ...d, myRole: 'HOST', collectionStatus: 'STOPPED' };
    case 'consent-pending':
      return {
        ...d,
        myConsent: 'PENDING',
        collectionStatus: 'WAITING_CONSENT',
        consentSatisfied: false,
      };
    case 'waiting-others':
      return { ...d, myRole: 'HOST', collectionStatus: 'WAITING_CONSENT', consentSatisfied: false };
    case 'paused':
      return { ...d, myRole: 'HOST', collectionStatus: 'PAUSED' };
    case 'agent-lobby':
      return { ...d, myRole: 'HOST', agentStatus: 'LOBBY', collectionStatus: 'STOPPED' };
    case 'agent-disconnected':
      return { ...d, myRole: 'HOST', agentStatus: 'DISCONNECTED', collectionStatus: 'STOPPED' };
    case 'answering':
      return { ...d, activeInteraction: { interactionId: '502', status: 'GENERATING' } };
    case 'agent-failed':
      return { ...d, agentStatus: 'FAILED', collectionStatus: 'STOPPED' };
    default:
      return d;
  }
}
