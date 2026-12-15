import { describe, expect, it } from 'vitest';
import type { TranscriptSegment } from '@/shared/model';
import { gapLabel, searchSegments, splitByQuery } from './transcriptView';

const seg = (seq: number, text: string | null): TranscriptSegment => ({
  segmentId: String(seq),
  meetingId: 'm',
  seq,
  speakerParticipantId: null,
  speakerStatus: 'UNKNOWN',
  transcriptType: text ? 'SPEECH' : 'GAP',
  transcriptStatus: text ? 'FINAL' : 'PAUSED',
  text,
  startedAt: '',
  endedAt: '',
});

describe('전사 검색', () => {
  const list = [seg(1, 'PG사 웹훅  재시도'), seg(2, null), seg(3, '배치 서버 분리')];

  it('대소문자·공백을 무시하고 찾으며 GAP 은 뺀다', () => {
    expect(searchSegments(list, 'pg사 웹훅 재시도').map((s) => s.seq)).toEqual([1]);
    expect(searchSegments(list, '  ')).toBe(list);
    expect(searchSegments(list, '없음')).toEqual([]);
  });

  it('찾은 부분을 나눈다', () => {
    expect(splitByQuery('웹훅 재시도 웹훅', '웹훅')).toEqual([
      { text: '웹훅', hit: true },
      { text: ' 재시도 ', hit: false },
      { text: '웹훅', hit: true },
    ]);
    expect(splitByQuery('PG사', 'pg')).toEqual([
      { text: 'PG', hit: true },
      { text: '사', hit: false },
    ]);
  });

  it('구간 공백 이름', () => {
    expect(gapLabel({ transcriptStatus: 'PAUSED' })).toBe('음성 수집 일시중지');
    expect(gapLabel({ transcriptStatus: 'AUDIO_GAP' })).toBe('음성이 끊긴 구간');
  });
});
