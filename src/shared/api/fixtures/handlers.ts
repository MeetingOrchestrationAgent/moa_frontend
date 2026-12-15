import type { FixtureScenario } from './scenario';
import type { MeetingDetail } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { FIXTURE_LOGIN_TICKET, fixtureProject } from './data';
import { fixtureParticipants } from './liveData';
import { cancel, createInteraction, live, startAgentJoin } from './liveStore';
import { readFixtureMeeting, updateFixtureMeeting } from './meetingStore';
import { agreeFixtureTerms, readFixtureUser } from './userStore';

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
          user: readFixtureUser(req.scenario),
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
      return requireAuth(req) ?? { status: 200, body: readFixtureUser(req.scenario) };
    },
  },
  // 약관 동의 저장 — 명세에 없어 이슈 #15 에서 정한 구조
  {
    method: 'POST',
    path: '/v1/users/me/agreements',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (b.serviceTerms !== true || b.privacy !== true || b.voiceCollection !== true) {
        return error(400, 'REQUIRED_AGREEMENT_MISSING', '필수 항목에 모두 동의해야 합니다.');
      }
      return { status: 200, body: agreeFixtureTerms(req.scenario) };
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
  // A04. AI 입장. 처리 중이면 202, 이미 연결됐으면 200
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/agent/join',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const m = readFixtureMeeting(req.scenario);
      if (m.myRole !== 'HOST') {
        return error(403, 'FORBIDDEN', '회의 관리자만 AI 를 입장시킬 수 있습니다.');
      }
      if (m.meetingStatus === 'ENDED') {
        return error(409, 'MEETING_ALREADY_ENDED', '종료된 회의입니다.');
      }
      if (m.agentStatus === 'CONNECTED') {
        return { status: 200, body: { meetingId: m.meetingId, agentStatus: 'CONNECTED' } };
      }
      startAgentJoin();
      return { status: 202, body: { meetingId: m.meetingId, agentStatus: 'CONNECTING' } };
    },
  },
  // A07. 참여자 목록
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId/participants',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const m = readFixtureMeeting(req.scenario);
      // 로그인 사용자의 회의 역할은 시나리오를 따른다
      const items = fixtureParticipants.map((p) =>
        p.participantId === m.myParticipantId ? { ...p, role: m.myRole } : p,
      );
      return { status: 200, body: { items, nextCursor: null } };
    },
  },
  // A11. 실시간 이벤트 티켓
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/events-ticket',
    respond: (req) =>
      requireAuth(req) ?? {
        status: 201,
        body: {
          ticket: `fixture-ticket-${Date.now()}`,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      },
  },
  // A12. 질문 접수
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/interactions',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const key = req.headers.get('Idempotency-Key');
      if (!key) return error(400, 'INVALID_REQUEST', 'Idempotency-Key 헤더가 필요합니다.');
      const s = live(req.scenario);
      const m = readFixtureMeeting(req.scenario);
      const accepted = (i: { interactionId: string }) => {
        const x = s.interactions.find((y) => y.interactionId === i.interactionId)!;
        return {
          status: 202,
          body: {
            interactionId: x.interactionId,
            meetingId: x.meetingId,
            channel: x.channel,
            invocationType: x.invocationType,
            status: x.status,
          },
        };
      };
      const same = s.idempotency.get(key);
      if (same) return accepted({ interactionId: same });
      const body = req.body as { channel?: string; questionText?: string } | undefined;
      // 종료된 회의는 채팅만 받는다 (이슈 #17 결정. 명세는 종료 후 새 질문을 막는다)
      if (m.meetingStatus === 'ENDED' && body?.channel !== 'CHAT') {
        return error(409, 'MEETING_ALREADY_ENDED', '회의가 종료되어 음성 호출은 쓸 수 없습니다.');
      }
      if (m.activeInteraction && !isInteractionFinished(m.activeInteraction.status)) {
        return error(409, 'INTERACTION_IN_PROGRESS', '다른 질문에 답하는 중입니다.');
      }
      if (body?.channel === 'CHAT') {
        if (!body.questionText?.trim()) {
          return error(400, 'INVALID_REQUEST', '질문을 입력해 주세요.');
        }
      } else if (body?.channel === 'VOICE') {
        if (m.agentStatus !== 'CONNECTED') {
          return error(409, 'AGENT_NOT_CONNECTED', 'AI 가 회의에 연결된 뒤 호출할 수 있습니다.');
        }
        if (m.collectionStatus !== 'COLLECTING') {
          return error(409, 'CONSENT_REQUIRED', '음성을 수집하는 중에만 AI 를 호출할 수 있습니다.');
        }
      } else {
        return error(400, 'INVALID_REQUEST', 'channel 값이 올바르지 않습니다.');
      }
      const created = createInteraction(
        body.channel,
        body.channel === 'CHAT' ? body.questionText!.trim() : null,
        m.myParticipantId,
      );
      s.idempotency.set(key, created.interactionId);
      return accepted(created);
    },
  },
  // A13. 질문 중단
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/interactions/:interactionId/cancel',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const s = live(req.scenario);
      const m = readFixtureMeeting(req.scenario);
      const i = s.interactions.find((x) => x.interactionId === req.params.interactionId);
      if (!i) return error(404, 'INTERACTION_NOT_FOUND', '질문을 찾을 수 없습니다.');
      if (i.askedByParticipantId !== m.myParticipantId && m.myRole !== 'HOST') {
        return error(403, 'FORBIDDEN', '질문한 사람이나 회의 관리자만 중단할 수 있습니다.');
      }
      if (i.status === 'CANCELED' || i.status === 'CANCELING') {
        return { status: 200, body: { interactionId: i.interactionId, status: i.status } };
      }
      if (isInteractionFinished(i.status)) {
        // 명세: 종료된 답변은 409. 오류 코드는 명세에 없어 임시 이름
        return error(409, 'INTERACTION_ALREADY_FINISHED', '이미 끝난 답변입니다.');
      }
      return {
        status: 202,
        body: { interactionId: i.interactionId, status: cancel(i.interactionId) },
      };
    },
  },
  // A14. 문답 목록. 순서는 명세에 없어 화면이 interactionId 로 정렬한다
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId/interactions',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const items = live(req.scenario).interactions.map((i) => {
        const rest: Partial<typeof i> = { ...i };
        delete rest.evidence;
        return rest;
      });
      return { status: 200, body: { items: items.reverse(), nextCursor: null } };
    },
  },
  // A15. 문답 상세 + 근거
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId/interactions/:interactionId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const i = live(req.scenario).interactions.find(
        (x) => x.interactionId === req.params.interactionId,
      );
      if (!i) return error(404, 'INTERACTION_NOT_FOUND', '질문을 찾을 수 없습니다.');
      return { status: 200, body: { ...i, evidence: [...i.evidence] } };
    },
  },
  // A16. 확정 전사 (seq > afterSeq)
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId/transcripts',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (req.scenario === 'transcript-deleted') {
        return error(410, 'TRANSCRIPT_DELETED', '보관 기간이 지나 전사 원문이 삭제되었습니다.');
      }
      const after = Number(req.query.get('afterSeq') ?? 0);
      const size = Number(req.query.get('size') ?? 100);
      const rest = live(req.scenario).transcripts.filter((t) => t.seq > after);
      const items = rest.slice(0, size);
      return {
        status: 200,
        body: { items, nextAfterSeq: rest.length > size ? items.at(-1)!.seq : null },
      };
    },
  },
  // A17. 요약 상태와 최신 요약
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId/summary',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      return { status: 200, body: live(req.scenario).summary };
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
        return error(409, 'MEETING_ALREADY_ENDED', '종료된 회의입니다.');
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
          return error(409, 'CONSENT_REQUIRED', '모든 참석자가 동의해야 수집할 수 있습니다.');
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
