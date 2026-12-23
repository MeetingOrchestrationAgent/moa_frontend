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

const enc = encodeURIComponent;

/** A03. 미등록 회의 또는 프로젝트 접근 권한이 없는 경우 null. */
export async function findMeetingByWebex(
  webexMeetingId: string,
  signal?: AbortSignal,
): Promise<Meeting | null> {
  try {
    return await api.get<Meeting>('/v1/meetings/by-webex', { query: { webexMeetingId }, signal });
  } catch (e) {
    if (isApiError(e) && e.status === 404) return null;
    throw e;
  }
}

/** A02. GET /api/v1/meetings/{meetingId} — DB 회의 정보와 현재 연결·수집·동의 상태 */
export function getMeeting(meetingId: string, signal?: AbortSignal) {
  return api.get<MeetingDetail>(`/v1/meetings/${enc(meetingId)}`, { signal });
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
