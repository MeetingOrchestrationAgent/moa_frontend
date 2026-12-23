import type { FixtureScenario } from './scenario';
import type { MeetingDetail, User } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { compareTranscriptChronology } from '@/shared/model/transcript';
import { FIXTURE_LOGIN_TICKET } from './data';
import { endedInteractions, endedTranscripts, readySummary, SUMMARY_TEXT } from './endedData';
import { fixtureParticipants } from './liveData';
import { cancel, createInteraction, live, startAgentJoin } from './liveStore';
import { readFixtureMeeting, updateFixtureMeeting } from './meetingStore';
import {
  addProject,
  dropMember,
  dropProject,
  findProject,
  fixtureMeetingById,
  isCurrentMeeting,
  isRegistered,
  patchProject,
  projectMeetings,
  projectState,
  registerCurrentMeeting,
  toMeeting,
} from './projectStore';
import {
  cancelMyJoinRequest,
  fixtureNotifications,
  isMemberNow,
  markAllRead,
  pendingProjectJoinRequests,
  readJoinTarget,
  resolveJoinRequest,
  sendJoinRequest,
  unreadCount,
} from './joinStore';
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

function invalidTicket(): FixtureResponse {
  return error(401, 'INVALID_LOGIN_TICKET', '로그인 티켓이 유효하지 않거나 만료되었습니다.');
}

function tokenBody(user: User) {
  return { accessToken: 'dev-fixture-access-token', tokenType: 'Bearer', expiresIn: 60 * 60, user };
}

