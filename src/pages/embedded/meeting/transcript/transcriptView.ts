import type { TranscriptSegment } from '@/shared/model';

/** 검색어 비교: 대소문자·연속 공백 무시 */
export function normalize(s: string) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** 불러온 확정 전사 안에서 찾는다 (검색 API 는 명세에 없다). 구간 공백(GAP)은 빼고 찾는다 */
export function searchSegments(segments: TranscriptSegment[], query: string) {
  const q = normalize(query);
  if (!q) return segments;
  return segments.filter((s) => s.text && normalize(s.text).includes(q));
}

/** 검색어 강조용으로 글을 나눈다. 대소문자는 원문을 지킨다 */
export function splitByQuery(text: string, query: string): { text: string; hit: boolean }[] {
  const q = query.trim();
  if (!q) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const out: { text: string; hit: boolean }[] = [];
  let from = 0;
  for (;;) {
    const at = lower.indexOf(needle, from);
    if (at === -1) break;
    if (at > from) out.push({ text: text.slice(from, at), hit: false });
    out.push({ text: text.slice(at, at + needle.length), hit: true });
    from = at + needle.length;
  }
  if (from < text.length) out.push({ text: text.slice(from), hit: false });
  return out;
}

/** GAP 구간 안내 글자 */
export function gapLabel(s: Pick<TranscriptSegment, 'transcriptStatus'>) {
  return s.transcriptStatus === 'PAUSED' ? '음성 수집 일시중지' : '음성이 끊긴 구간';
}
