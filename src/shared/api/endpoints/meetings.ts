import type { CollectionStatus, ConsentStatus, Meeting, MeetingDetail } from '@/shared/model';
import { isApiError } from '../ApiError';
import { api } from '../client';

const enc = encodeURIComponent;

/**
 * A03. Webex 회의 컨텍스트로 MOA 회의를 찾는다. 등록되지 않았으면 null.
 *
 * TODO(명세): A03 은 [API 명세서] v1 표에 없다. WBS B-10 메모의 `GET /meetings/by-webex` 를 경로로 쓰고,
 * 쿼리 이름은 A01 의 webexMeetingRef 를, 응답은 Meeting 을 가정했다. 미등록은 404, 프로젝트 멤버가 아니면 403 으로 가정.
 * 명세가 정해지면 이 함수만 고친다.
 */
export async function findMeetingByWebex(
  webexMeetingRef: string,
  signal?: AbortSignal,
): Promise<Meeting | null> {
  try {
    return await api.get<Meeting>('/v1/meetings/by-webex', { query: { webexMeetingRef }, signal });
  } catch (e) {
    if (isApiError(e) && e.status === 404) return null;
    throw e;
  }
}

/** A02. GET /api/v1/meetings/{meetingId} — DB 회의 정보와 현재 연결·수집·동의 상태 */
export function getMeeting(meetingId: string, signal?: AbortSignal) {
  return api.get<MeetingDetail>(`/v1/meetings/${enc(meetingId)}`, { signal });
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
