import { describe, expect, it } from 'vitest';
import type { Interaction, MeetingDetail, TranscriptSegment } from '@/shared/model';
import type { RealtimeEvent } from '@/shared/ws';
import {
  applyFinal,
  applyInteractionStatus,
  applyMeetingEvent,
  applyPartial,
  emptyTranscript,
  lastSeq,
  mergeSegments,
  sortInteractions,
} from './liveState';

const detail: MeetingDetail = {
  meetingId: 'm',
  projectId: 'p',
  webexMeetingId: 'w',
  title: 't',
  meetingStatus: 'IN_PROGRESS',
  agentStatus: 'CONNECTED',
  myParticipantId: '1',
  myRole: 'ATTENDEE',
  collectionStatus: 'COLLECTING',
  myConsent: 'ACCEPTED',
  consentSatisfied: true,
  activeInteraction: null,
  lastEventSequence: '10',
};

const ev = (seq: string, type: string, payload: object) =>
  ({ type, meetingId: 'm', eventSequence: seq, occurredAt: '', payload }) as RealtimeEvent;

const seg = (seq: number, text = `s${seq}`): TranscriptSegment => ({
  segmentId: String(seq),
  meetingId: 'm',
  seq,
  speakerParticipantId: null,
  speakerStatus: 'UNKNOWN',
  transcriptType: 'SPEECH',
  transcriptStatus: 'FINAL',
  text,
  startedAt: '',
  endedAt: '',
});

describe('applyMeetingEvent', () => {
  it('AI·수집·회의 상태를 반영하고 순번을 기억한다', () => {
    const a = applyMeetingEvent(
      detail,
      ev('11', 'AGENT_STATUS_CHANGED', { agentStatus: 'RECONNECTING' }),
    );
    expect(a).toMatchObject({ agentStatus: 'RECONNECTING', lastEventSequence: '11' });
    const c = applyMeetingEvent(
      a,
      ev('12', 'COLLECTION_STATUS_CHANGED', {
        collectionStatus: 'PAUSED',
        consentSatisfied: false,
      }),
    );
    expect(c).toMatchObject({ collectionStatus: 'PAUSED', consentSatisfied: false });
    const m = applyMeetingEvent(
      c,
      ev('13', 'MEETING_STATUS_CHANGED', {
        meetingStatus: 'COMPLETED',
        endedAt: '2026-12-15T06:00:00Z',
      }),
    );
    expect(m).toMatchObject({ meetingStatus: 'COMPLETED', endedAt: '2026-12-15T06:00:00Z' });
    expect(m.startedAt).toBe(detail.startedAt);
  });

  it('A02 를 읽은 시점보다 오래된 이벤트는 버린다', () => {
    const e = ev('9', 'AGENT_STATUS_CHANGED', { agentStatus: 'FAILED' });
    expect(applyMeetingEvent(detail, e)).toBe(detail);
  });

  it('질문 잠금: 진행 중이면 잡고, 끝나면 그 문답일 때만 푼다', () => {
    const q = applyMeetingEvent(
      detail,
      ev('11', 'INTERACTION_STATUS_CHANGED', { interactionId: '5', status: 'GENERATING' }),
    );
    expect(q.activeInteraction).toEqual({ interactionId: '5', status: 'GENERATING' });
    const other = applyMeetingEvent(
      q,
      ev('12', 'INTERACTION_STATUS_CHANGED', { interactionId: '4', status: 'CANCELED' }),
    );
    expect(other.activeInteraction).toEqual({ interactionId: '5', status: 'GENERATING' });
    const done = applyMeetingEvent(
      other,
      ev('13', 'INTERACTION_STATUS_CHANGED', { interactionId: '5', status: 'COMPLETED' }),
    );
    expect(done.activeInteraction).toBeNull();
  });

  it('전사 이벤트는 회의 상세를 바꾸지 않는다', () => {
    const e = ev('11', 'TRANSCRIPT_FINAL', { utteranceId: 'u', segment: seg(1) });
    expect(applyMeetingEvent(detail, e)).toBe(detail);
  });
});

describe('전사', () => {
  it('중간 전사는 같은 발언을 덮어쓰고, 확정되면 사라진다', () => {
    let s = applyPartial(emptyTranscript, { utteranceId: 'u1', text: '그러면', startedAt: '' });
    s = applyPartial(s, { utteranceId: 'u2', text: '네', startedAt: '' });
    s = applyPartial(s, { utteranceId: 'u1', text: '그러면 취소', startedAt: '' });
    expect(s.partials.map((p) => p.text)).toEqual(['그러면 취소', '네']);
    s = applyFinal(s, { utteranceId: 'u1', segment: seg(3, '그러면 취소 테스트') });
    expect(s.partials.map((p) => p.utteranceId)).toEqual(['u2']);
    expect(s.segments.map((x) => x.text)).toEqual(['그러면 취소 테스트']);
  });

  it('늦게 받은 발화를 시각순으로 삽입하고 복구 순번은 최댓값을 유지한다', () => {
    let s = mergeSegments(emptyTranscript, [seg(1), seg(2)]);
    s = applyFinal(s, { utteranceId: 'x', segment: { ...seg(4), startedAt: '2026-01-01T00:00:00.000001Z' } });
    s = mergeSegments(s, [
      { ...seg(3), startedAt: '2026-01-01T00:00:00.000002Z' },
      { ...seg(4, 's4-new'), startedAt: '2026-01-01T00:00:00.000001Z' },
    ]);
    expect(s.segments.map((x) => x.text)).toEqual(['s4-new', 's3', 's1', 's2']);
    expect(lastSeq(s)).toBe(4);
    expect(lastSeq(emptyTranscript)).toBe(0);
  });
});

describe('문답', () => {
  const q = (id: string): Interaction => ({
    interactionId: id,
    meetingId: 'm',
    channel: 'CHAT',
    invocationType: 'CHAT',
    status: 'QUEUED',
  });

  it('interactionId 순번으로 정렬한다 (자릿수가 달라도)', () => {
    expect(sortInteractions([q('10'), q('9'), q('100')]).map((x) => x.interactionId)).toEqual([
      '9',
      '10',
      '100',
    ]);
  });

  it('목록에 있으면 상태만 바꾸고, 없으면 알린다', () => {
    const list = [q('1'), q('2')];
    const r = applyInteractionStatus(list, { interactionId: '2', status: 'GENERATING' });
    expect(r.known).toBe(true);
    expect(r.list[1]!.status).toBe('GENERATING');
    expect(applyInteractionStatus(list, { interactionId: '3', status: 'QUEUED' })).toEqual({
      list,
      known: false,
    });
  });
});