export const fixtureHandlers: FixtureHandler[] = [
  // U03. 기존 사용자의 일회용 티켓 → MOA 토큰 (moa_backend POST /auth/login, 이슈 #26)
  {
    method: 'POST',
    path: '/v1/auth/login',
    respond: (req) => {
      const ticket = (req.body as { ticket?: string } | undefined)?.ticket;
      if (ticket !== FIXTURE_LOGIN_TICKET) return invalidTicket();
      return { status: 200, body: tokenBody(readFixtureUser(req.scenario)) };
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
  // 신규 사용자의 가입 티켓 + 약관 동의 → 가입 · MOA 토큰 (moa_backend POST /auth/signup, 이슈 #26)
  {
    method: 'POST',
    path: '/v1/auth/signup',
    respond: (req) => {
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (b.ticket !== FIXTURE_LOGIN_TICKET) return invalidTicket();
      if (b.serviceTerms !== true || b.privacy !== true || b.voiceCollection !== true) {
        return error(400, 'REQUIRED_AGREEMENT_MISSING', '필수 약관에 동의해야 합니다.');
      }
      return { status: 200, body: tokenBody(agreeFixtureTerms(req.scenario)) };
    },
  },
  // A03. Webex 회의로 MOA 회의 찾기
  {
    method: 'GET',
    path: '/v1/meetings/by-webex',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (!isMemberNow(req.scenario)) {
        return error(403, 'FORBIDDEN', '이 회의의 프로젝트 멤버가 아닙니다.');
      }
      switch (req.scenario) {
        case 'server-error':
          return error(500, 'INTERNAL_ERROR', '서버에서 요청을 처리하지 못했습니다.');
        default:
          if (!isRegistered(req.scenario)) {
            return error(
              404,
              'MEETING_NOT_FOUND',
              '이 회의는 아직 MOA 프로젝트에 연결되지 않았습니다.',
            );
          }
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
      if (!isMemberNow(req.scenario)) {
        return error(403, 'FORBIDDEN', '이 회의의 프로젝트 멤버가 아닙니다.');
      }
      if (req.scenario === 'server-error') {
        return error(500, 'INTERNAL_ERROR', '서버에서 요청을 처리하지 못했습니다.');
      }
      const detail = fixtureMeetingById(req.scenario, req.params.meetingId!);
      if (!detail) return error(404, 'MEETING_NOT_FOUND', '회의를 찾을 수 없습니다.');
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
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      return { status: 200, body: project };
    },
  },
  // P02. 내 프로젝트 목록 (페이지 크기만큼 자른다)
  {
    method: 'GET',
    path: '/v1/projects',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (req.scenario === 'server-error') {
        return error(500, 'INTERNAL_ERROR', '서버에서 요청을 처리하지 못했습니다.');
      }
      return { status: 200, body: page(projectState(req.scenario).projects, req) };
    },
  },
  // P01. 프로젝트 만들기
  {
    method: 'POST',
    path: '/v1/projects',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const name = nameOf(req);
      if (typeof name !== 'string') return name;
      return { status: 201, body: addProject(req.scenario, name) };
    },
  },
  // P04. 이름 변경 (OWNER·ADMIN)
  {
    method: 'PATCH',
    path: '/v1/projects/:projectId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      if (project.myRole === 'MEMBER') {
        return error(403, 'FORBIDDEN', '프로젝트 소유자와 관리자만 이름을 바꿀 수 있습니다.');
      }
      const name = nameOf(req);
      if (typeof name !== 'string') return name;
      return { status: 200, body: patchProject(req.scenario, project.projectId, name) };
    },
  },
  // P09. 프로젝트 삭제 (OWNER)
  {
    method: 'DELETE',
    path: '/v1/projects/:projectId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      if (project.myRole !== 'OWNER') {
        return error(403, 'FORBIDDEN', '프로젝트 소유자만 삭제할 수 있습니다.');
      }
      dropProject(req.scenario, project.projectId);
      return { status: 204 };
    },
  },
  // P06. 멤버 목록
  {
    method: 'GET',
    path: '/v1/projects/:projectId/members',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      const members = projectState(req.scenario).members.get(project.projectId) ?? [];
      return { status: 200, body: page(members, req) };
    },
  },
  // 프로젝트 처리 대기 참여 요청 — 명세에 없어 이슈 #34 에서 제안한 구조
  {
    method: 'GET',
    path: '/v1/projects/:projectId/join-requests',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      const list = pendingProjectJoinRequests(req.scenario, project.projectId);
      if (list === 'forbidden') {
        return error(403, 'FORBIDDEN', '프로젝트 소유자와 관리자만 참여 요청을 볼 수 있습니다.');
      }
      return { status: 200, body: list };
    },
  },
  // P10. 멤버 삭제 (OWNER, 소유자 삭제 불가)
  {
    method: 'DELETE',
    path: '/v1/projects/:projectId/members/:userId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      if (project.myRole !== 'OWNER') {
        return error(403, 'FORBIDDEN', '프로젝트 소유자만 멤버를 삭제할 수 있습니다.');
      }
      const members = projectState(req.scenario).members.get(project.projectId) ?? [];
      const target = members.find((m) => m.userId === req.params.userId);
      if (!target) return error(404, 'MEMBER_NOT_FOUND', '멤버를 찾을 수 없습니다.');
      if (target.role === 'OWNER') {
        return error(409, 'CANNOT_REMOVE_OWNER', '프로젝트 소유자는 삭제할 수 없습니다.');
      }
      dropMember(req.scenario, project.projectId, target.userId);
      return { status: 204 };
    },
  },
  // A10. 프로젝트 회의 목록
  {
    method: 'GET',
    path: '/v1/projects/:projectId/meetings',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      return { status: 200, body: page(projectMeetings(req.scenario, project.projectId), req) };
    },
  },
  // A01. 지금 Webex 회의를 프로젝트에 등록
  {
    method: 'POST',
    path: '/v1/projects/:projectId/meetings',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const project = findProject(req.scenario, req.params.projectId!);
      if (!project) return error(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      const body = (req.body ?? {}) as { webexMeetingId?: string; title?: string };
      if (!body.webexMeetingId || !body.title?.trim()) {
        return error(400, 'INVALID_REQUEST', 'webexMeetingId 와 title 이 필요합니다.');
      }
      if (isRegistered(req.scenario)) {
        // moa_backend 처럼 같은 프로젝트 회의면 기존 meetingId 를 함께 준다
        const exists = error(409, 'MEETING_EXISTS', '이미 프로젝트에 연결된 회의입니다.');
        const meetingId = readFixtureMeeting(req.scenario).meetingId;
        return { ...exists, body: { ...(exists.body as object), meetingId } };
      }
      return {
        status: 201,
        body: registerCurrentMeeting(req.scenario, project.projectId, body.title.trim()),
      };
    },
  },
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/end',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const m = readFixtureMeeting(req.scenario);
      if (m.myRole !== 'HOST') return error(403, 'FORBIDDEN', '호스트만 종료할 수 있습니다.');
      const endedAt = m.endedAt ?? new Date().toISOString();
      updateFixtureMeeting(req.scenario, {
        meetingStatus: 'COMPLETED',
        collectionStatus: 'STOPPED',
        endedAt,
      });
      return {
        status: 200,
        body: {
          meetingId: m.meetingId,
          meetingStatus: 'COMPLETED',
          endedAt,
          rawTranscriptDeleteAt: m.rawTranscriptDeleteAt,
        },
      };
    },
  },
  // 회의 초대 링크. moa_backend 처럼 프론트 주소의 /join/{code} 를 24시간 유효하게 준다
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/invites',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const m = readFixtureMeeting(req.scenario);
      if (m.myRole === 'ATTENDEE') {
        return error(403, 'FORBIDDEN', '요청을 수행할 권한이 없습니다.');
      }
      if (m.meetingStatus === 'COMPLETED') {
        return error(409, 'MEETING_ALREADY_ENDED', '이미 종료된 회의입니다.');
      }
      const code = crypto.randomUUID();
      return {
        status: 201,
        body: {
          inviteUrl: `${globalThis.location?.origin ?? 'http://localhost:5173'}/join/${code}`,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        },
      };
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
      if (m.meetingStatus === 'COMPLETED') {
        return error(409, 'MEETING_ALREADY_ENDED', '종료된 회의입니다.');
      }
      if (m.agentStatus === 'CONNECTED') {
        return { status: 200, body: { meetingId: m.meetingId, agentStatus: 'CONNECTED' } };
      }
      startAgentJoin();
      return { status: 202, body: { meetingId: m.meetingId, agentStatus: 'CONNECTING' } };
    },
  },
  // A21. 내 참가 등록. 이미 있으면 기존 기록, 종료된 회의는 409
  {
    method: 'POST',
    path: '/v1/meetings/:meetingId/participants/me',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const m = readFixtureMeeting(req.scenario);
      if (m.meetingStatus === 'COMPLETED') {
        return error(409, 'MEETING_ALREADY_ENDED', '종료된 회의입니다.');
      }
      const me = fixtureParticipants.find((p) => p.participantId === m.myParticipantId);
      return { status: 200, body: { ...me, role: m.myRole, isPresent: null } };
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
      const m = fixtureMeetingById(req.scenario, req.params.meetingId!);
      if (!m) return error(404, 'MEETING_NOT_FOUND', '회의를 찾을 수 없습니다.');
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
      if (m.meetingStatus === 'COMPLETED' && body?.channel !== 'CHAT') {
        return error(409, 'MEETING_ALREADY_ENDED', '회의가 종료되어 음성 호출은 쓸 수 없습니다.');
      }
      const busy = otherMeeting(req)
        ? s.interactions.some(
            (i) => i.meetingId === m.meetingId && !isInteractionFinished(i.status),
          )
        : m.activeInteraction && !isInteractionFinished(m.activeInteraction.status);
      if (busy) {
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
        m.meetingId,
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
      const items = interactionsOf(req).map((i) => {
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
      const i = interactionsOf(req).find((x) => x.interactionId === req.params.interactionId);
      if (!i) return error(404, 'INTERACTION_NOT_FOUND', '질문을 찾을 수 없습니다.');
      return { status: 200, body: { ...i, evidence: [...i.evidence] } };
    },
  },
  // A16. 확정 전사 조회와 재연결 복구
  {
    method: 'GET',
    path: '/v1/meetings/:meetingId/transcripts',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (req.scenario === 'transcript-deleted') {
        return error(410, 'TRANSCRIPT_DELETED', '보관 기간이 지나 전사 원문이 삭제되었습니다.');
      }
      const afterParam = req.query.get('afterSeq');
      const cursor = req.query.get('cursor');
      const after = Number(afterParam ?? 0);
      const size = Number(req.query.get('size') ?? 20);
      if (
        !Number.isInteger(after) ||
        after < 0 ||
        !Number.isInteger(size) ||
        size < 1 ||
        size > 200 ||
        (cursor !== null && afterParam !== null)
      ) {
        return error(400, 'INVALID_REQUEST', '커서 또는 페이지 크기를 확인해 주세요.');
      }
      const all = otherMeeting(req)
        ? endedTranscripts().map((t) => ({ ...t, meetingId: req.params.meetingId! }))
        : live(req.scenario).transcripts;
      const recovery = afterParam !== null;
      const ordered = recovery
        ? all.filter((t) => t.seq > after).sort((a, b) => a.seq - b.seq)
        : [...all].sort(compareTranscriptChronology);
      const cursorIndex =
        cursor === null
          ? -1
          : ordered.findIndex((t) => cursor === `${t.startedAt || '-'}/${t.segmentId}`);
      if (cursor !== null && cursorIndex < 0) {
        return error(400, 'INVALID_REQUEST', '전사 커서를 확인해 주세요.');
      }
      const rest = ordered.slice(cursorIndex + 1);
      const items = rest.slice(0, size);
      const last = rest.length > size ? items.at(-1) : undefined;
      return {
        status: 200,
        body: {
          items,
          nextCursor: !recovery && last ? `${last.startedAt || '-'}/${last.segmentId}` : null,
          nextAfterSeq: recovery && last ? last.seq : null,
        },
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
      if (otherMeeting(req)) {
        const m = fixtureMeetingById(req.scenario, req.params.meetingId!);
        return {
          status: 200,
          body:
            m?.meetingStatus === 'COMPLETED'
              ? readySummary(SUMMARY_TEXT)
              : { status: 'NOT_REQUESTED', summary: null, errorCode: null },
        };
      }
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
      if (now.meetingStatus === 'COMPLETED') {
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
  // ── B-16 참여 요청·알림 — 명세에 없어 이슈 #21 에서 제안한 구조 ──
  {
    method: 'GET',
    path: '/v1/join-requests/me',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (!req.query.get('webexMeetingRef')) {
        return error(400, 'INVALID_REQUEST', 'webexMeetingRef 가 필요합니다.');
      }
      if (!isRegistered(req.scenario)) {
        return error(
          404,
          'MEETING_NOT_FOUND',
          '이 회의는 아직 MOA 프로젝트에 연결되지 않았습니다.',
        );
      }
      const target = readJoinTarget(req.scenario);
      if (!isMemberNow(req.scenario) || target.myRequest?.status === 'ACCEPTED') {
        return { status: 200, body: target };
      }
      return error(409, 'ALREADY_MEMBER', '이미 이 프로젝트의 멤버입니다.');
    },
  },
  {
    method: 'POST',
    path: '/v1/join-requests',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (isMemberNow(req.scenario)) {
        return error(409, 'ALREADY_MEMBER', '이미 이 프로젝트의 멤버입니다.');
      }
      const created = sendJoinRequest(req.scenario);
      if (created === 'exists') {
        return error(409, 'JOIN_REQUEST_EXISTS', '이미 보낸 참여 요청이 수락을 기다리고 있습니다.');
      }
      return { status: 201, body: created };
    },
  },
  {
    method: 'DELETE',
    path: '/v1/join-requests/:joinRequestId',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const result = cancelMyJoinRequest(req.scenario, req.params.joinRequestId!);
      if (result === 'not-found')
        return error(404, 'JOIN_REQUEST_NOT_FOUND', '참여 요청을 찾을 수 없습니다.');
      if (result === 'resolved') {
        return error(409, 'JOIN_REQUEST_ALREADY_RESOLVED', '이미 처리된 참여 요청입니다.');
      }
      return { status: 204 };
    },
  },
  // moa_backend: 소유자가 참여 요청을 승인·거절 { status: APPROVED | REJECTED }
  {
    method: 'PATCH',
    path: '/v1/projects/:projectId/join-requests/:joinRequestId',
    respond: (req) => {
      const status = (req.body as { status?: string } | undefined)?.status;
      if (status !== 'APPROVED' && status !== 'REJECTED') {
        return error(400, 'INVALID_REQUEST', 'status 값이 올바르지 않습니다.');
      }
      return respondJoinDecision(req, status === 'APPROVED' ? 'ACCEPTED' : 'REJECTED');
    },
  },
  // 회의 초대 링크 (moa_backend I03·I04). 코드 expired·missing·ended 로 오류를 볼 수 있다.
  // 멤버 여부와 요청 상태는 참여 요청 시나리오(forbidden, join-pending, join-rejected)를 따른다
  {
    method: 'GET',
    path: '/v1/meeting-invites/:inviteCode',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const invalid = inviteCodeError(req.params.inviteCode!);
      if (invalid) return invalid;
      const target = readJoinTarget(req.scenario);
      if (isMemberNow(req.scenario)) {
        return {
          status: 200,
          body: {
            meetingId: target.meeting.meetingId,
            projectMember: true,
            webexJoinUrl: 'https://example.webex.com/meet/moa-fixture',
            joinRequestStatus: null,
          },
        };
      }
      const status = target.myRequest?.status;
      return {
        status: 200,
        body: {
          meetingId: null,
          projectMember: false,
          webexJoinUrl: null,
          joinRequestStatus: status === 'PENDING' || status === 'REJECTED' ? status : null,
        },
      };
    },
  },
  {
    method: 'POST',
    path: '/v1/meeting-invites/:inviteCode/join-requests',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      const invalid = inviteCodeError(req.params.inviteCode!);
      if (invalid) return invalid;
      if (isMemberNow(req.scenario)) {
        return error(409, 'MEMBER_ALREADY_EXISTS', '이미 프로젝트 멤버입니다.');
      }
      // moa_backend 처럼 대기·거절된 요청이 있으면 새로 만들지 않고 그 요청을 돌려준다
      const mine = readJoinTarget(req.scenario).myRequest;
      const request =
        mine && (mine.status === 'PENDING' || mine.status === 'REJECTED')
          ? mine
          : sendJoinRequest(req.scenario);
      if (request === 'exists') return error(500, 'INTERNAL_ERROR', '가짜 요청 상태 오류');
      return {
        status: 200,
        body: {
          requestId: request.joinRequestId,
          userId: request.requester.userId,
          name: request.requester.name ?? null,
          email: request.requester.email ?? null,
          status: request.status === 'ACCEPTED' ? 'APPROVED' : request.status,
          requestedAt: request.requestedAt,
        },
      };
    },
  },
  {
    method: 'GET',
    path: '/v1/notifications/unread-count',
    respond: (req) =>
      requireAuth(req) ?? { status: 200, body: { count: unreadCount(req.scenario) } },
  },
  {
    method: 'POST',
    path: '/v1/notifications/read-all',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      markAllRead(req.scenario);
      return { status: 204 };
    },
  },
  {
    method: 'GET',
    path: '/v1/notifications',
    respond: (req) => {
      const denied = requireAuth(req);
      if (denied) return denied;
      if (req.scenario === 'server-error') {
        return error(500, 'INTERNAL_ERROR', '서버에서 요청을 처리하지 못했습니다.');
      }
      return { status: 200, body: page(fixtureNotifications(req.scenario), req) };
    },
  },
];

