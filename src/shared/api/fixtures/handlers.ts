import type { FixtureScenario } from './scenario';
import { FIXTURE_LOGIN_TICKET, fixtureMeeting, fixtureUser } from './data';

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
        case 'ended':
          return {
            status: 200,
            body: {
              ...fixtureMeeting,
              meetingStatus: 'ENDED',
              agentStatus: 'DISCONNECTED',
              endedAt: '2026-11-26T06:10:00Z',
            },
          };
        default:
          return { status: 200, body: fixtureMeeting };
      }
    },
  },
];
