/**
 * W01 계약 테스트: fixtures/*.json 이 명세 표의 필드·상태값과 맞는지 확인한다.
 * 아래 CONTRACT 는 명세 표를 그대로 옮긴 것이다. 명세가 바뀌면 여기부터 고친다.
 */
import { describe, expect, it } from 'vitest';
import {
  AGENT_STATUSES,
  COLLECTION_STATUSES,
  INTERACTION_STATUSES,
  MEETING_STATUSES,
  SPEAKER_STATUSES,
  SUMMARY_STATUSES,
  TRANSCRIPT_STATUSES,
  TRANSCRIPT_TYPES,
} from '@/shared/model';
import { REALTIME_EVENT_TYPES } from './events';
import type { RealtimeEventType } from './events';
import { parseRealtimeEvent } from './parse';

type Kind = 'string' | 'number' | 'boolean' | 'object' | readonly string[];
interface FieldSpec {
  kind: Kind;
  optional?: boolean;
}
type Shape = Record<string, FieldSpec>;

const str: FieldSpec = { kind: 'string' };
const optStr: FieldSpec = { kind: 'string', optional: true };

const SEGMENT: Shape = {
  segmentId: str,
  meetingId: str,
  seq: { kind: 'number' },
  speakerParticipantId: optStr,
  speakerStatus: { kind: SPEAKER_STATUSES },
  transcriptType: { kind: TRANSCRIPT_TYPES },
  transcriptStatus: { kind: TRANSCRIPT_STATUSES },
  text: optStr,
  startedAt: str,
  endedAt: str,
};

const CONTRACT: Record<RealtimeEventType, Shape> = {
  MEETING_STATUS_CHANGED: {
    meetingStatus: { kind: MEETING_STATUSES },
    startedAt: optStr,
    endedAt: optStr,
    rawTranscriptDeleteAt: optStr,
  },
  AGENT_STATUS_CHANGED: { agentStatus: { kind: AGENT_STATUSES }, reasonCode: optStr },
  COLLECTION_STATUS_CHANGED: {
    collectionStatus: { kind: COLLECTION_STATUSES },
    consentSatisfied: { kind: 'boolean' },
    reasonCode: optStr,
  },
  PARTICIPANT_CHANGED: { participantId: str, isPresent: { kind: 'boolean' } },
  TRANSCRIPT_PARTIAL: {
    utteranceId: str,
    text: str,
    speakerParticipantId: optStr,
    startedAt: str,
  },
  TRANSCRIPT_FINAL: { utteranceId: str, segment: { kind: 'object' } },
  INTERACTION_STATUS_CHANGED: {
    interactionId: str,
    status: { kind: INTERACTION_STATUSES },
    reasonCode: optStr,
  },
  SUMMARY_STATUS_CHANGED: {
    status: { kind: SUMMARY_STATUSES },
    summaryId: optStr,
    errorCode: optStr,
  },
};

/** shape 와 어긋나는 점을 문자열 목록으로 돌려준다 */
function violations(value: Record<string, unknown>, shape: Shape, path = ''): string[] {
  const out: string[] = [];
  for (const key of Object.keys(value)) {
    if (!(key in shape)) out.push(`${path}${key}: 명세에 없는 필드`);
  }
  for (const [key, spec] of Object.entries(shape)) {
    const v = value[key];
    if (v === undefined || v === null) {
      if (!spec.optional) out.push(`${path}${key}: 필수 필드 없음`);
      continue;
    }
    if (Array.isArray(spec.kind)) {
      if (!spec.kind.includes(v as string))
        out.push(`${path}${key}: 허용되지 않은 값 ${String(v)}`);
    } else if (typeof v !== spec.kind) {
      out.push(`${path}${key}: ${String(spec.kind)} 이어야 함`);
    }
  }
  return out;
}

const fixtures = import.meta.glob<Record<string, unknown>>('./fixtures/*.json', {
  eager: true,
  import: 'default',
});
const byType = new Map(Object.values(fixtures).map((f) => [f.type as string, f]));

describe('W01 이벤트 샘플', () => {
  it('8종 모두 샘플이 있다', () => {
    expect([...byType.keys()].sort()).toEqual([...REALTIME_EVENT_TYPES].sort());
  });

  it.each(REALTIME_EVENT_TYPES)('%s: envelope 와 payload 가 명세와 맞다', (type) => {
    const fixture = byType.get(type)!;
    const parsed = parseRealtimeEvent(JSON.stringify(fixture));
    expect(parsed.ok).toBe(true);

    const payload = fixture.payload as Record<string, unknown>;
    const problems = violations(payload, CONTRACT[type]);
    if (type === 'TRANSCRIPT_FINAL') {
      problems.push(...violations(payload.segment as Record<string, unknown>, SEGMENT, 'segment.'));
    }
    expect(problems).toEqual([]);
  });
});
