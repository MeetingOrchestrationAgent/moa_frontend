import type { SummaryResponse } from '@/shared/model';
import { api } from '../client';

const enc = encodeURIComponent;

/** A17. 종료 후 요약의 생성 상태와 최신 요약 */
export function getSummary(meetingId: string, signal?: AbortSignal) {
  return api.get<SummaryResponse>(`/v1/meetings/${enc(meetingId)}/summary`, { signal });
}
