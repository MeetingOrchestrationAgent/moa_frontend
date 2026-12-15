import type { FixtureScenario } from './scenario';
import type { MeetingDetail } from '@/shared/model';
import { FIXTURE_LOGIN_TICKET, fixtureProject, fixtureUser } from './data';
import { readFixtureMeeting, updateFixtureMeeting } from './meetingStore';

export interface FixtureRequest {
  params: Record<string, string>;
  query: URLSearchParams;
  headers: Headers;
  body: unknown;
  scenario: FixtureScenario;
}

export interface FixtureResponse {
  status: number;
  body?: unknown;
}

export interface FixtureHandler {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** 기본 경로(/api) 뒤의 경로. :name 은 경로 변수 */
  path: string;
  respond: (req: FixtureRequest) => FixtureResponse;
}

let requestSeq = 0;
function error(status: number, code: string, message: string): FixtureResponse {
  requestSeq += 1;
  return { status, body: { code, message, requestId: `fixture-${requestSeq}` } };
}

function requireAuth(req: FixtureRequest): FixtureResponse | null {
  if (!req.headers.get('Authorization')) return error(401, 'UNAUTHORIZED', '로그인이 필요합니다.');
  return null;
}

export const fixtureHandlers: FixtureHandler[] = [
  // U03. 일회용 loginTicket → MOA 토큰
  {
    method: 'POST',
    path: '/v1/auth/token',
    respond: (req) => {
      const ticket = (req.body as { loginTicket?: string } | undefined)?.loginTicket;
      if (ticket !== FIXTURE_LOGIN_TICKET) {
        return error(
          401,
          'INVALID_LOGIN_TICKET',
          '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.',
        );
      }
      return {
        status: 200,
        body: {
          accessToken: 'dev-fixture-access-token',
          tokenType: 'Bearer',
          expiresIn: 60 * 60,
          user: fixtureUser,
        },
      };
    },
  },
  // U04. 로그인 사용자
  {
    method: 'GET',
    path: '/v1/users/me',
    respond: (req) => {
      if (req.scenario === 'expired') {
        return error(401, 'TOKEN_EXPIRED', '로그인이 만료되었습니다.');
      }
      return requireAuth(req) ?? { status: 200, body: fixtureUser };
    },
  },
  // A03. Webex 회의로 MOA 회의 찾기 — 명세 표에 없음 (src/shared/api/endpoints/meetings.ts TODO)
  {
    method: 'GET',
    path: '/v1/meetings/by-webex',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      switch (req.scenario) {
        case 'unregistered':
          return error(
            404,
            'MEETING_NOT_FOUND',
            '이 회의는 아직 MOA 프로젝트에 연결되지 않았습니다.',
          );
        case 'forbidden':
          return error(403, 'FORBIDDEN', '이 회의의 프로젝트 멤버가 아닙니다.');
        case 'server-error':
          return error(500, 'INTERNAL_ERROR', '서버에서 요청을 처리하지 못했습니다.');
        default:
          return { status: 200, body: toMeeting(readFixtureMeeting(req.scenario)) };
      }
    },
  },
  // A02. 회의 상세
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (req.scenario === 'forbidden') {
        return error(403, 'FORBIDDEN', '이 회의의 프로젝트 멤버가 아닙니다.');
      }
      if (req.scenario === 'server-error') {
        return error(500, 'INTERNAL_ERROR', '서버에서 요청을 처리하지 못했습니다.');
      }
      const detail = readFixtureMeeting(req.scenario);
      if (req.params.meetingId !== detail.meetingId) {
        return error(404, 'MEETING_NOT_FOUND', '회의를 찾을 수 없습니다.');
      }
      return { status: 200, body: detail };
    },
  },
  // P03. 프로젝트 상세
  {
    method: 'GET',
    path: '/v1/projects/:projectId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (req.params.projectId !== fixtureProject.projectId) {
        return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      }
      return { status: 200, body: fixtureProject };
    },
  },
  // A05. 음성 수집 동의 — 명세 표에 없어 이슈 #11 에서 정한 구조
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/consent',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const decision = (req.body as { decision?: string } | undefined)?.decision;
      const now = readFixtureMeeting(req.scenario);
      if (now.meetingStatus === 'ENDED') {
        return error(409, 'MEETING_ENDED', '종료된 회의입니다.');
      }
      let next: MeetingDetail;
      if (decision === 'ACCEPTED') {
        // 내가 마지막 미동의자였다고 본다. 수집 재개는 회의 관리자가 한다 (명세 A05–A06 정책)
        next = updateFixtureMeeting(req.scenario, {
          myConsent: 'ACCEPTED',
          consentSatisfied: true,
        });
      } else if (decision === 'DECLINED' || decision === 'REVOKED') {
        next = updateFixtureMeeting(req.scenario, {
          myConsent: decision,
          consentSatisfied: false,
          collectionStatus: now.collectionStatus === 'STOPPED' ? 'STOPPED' : 'WAITING_CONSENT',
        });
      } else {
        return error(400, 'INVALID_REQUEST', 'decision 값이 올바르지 않습니다.');
      }
      return {
        status: 200,
        body: {
          myConsent: next.myConsent,
          collectionStatus: next.collectionStatus,
          consentSatisfied: next.consentSatisfied,
        },
      };
    },
  },
  // A06. 수집 시작·일시중지·재개 — 명세 표에 없어 이슈 #11 에서 정한 구조
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/collection',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const action = (req.body as { action?: string } | undefined)?.action;
      const now = readFixtureMeeting(req.scenario);
      if (now.myRole !== 'HOST') {
        return error(403, 'FORBIDDEN', '회의 관리자만 수집을 제어할 수 있습니다.');
      }
      if (action === 'PAUSE') {
        if (now.collectionStatus !== 'COLLECTING') {
          return error(409, 'INVALID_COLLECTION_STATE', '수집 중일 때만 일시중지할 수 있습니다.');
        }
        const next = updateFixtureMeeting(req.scenario, { collectionStatus: 'PAUSED' });
        return { status: 200, body: collectionBody(next) };
      }
      if (action === 'START' || action === 'RESUME') {
        if (now.agentStatus !== 'CONNECTED') {
          return error(409, 'AGENT_NOT_CONNECTED', 'AI 가 회의에 연결된 뒤 시작할 수 있습니다.');
        }
        if (!now.consentSatisfied) {
          return error(409, 'CONSENT_NOT_SATISFIED', '모든 참석자가 동의해야 수집할 수 있습니다.');
        }
        const next = updateFixtureMeeting(req.scenario, { collectionStatus: 'COLLECTING' });
        return { status: 200, body: collectionBody(next) };
      }
      return error(400, 'INVALID_REQUEST', 'action 값이 올바르지 않습니다.');
    },
  },
];

function toMeeting(d: MeetingDetail) {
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

function collectionBody(d: MeetingDetail) {
  return { collectionStatus: d.collectionStatus, consentSatisfied: d.consentSatisfied };
}
