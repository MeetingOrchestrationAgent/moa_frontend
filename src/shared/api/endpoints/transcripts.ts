import type { TranscriptSegment } from '@/shared/model';
import { api } from '../client';

const enc = encodeURIComponent;

export interface TranscriptPage {
  items: TranscriptSegment[];
  /** null 이면 지금은 다음 페이지가 없다 */
  nextAfterSeq: number | null;
}

/** A16. 확정 전사를 seq 오름차순으로, seq > afterSeq 부터 읽는다. 기본 afterSeq=0 */
export function listTranscripts(
  meetingId: string,
  params: { afterSeq?: number; size?: number } = {},
  signal?: AbortSignal,
) {
  return api.get<TranscriptPage>(`/v1/meetings/${enc(meetingId)}/transcripts`, {
    query: { afterSeq: params.afterSeq, size: params.size },
    signal,
  });
}
