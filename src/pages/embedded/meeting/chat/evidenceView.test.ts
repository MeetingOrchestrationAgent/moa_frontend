import { describe, expect, it } from 'vitest';
import { endedTranscripts } from '@/shared/api/fixtures/endedData';
import type { Evidence } from '@/shared/model';
import { findEvidenceSegment, hasTranscriptEvidence } from './evidenceView';

const segments = endedTranscripts();
const ev = (patch: Partial<Evidence>): Evidence => ({
  evidenceId: '1',
  sourceType: 'TRANSCRIPT',
  sourceId: '5007',
  sourceUrl: null,
  available: true,
  ...patch,
});

describe('findEvidenceSegment', () => {
  it('같은 회의 전사 근거는 segmentId 로 원문을 찾는다', () => {
    expect(findEvidenceSegment(ev({}), segments)?.text).toMatch(/^웹훅 재시도 정책/);
  });

  it('원문이 지워졌거나, 다른 종류이거나, 이 회의 전사에 없으면 null', () => {
    expect(findEvidenceSegment(ev({ available: false }), segments)).toBeNull();
    expect(findEvidenceSegment(ev({ sourceType: 'SUMMARY' }), segments)).toBeNull();
    expect(findEvidenceSegment(ev({ sourceId: '4120' }), segments)).toBeNull();
    expect(findEvidenceSegment(ev({ sourceId: null }), segments)).toBeNull();
    expect(findEvidenceSegment(ev({}), undefined)).toBeNull();
  });

  it('찾아볼 전사 근거가 있는지', () => {
    expect(hasTranscriptEvidence([ev({ sourceType: 'EXTERNAL' })])).toBe(false);
    expect(hasTranscriptEvidence([ev({ available: false }), ev({})])).toBe(true);
  });
});