/** 커서는 다음 항목의 위치(숫자 문자열) */
function page<T>(items: T[], req: FixtureRequest) {
  const size = Number(req.query.get('size') ?? 20);
  const from = Number(req.query.get('cursor') ?? 0);
  const next = from + size;
  return { items: items.slice(from, next), nextCursor: next < items.length ? String(next) : null };
}

/** 참여 요청 수락·거절 (소유자·관리자) */
function inviteCodeError(code: string): FixtureResponse | null {
  if (code === 'missing') {
    return error(404, 'MEETING_INVITE_NOT_FOUND', '회의 초대 링크를 찾을 수 없습니다.');
  }
  if (code === 'expired') {
    return error(410, 'MEETING_INVITE_EXPIRED', '회의 초대 링크가 만료되었습니다.');
  }
  if (code === 'ended') return error(409, 'MEETING_ALREADY_ENDED', '이미 종료된 회의입니다.');
  return null;
}

function respondJoinDecision(
  req: FixtureRequest,
  decision: 'ACCEPTED' | 'REJECTED',
): FixtureResponse {
  const denied = requireAuth(req);
  if (denied) return denied;
  const result = resolveJoinRequest(req.scenario, req.params.joinRequestId!, decision);
  if (result === 'not-found') {
    return error(404, 'JOIN_REQUEST_NOT_FOUND', '참여 요청을 찾을 수 없습니다.');
  }
  if (result === 'forbidden') {
    return error(403, 'FORBIDDEN', '프로젝트 소유자와 관리자만 참여 요청을 처리할 수 있습니다.');
  }
  if (result === 'resolved') {
    return error(409, 'JOIN_REQUEST_ALREADY_RESOLVED', '이미 처리된 참여 요청입니다.');
  }
  return { status: 200, body: result };
}

