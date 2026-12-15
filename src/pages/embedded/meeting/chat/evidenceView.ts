import type { Evidence, TranscriptSegment } from '@/shared/model';

/**
 * 근거의 원문 발언 (이슈 #17 결정). 명세 Evidence 에는 원문이 없어서,
 * 같은 회의의 전사 근거면 이미 불러온 전사에서 sourceId(segmentId)로 찾는다.
 * 다른 회의의 근거이거나 원문이 지워졌거나 찾지 못하면 null (명세 필드만 보여 준다).
 */
export function findEvidenceSegment(
  e: Pick<Evidence, 'sourceType' | 'sourceId' | 'available'>,
  segments: readonly TranscriptSegment[] | undefined,
): TranscriptSegment | null {
  if (e.sourceType !== 'TRANSCRIPT' || !e.available || !e.sourceId || !segments) return null;
  return (
    segments.find((s) => s.segmentId === e.sourceId && s.transcriptType !== 'GAP' && !!s.text) ??
    null
  );
}

export function hasTranscriptEvidence(evidence: readonly Evidence[]) {
  return evidence.some((e) => e.sourceType === 'TRANSCRIPT' && e.available && !!e.sourceId);
}
