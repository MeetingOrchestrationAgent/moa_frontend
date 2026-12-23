/**
 * 가짜 프로젝트·멤버·회의 목록 (B-15). 화면 속 이름은 디자인(design/embedded E-02)의 가짜 예시다.
 * 만들기·이름 변경·삭제·멤버 삭제·회의 연결은 탭이 열려 있는 동안 기억하고, 시나리오를 바꾸면 처음으로 돌아간다.
 */
import type { Meeting, MeetingDetail, Member, Project, ProjectRole } from '@/shared/model';
import { fixtureMeetingDetail, fixtureProject } from './data';
import { readFixtureMeeting, updateFixtureMeeting } from './meetingStore';
import type { FixtureScenario } from './scenario';

/** 로그인 사용자 김지훈 */
export const ME = '1001';

const PEOPLE: [userId: string, nickname: string][] = [
  [ME, '김지훈'],
  ['1005', '이서연'],
  ['1002', '박민준'],
  ['1004', '정하은'],
  ['1003', '최도윤'],
];

interface ProjectState {
  scenario: FixtureScenario;
  projects: Project[];
  members: Map<string, Member[]>;
  meetings: Map<string, Meeting[]>;
  /** 지금 Webex 회의(A03)가 등록됐는지 */
  registered: boolean;
  nextProjectId: number;
}

let state: ProjectState | null = null;

function myRoleIn(scenario: FixtureScenario): ProjectRole {
  if (scenario === 'project-admin') return 'ADMIN';
  if (scenario === 'project-member') return 'MEMBER';
  return 'OWNER';
}

function membersOf(projectId: string, myRole: ProjectRole): Member[] {
  return PEOPLE.map(([userId, nickname]) => ({
    projectId,
    userId,
    nickname,
    role:
      userId === ME
        ? myRole
        : // 내가 소유자가 아니면 박민준이 소유자
          userId === '1002' && myRole !== 'OWNER'
          ? 'OWNER'
          : 'MEMBER',
  }));
}

const ended = (
  id: string,
  projectId: string,
  title: string,
  startedAt: string,
  minutes: number,
) => ({
  meetingId: id,
  projectId,
  webexMeetingId: `fixture-webex-${id.slice(-4)}`,
  title,
  meetingStatus: 'COMPLETED' as const,
  agentStatus: 'DISCONNECTED' as const,
  startedAt,
  endedAt: new Date(Date.parse(startedAt) + minutes * 60_000).toISOString(),
  rawTranscriptDeleteAt: null,
});