/** P01·P04 이름: 앞뒤 공백 제거, 1–40자 */
function nameOf(req: FixtureRequest): string | FixtureResponse {
  const name = String((req.body as { name?: unknown } | undefined)?.name ?? '').trim();
  if (!name) return error(400, 'INVALID_REQUEST', '프로젝트 이름을 입력해 주세요.');
  if (name.length > 40)
    return error(400, 'INVALID_REQUEST', '프로젝트 이름은 40자까지 쓸 수 있습니다.');
  return name;
}

/** 지금 Webex 회의가 아닌 회의(프로젝트 목록의 지난 회의)의 전사·문답·요약 */
const otherMeeting = (req: FixtureRequest) =>
  req.params.meetingId !== undefined && !isCurrentMeeting(req.scenario, req.params.meetingId);

/** 이 회의의 문답. 지난 회의는 종료된 회의 예시 + 이번에 물어본 것 */
function interactionsOf(req: FixtureRequest) {
  const id = req.params.meetingId!;
  const mine = live(req.scenario).interactions.filter((i) => i.meetingId === id);
  if (!otherMeeting(req)) return mine;
  return [...endedInteractions('ended').map((i) => ({ ...i, meetingId: id })), ...mine];
}

function collectionBody(d: MeetingDetail) {
  return { collectionStatus: d.collectionStatus, consentSatisfied: d.consentSatisfied };
}
