import type {
  AgentStatus,
  CollectionStatus,
  ConsentStatus,
  Meeting,
  MeetingDetail,
  Participant,
} from '@/shared/model';
import type { CursorPage, CursorParams } from '../types';
import { isApiError } from '../ApiError';
import { api } from '../client';
import { withMeetingStatus } from './meetingAdapters';

const enc = encodeURIComponent;

/**
 * A03. GET /api/v1/meetings/by-webex — Webex 회의 ID 로 등록된 MOA 회의를 찾는다. 없으면 null.
 * moa_backend 는 미등록과 프로젝트 멤버가 아닌 경우를 모두 404 로 준다 (다른 프로젝트 회의를 드러내지 않음).
 * 가짜 데이터는 멤버가 아니면 403 을 줘서 참여 요청 화면(B-16)을 보여 준다.
 */
export async function findMeetingByWebex(
  webexMeetingId: string,
  signal?: AbortSignal,
): Promise<Meeting | null> {
  try {
    const meeting = await api.get<Meeting>('/v1/meetings/by-webex', {
      query: { webexMeetingId },
      signal,
    });
    return withMeetingStatus(meeting);
  } catch (e) {
    if (isApiError(e) && e.status === 404) return null;
    throw e;
  }
}

/**
 * A21. POST /api/v1/meetings/{meetingId}/participants/me — 내 참가 기록을 만든다.
 * 프로젝트 활성 멤버만. 이미 있으면 기존 기록을 돌려준다. 종료된 회의는 409 MEETING_ALREADY_ENDED.
 */
/** A02. GET /api/v1/meetings/{meetingId} — DB 회의 정보와 현재 연결·수집·동의 상태 */
export async function getMeeting(meetingId: string, signal?: AbortSignal) {
  return withMeetingStatus(
    await api.get<MeetingDetail>(`/v1/meetings/${enc(meetingId)}`, { signal }),
  );
}

export function joinMeeting(meetingId: string, signal?: AbortSignal) {
  return api.post<Participant>(`/v1/meetings/${enc(meetingId)}/participants/me`, undefined, {
    signal,
  });
}

export function endMeeting(meetingId: string) {
  return api.post<
    Pick<Meeting, 'meetingId' | 'meetingStatus' | 'endedAt' | 'rawTranscriptDeleteAt'>
  >(`/v1/meetings/${enc(meetingId)}/end`);
}

export type ConsentDecision = Exclude<ConsentStatus, 'PENDING'>;

export interface ConsentResponse {
  myConsent: ConsentStatus;
  collectionStatus: CollectionStatus;
  consentSatisfied: boolean;
}

/**
 * A05. 내 음성 수집 동의·거절·철회.
 * 명세 표에 없어 B-11 에서 정한 구조다 (이슈 #11): POST /meetings/{meetingId}/consent { decision }
 */
export function submitConsent(meetingId: string, decision: ConsentDecision) {
  return api.post<ConsentResponse>(`/v1/meetings/${enc(meetingId)}/consent`, { decision });
}

export type CollectionAction = 'START' | 'PAUSE' | 'RESUME';

export interface CollectionResponse {
  collectionStatus: CollectionStatus;
  consentSatisfied: boolean;
}

/**
 * A06. 회의 관리자(HOST)의 수집 시작·일시중지·재개.
 * 명세 표에 없어 B-11 에서 정한 구조다 (이슈 #11): POST /meetings/{meetingId}/collection { action }
 */
export function controlCollection(meetingId: string, action: CollectionAction) {
  return api.post<CollectionResponse>(`/v1/meetings/${enc(meetingId)}/collection`, { action });
}

export interface AgentJoinResponse {
  meetingId: string;
  agentStatus: AgentStatus;
}

/** A04. 회의 관리자가 AI 를 회의에 입장시킨다. 처리 중이면 202, 이미 연결됐으면 200 */
export function joinAgent(meetingId: string) {
  return api.post<AgentJoinResponse>(`/v1/meetings/${enc(meetingId)}/agent/join`);
}

/** 회의 초대 링크. inviteUrl 은 백엔드가 만든 전체 주소, expiresAt 은 만료 시각 (발급 후 24시간) */
export interface MeetingInvite {
  inviteUrl: string;
  expiresAt: string;
}

/**
 * POST /api/v1/meetings/{meetingId}/invites — 회의 초대 링크를 새로 만든다 (201).
 * 프로젝트 OWNER 또는 이 회의의 HOST·ADMIN 만. 종료된 회의는 409 MEETING_ALREADY_ENDED,
 * 참가 주소가 없으면 백엔드가 발급자의 Webex 토큰으로 조회한다. 조회 실패는 409 WEBEX_JOIN_URL_UNAVAILABLE,
 * 토큰이 없거나 만료면 409 WEBEX_REAUTH_REQUIRED.
 */
export function createMeetingInvite(meetingId: string) {
  return api.post<MeetingInvite>(`/v1/meetings/${enc(meetingId)}/invites`);
}

/** A07. 회의 참여자 목록 */
export function listParticipants(
  meetingId: string,
  params: CursorParams = {},
  signal?: AbortSignal,
) {
  return api.get<CursorPage<Participant>>(`/v1/meetings/${enc(meetingId)}/participants`, {
    query: { cursor: params.cursor, size: params.size },
    signal,
  });
}