const mid = (n: number) => `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** 지금 Webex 회의(3차 스프린트 계획 회의)를 뺀 회의들 */
function otherMeetings(): Map<string, Meeting[]> {
  const p = fixtureProject.projectId;
  return new Map([
    [
      p,
      [
        {
          meetingId: mid(4),
          projectId: p,
          webexMeetingId: 'fixture-webex-0004',
          title: '4차 스프린트 계획 회의',
          meetingStatus: 'REGISTERED',
          agentStatus: 'DISCONNECTED',
          startedAt: null,
          endedAt: null,
          rawTranscriptDeleteAt: null,
        },
        ended(mid(2), p, '2차 스프린트 회고', '2026-11-19T06:00:00Z', 50),
        ended(mid(3), p, 'PG사 연동 방식 검토', '2026-11-12T01:30:00Z', 60),
        ended(mid(5), p, '정산 배치 분리 설계', '2026-11-05T07:00:00Z', 45),
        ended(mid(1), p, '프로젝트 킥오프', '2026-10-29T05:00:00Z', 70),
      ],
    ],
    [
      '2002',
      [
        ended(mid(21), '2002', '홈 화면 개편 리뷰', '2026-11-24T02:00:00Z', 40),
        ended(mid(22), '2002', '앱스토어 심사 대응', '2026-11-17T08:00:00Z', 30),
      ],
    ],
    ['2003', []],
  ]);
}

export function projectState(scenario: FixtureScenario): ProjectState {
  if (state && state.scenario === scenario) return state;
  const myRole = myRoleIn(scenario);
  const projects: Project[] =
    scenario === 'no-projects'
      ? []
      : [
          { ...fixtureProject, myRole },
          {
            projectId: '2002',
            name: '모바일 앱 v3 출시',
            createdAt: '2026-11-03T01:00:00Z',
            endedAt: null,
            myRole: 'MEMBER',
          },
          {
            projectId: '2003',
            name: '사내 데이터 플랫폼 이관',
            createdAt: '2026-11-10T01:00:00Z',
            endedAt: null,
            myRole: 'ADMIN',
          },
        ];
  state = {
    scenario,
    projects,
    members: new Map(projects.map((p) => [p.projectId, membersOf(p.projectId, p.myRole)])),
    meetings: otherMeetings(),
    registered: scenario !== 'unregistered' && scenario !== 'no-projects',
    nextProjectId: 2100,
  };
  return state;
}

export function findProject(scenario: FixtureScenario, projectId: string) {
  return projectState(scenario).projects.find((p) => p.projectId === projectId) ?? null;
}

/** A10. 지금 Webex 회의가 등록돼 있으면 그 프로젝트 목록에 넣는다 */
export function projectMeetings(scenario: FixtureScenario, projectId: string): Meeting[] {
  const s = projectState(scenario);
  const list = [...(s.meetings.get(projectId) ?? [])];
  const current = readFixtureMeeting(scenario);
  if (s.registered && current.projectId === projectId) list.unshift(toMeeting(current));
  return list;
}

/** A02. 지금 Webex 회의가 아니면 목록의 회의를 종료된 회의 상세로 돌려준다 */
export function fixtureMeetingById(
  scenario: FixtureScenario,
  meetingId: string,
): MeetingDetail | null {
  const current = readFixtureMeeting(scenario);
  if (meetingId === current.meetingId) return projectState(scenario).registered ? current : null;
  for (const list of projectState(scenario).meetings.values()) {
    const m = list.find((x) => x.meetingId === meetingId);
    if (m) {
      const base = fixtureMeetingDetail('ended');
      return {
        ...base,
        ...m,
        collectionStatus: 'STOPPED',
        // 아직 시작하지 않은 회의는 종료된 회의처럼 보이지 않게 한다
        ...(m.meetingStatus === 'REGISTERED' ? { endedAt: null, startedAt: null } : {}),
      };
    }
  }
  return null;
}

export function isCurrentMeeting(scenario: FixtureScenario, meetingId: string) {
  return meetingId === readFixtureMeeting(scenario).meetingId;
}

export function isRegistered(scenario: FixtureScenario) {
  return projectState(scenario).registered;
}

export function toMeeting(d: MeetingDetail): Meeting {
  return {
    meetingId: d.meetingId,
    projectId: d.projectId,
    webexMeetingId: d.webexMeetingId,
    title: d.title,
    meetingStatus: d.meetingStatus,
    agentStatus: d.agentStatus,
    startedAt: d.startedAt,
    endedAt: d.endedAt,
    rawTranscriptDeleteAt: d.rawTranscriptDeleteAt,
  };
}

// ---------- 바꾸기 ----------

export function addProject(scenario: FixtureScenario, name: string): Project {
  const s = projectState(scenario);
  const project: Project = {
    projectId: String(s.nextProjectId++),
    name,
    createdAt: new Date().toISOString(),
    endedAt: null,
    myRole: 'OWNER',
  };
  s.projects.unshift(project);
  s.members.set(project.projectId, [
    { projectId: project.projectId, userId: ME, nickname: '김지훈', role: 'OWNER' },
  ]);
  s.meetings.set(project.projectId, []);
  return project;
}

export function patchProject(scenario: FixtureScenario, projectId: string, name: string) {
  const p = findProject(scenario, projectId)!;
  p.name = name;
  return p;
}

export function dropProject(scenario: FixtureScenario, projectId: string) {
  const s = projectState(scenario);
  s.projects = s.projects.filter((p) => p.projectId !== projectId);
  s.members.delete(projectId);
  s.meetings.delete(projectId);
  if (readFixtureMeeting(scenario).projectId === projectId) s.registered = false;
}

export function dropMember(scenario: FixtureScenario, projectId: string, userId: string) {
  const s = projectState(scenario);
  s.members.set(
    projectId,
    (s.members.get(projectId) ?? []).filter((m) => m.userId !== userId),
  );
}

/** A01. 지금 Webex 회의를 프로젝트에 등록한다. 등록한 사람이 회의 관리자(HOST)가 된다 */
export function registerCurrentMeeting(
  scenario: FixtureScenario,
  projectId: string,
  title: string,
): Meeting {
  const s = projectState(scenario);
  s.registered = true;
  const detail = updateFixtureMeeting(scenario, {
    projectId,
    title,
    meetingStatus: 'REGISTERED',
    agentStatus: 'DISCONNECTED',
    collectionStatus: 'STOPPED',
    myRole: 'HOST',
    myConsent: 'PENDING',
    consentSatisfied: false,
    startedAt: null,
    endedAt: null,
  });
  return toMeeting(detail);
}
