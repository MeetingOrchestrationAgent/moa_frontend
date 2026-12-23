import type { TranscriptSegment } from '@/shared/model';
import { api } from '../client';

const enc = encodeURIComponent;

export interface TranscriptPage {
  items: TranscriptSegment[];
  nextCursor: string | null;
  /** null 이면 지금은 다음 페이지가 없다 */
  nextAfterSeq: number | null;
}

/** A16. 발화 시각순으로 조회한다. afterSeq를 넘기면 저장 순번으로 복구한다. */
export function listTranscripts(
  meetingId: string,
  params: { cursor?: string; afterSeq?: number; size?: number } = {},
  signal?: AbortSignal,
) {
  return api.get<TranscriptPage>(`/v1/meetings/${enc(meetingId)}/transcripts`, {
    query: { cursor: params.cursor, afterSeq: params.afterSeq, size: params.size },
    signal,
  });
}
