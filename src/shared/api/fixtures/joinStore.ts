/**
 * 가짜 참여 요청·알림 (B-16). 화면 속 이름은 디자인(design/embedded E-06, E-07)의 가짜 예시다.
 * 요청·취소·수락·거절·읽음은 탭이 열려 있는 동안 기억하고, 시나리오를 바꾸면 처음으로 돌아간다.
 */
import type { AppNotification, JoinRequest, JoinTarget, ProjectRole } from '@/shared/model';
import { fixtureProject } from './data';
import { readFixtureMeeting, updateFixtureMeeting } from './meetingStore';
import { projectState } from './projectStore';
import type { FixtureScenario } from './scenario';
import { readFixtureUser } from './userStore';

/** 프로젝트 멤버가 아닌 사용자의 시나리오 */
export const JOIN_SCENARIOS: readonly FixtureScenario[] = [
  'forbidden',
  'join-pending',
  'join-rejected',
];
export const isJoinScenario = (s: FixtureScenario) => JOIN_SCENARIOS.includes(s);

/** forbidden 시나리오에서 요청을 보내고 이만큼 지나면 소유자가 수락한 것으로 한다 */
export const AUTO_ACCEPT_MS = 6000;

interface JoinState {
  scenario: FixtureScenario;
  myRequest: JoinRequest | null;
  notifications: AppNotification[];
  nextId: number;
}

let state: JoinState | null = null;

const project = { projectId: fixtureProject.projectId, name: fixtureProject.name };
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

function myRole(scenario: FixtureScenario): ProjectRole | null {
  return (
    projectState(scenario).projects.find((p) => p.projectId === project.projectId)?.myRole ?? null
  );
}

function ownerNotifications(scenario: FixtureScenario): AppNotification[] {
  const role = myRole(scenario);
  const meeting = readFixtureMeeting(scenario);
  const summary: AppNotification = {
    notificationId: 'n-2',
    type: 'SUMMARY_READY',
    createdAt: '2026-11-19T07:12:00Z',
    readAt: '2026-11-19T07:30:00Z',
    project,
    meeting: { meetingId: 'a1000000-0000-4000-8000-000000000002', title: '2차 스프린트 회고' },
  };
  if (role !== 'OWNER' && role !== 'ADMIN') return role ? [summary] : [];
  return [
    {
      notificationId: 'n-3',
      type: 'JOIN_REQUESTED',
      createdAt: minutesAgo(4),
      readAt: null,
      project,
      meeting: { meetingId: meeting.meetingId, title: meeting.title },
      joinRequest: {
        joinRequestId: 'jr-31',
        projectId: project.projectId,
        meetingId: meeting.meetingId,
        requester: { userId: '1006', name: '이도현', email: 'dohyun.lee@company.com' },
        status: 'PENDING',
        requestedAt: minutesAgo(4),
      },
    },
    summary,
    {
      notificationId: 'n-1',
      type: 'JOIN_REQUESTED',
      createdAt: '2026-11-12T01:24:00Z',
      readAt: '2026-11-12T01:30:00Z',
      project,
      meeting: { meetingId: 'a1000000-0000-4000-8000-000000000003', title: 'PG사 연동 방식 검토' },
      joinRequest: {
        joinRequestId: 'jr-12',
        projectId: project.projectId,
        meetingId: 'a1000000-0000-4000-8000-000000000003',
        requester: { userId: '1002', name: '박민준', email: 'minjun.park@company.com' },
        status: 'ACCEPTED',
        requestedAt: '2026-11-12T01:20:00Z',
        resolvedAt: '2026-11-12T01:24:00Z',
      },
    },
  ];
}

function requestOf(
  scenario: FixtureScenario,
  status: JoinRequest['status'],
  at: string,
): JoinRequest {
  const me = readFixtureUser(scenario);
  return {
    joinRequestId: 'jr-mine',
    projectId: project.projectId,
    meetingId: readFixtureMeeting(scenario).meetingId,
    requester: { userId: me.userId, name: me.name, nickname: me.nickname, email: me.email },
    status,
    requestedAt: at,
    resolvedAt: status === 'PENDING' ? null : at,
  };
}

function joinState(scenario: FixtureScenario): JoinState {
  if (state && state.scenario === scenario) return state;
  let myRequest: JoinRequest | null = null;
  if (scenario === 'join-pending') myRequest = requestOf(scenario, 'PENDING', minutesAgo(3));
  if (scenario === 'join-rejected') myRequest = requestOf(scenario, 'REJECTED', minutesAgo(20));
  state = {
    scenario,
    myRequest,
    notifications:
      isJoinScenario(scenario) || scenario === 'no-projects' ? [] : ownerNotifications(scenario),
    nextId: 100,
  };
  return state;
}

/** 지금 Webex 회의의 프로젝트 멤버인가. 참여 요청 시나리오는 수락된 뒤부터 멤버다 */
export function isMemberNow(scenario: FixtureScenario) {
  if (!isJoinScenario(scenario)) return true;
  return joinState(scenario).myRequest?.status === 'ACCEPTED';
}

