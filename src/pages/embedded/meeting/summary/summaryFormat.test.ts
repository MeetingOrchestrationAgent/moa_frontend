import { describe, expect, it } from 'vitest';
import { SUMMARY_TEXT, UNFORMATTED_SUMMARY_TEXT } from '@/shared/api/fixtures/endedData';
import { formatDue, parseActionItem, parseSummary } from './summaryFormat';

describe('parseSummary', () => {
  it('양식대로 쓴 요약을 네 부분으로 나눈다', () => {
    const s = parseSummary(SUMMARY_TEXT)!;
    expect(s.map((x) => x.kind)).toEqual(['keyPoints', 'decisions', 'openIssues', 'actionItems']);
    expect(s[0]!.paragraphs[0]).toMatch(/^3차 스프린트를/);
    expect(s[1]!.items).toHaveLength(4);
    expect(s[3]!.actionItems[0]).toEqual({
      content: 'PG사에 웹훅 재시도 정책 문의 후 회신 공유',
      assignee: '이서연',
      due: '2026-11-27',
    });
    expect(s[3]!.actionItems[3]!.due).toBeNull();
  });

  it('제목 표기가 조금 달라도 알아보고, 모르는 제목과 머리글은 그대로 둔다', () => {
    const s = parseSummary('회의 메모\n\n### 결정 사항:\n1. A\n2) B\n\n## 참고\n- C')!;
    expect(s.map((x) => [x.kind, x.title])).toEqual([
      ['other', ''],
      ['decisions', '결정사항'],
      ['other', '참고'],
    ]);
    expect(s[0]!.paragraphs).toEqual(['회의 메모']);
    expect(s[1]!.items).toEqual(['A', 'B']);
    expect(s[2]!.items).toEqual(['C']);
  });

  it('아는 제목이 없으면 null (글 전체를 그대로 보여 준다)', () => {
    expect(parseSummary(UNFORMATTED_SUMMARY_TEXT)).toBeNull();
    expect(parseSummary('## 참고\n- A')).toBeNull();
    expect(parseSummary('')).toBeNull();
  });
});

describe('parseActionItem', () => {
  it('담당자·마감일이 없거나 미정이면 null', () => {
    expect(parseActionItem('배포 준비')).toEqual({
      content: '배포 준비',
      assignee: null,
      due: null,
    });
    expect(parseActionItem('배포 준비 | 미정 | -')).toEqual({
      content: '배포 준비',
      assignee: null,
      due: null,
    });
  });
});

describe('formatDue', () => {
  it('YYYY-MM-DD 는 요일을 붙이고, 그 밖의 글은 그대로 둔다', () => {
    expect(formatDue('2026-11-27')).toBe('11월 27일 (금)');
    expect(formatDue('2026-02-30')).toBe('2026-02-30');
    expect(formatDue('다음 회의 전')).toBe('다음 회의 전');
  });
});
