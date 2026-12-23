import type { Id } from '@/shared/api';
import type { SpeakerStatus, TranscriptStatus, TranscriptType } from './status';

/**
 * 확정 전사 한 구간. A16. 조회 응답과 TRANSCRIPT_FINAL 이벤트가 같은 형식을 쓴다.
 * GAP 구간은 화자와 텍스트가 없고 시작·종료 시각만 갖는다.
 */
export interface TranscriptSegment {
  segmentId: Id;
  meetingId: Id;
  /** 회의별 발언 순서. 정수. 재접속 복구 시 A16 afterSeq 에 쓴다 */
  seq: number;
  /** 화자를 검증하지 못하면 null */
  speakerParticipantId: Id | null;
  speakerDisplayName?: string | null;
  speakerStatus: SpeakerStatus;
  transcriptType: TranscriptType;
  transcriptStatus: TranscriptStatus;
  text: string | null;
  /** UTC ISO 8601 */
  startedAt: string | null;
  /** UTC ISO 8601 */
  endedAt: string | null;
}

export function compareTranscriptChronology(first: TranscriptSegment, second: TranscriptSegment): number {
  const firstTime = transcriptTimeKey(first.startedAt);
  const secondTime = transcriptTimeKey(second.startedAt);
  if (firstTime !== secondTime) return firstTime < secondTime ? -1 : 1;

  const firstId = first.segmentId;
  const secondId = second.segmentId;
  if (firstId === secondId) return 0;
  if (/^\d+$/.test(firstId) && /^\d+$/.test(secondId)) {
    return BigInt(firstId) < BigInt(secondId) ? -1 : 1;
  }
  return firstId < secondId ? -1 : 1;
}

function transcriptTimeKey(value: string | null): string {
  if (!value) return '\uffff';
  // UTC 시각의 소수점 자릿수를 맞춰 JS 밀리초 아래의 정밀도도 보존한다.
  return value.replace(/(?:\.(\d+))?Z$/, (_, fraction: string | undefined) =>
    '.' + (fraction ?? '').padEnd(9, '0') + 'Z',
  );
}