function accept(scenario: FixtureScenario, request: JoinRequest) {
  const s = joinState(scenario);
  request.status = 'ACCEPTED';
  request.resolvedAt = new Date().toISOString();
  if (request.joinRequestId === s.myRequest?.joinRequestId) {
    // 새 멤버는 아직 이 회의의 음성 수집에 동의하지 않았다 (B-11 동의 화면)
    updateFixtureMeeting(scenario, { myRole: 'PARTICIPANT', myConsent: 'PENDING' });
    s.nextId += 1;
    s.notifications.unshift({
      notificationId: `n-${s.nextId}`,
      type: 'JOIN_REQUEST_RESOLVED',
      createdAt: request.resolvedAt,
      readAt: null,
      project,
      meeting: { meetingId: request.meetingId, title: readFixtureMeeting(scenario).title },
      joinRequest: { ...request },
    });
  } else {
    const members = projectState(scenario).members.get(request.projectId) ?? [];
    if (!members.some((m) => m.userId === request.requester.userId)) {
      members.push({
        projectId: request.projectId,
        userId: request.requester.userId,
        nickname: request.requester.name ?? null,
        role: 'MEMBER',
      });
    }
  }
}

/** 참여 요청 화면 정보. forbidden 시나리오는 요청하고 AUTO_ACCEPT_MS 가 지나면 수락된다 */
export function readJoinTarget(scenario: FixtureScenario, now = Date.now()): JoinTarget {
  const s = joinState(scenario);
  const r = s.myRequest;
  if (
    scenario === 'forbidden' &&
    r?.status === 'PENDING' &&
    now - Date.parse(r.requestedAt) >= AUTO_ACCEPT_MS
  ) {
    accept(scenario, r);
  }
  const meeting = readFixtureMeeting(scenario);
  return {
    project,
    owner: { userId: '1002', nickname: '박민준' },
    meeting: {
      meetingId: meeting.meetingId,
      title: meeting.title,
      meetingStatus: meeting.meetingStatus,
    },
    myRequest: s.myRequest ? { ...s.myRequest } : null,
  };
}

export function sendJoinRequest(scenario: FixtureScenario): JoinRequest | 'exists' {
  const s = joinState(scenario);
  if (s.myRequest?.status === 'PENDING') return 'exists';
  s.myRequest = requestOf(scenario, 'PENDING', new Date().toISOString());
  return { ...s.myRequest };
}

export function cancelMyJoinRequest(
  scenario: FixtureScenario,
  id: string,
): 'ok' | 'not-found' | 'resolved' {
  const s = joinState(scenario);
  if (!s.myRequest || s.myRequest.joinRequestId !== id) return 'not-found';
  if (s.myRequest.status !== 'PENDING') return 'resolved';
  s.myRequest = { ...s.myRequest, status: 'CANCELED', resolvedAt: new Date().toISOString() };
  return 'ok';
}

/** 소유자·관리자의 수락·거절 */
export function resolveJoinRequest(
  scenario: FixtureScenario,
  id: string,
  decision: 'ACCEPTED' | 'REJECTED',
): JoinRequest | 'not-found' | 'forbidden' | 'resolved' {
  const n = joinState(scenario).notifications.find(
    (x) => x.type === 'JOIN_REQUESTED' && x.joinRequest?.joinRequestId === id,
  );
  const request = n?.joinRequest;
  if (!request) return 'not-found';
  const role = myRole(scenario);
  if (role !== 'OWNER' && role !== 'ADMIN') return 'forbidden';
  if (request.status !== 'PENDING') return 'resolved';
  if (decision === 'ACCEPTED') accept(scenario, request);
  else {
    request.status = 'REJECTED';
    request.resolvedAt = new Date().toISOString();
  }
  return { ...request };
}

/** 한 프로젝트의 처리 대기 참여 요청. 알림과 같은 요청 객체를 보므로 어느 화면에서 처리해도 같이 바뀐다 */
export function pendingProjectJoinRequests(
  scenario: FixtureScenario,
  projectId: string,
): JoinRequest[] | 'forbidden' {
  const role = myRole(scenario);
  if (role !== 'OWNER' && role !== 'ADMIN') return 'forbidden';
  return joinState(scenario)
    .notifications.filter(
      (n) =>
        n.type === 'JOIN_REQUESTED' &&
        n.joinRequest?.status === 'PENDING' &&
        n.joinRequest.projectId === projectId,
    )
    .map((n) => ({ ...n.joinRequest!, requester: { ...n.joinRequest!.requester } }));
}

export function fixtureNotifications(scenario: FixtureScenario): AppNotification[] {
  return joinState(scenario).notifications.map((n) => ({
    ...n,
    joinRequest: n.joinRequest ? { ...n.joinRequest } : n.joinRequest,
  }));
}

export function unreadCount(scenario: FixtureScenario) {
  return joinState(scenario).notifications.filter((n) => !n.readAt).length;
}

export function markAllRead(scenario: FixtureScenario) {
  const at = new Date().toISOString();
  for (const n of joinState(scenario).notifications) n.readAt ??= at;
}
