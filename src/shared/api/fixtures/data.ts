import type { Meeting, User } from '@/shared/model';

/** 화면 속 사람·회의는 디자인(design/embedded)의 가짜 예시다. */
export const fixtureUser: User = {
  userId: '1001',
  name: '김지훈',
  nickname: null,
  email: 'jihoon.kim@company.com',
  authProvider: 'WEBEX',
  createdAt: '2026-10-27T01:00:00Z',
};

export const fixtureMeeting: Meeting = {
  meetingId: '8b0f7a52-3c1e-4d6a-9f21-5e7c2b9d4a10',
  projectId: '2001',
  webexMeetingId: '0f3c1d2e4b5a69788796a5b4c3d2e1f0',
  title: '3차 스프린트 계획 회의',
  meetingStatus: 'ACTIVE',
  agentStatus: 'CONNECTED',
  startedAt: '2026-11-26T05:00:00Z',
  endedAt: null,
  rawTranscriptDeleteAt: null,
};

export const FIXTURE_LOGIN_TICKET = 'dev-fixture-login-ticket';
