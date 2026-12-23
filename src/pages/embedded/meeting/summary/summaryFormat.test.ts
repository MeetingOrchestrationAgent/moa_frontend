import { describe, expect, it } from 'vitest';
import { SUMMARY_TEXT, UNFORMATTED_SUMMARY_TEXT } from '@/shared/api/fixtures/endedData';
import { formatDue, parseActionItem, parseSummary } from './summaryFormat';

/** 백엔드 요약 프롬프트(#41)가 실제로 내는 모양: 소제목, 굵게, 표 형식 후속 작업, 메모 */
const BACKEND_TEXT = `## 핵심 요약
상품 정보를 **Redis**에 캐시하기로 했다.

## 주요 안건과 논의
### 1. 결제 응답 지연
- **배경:** 응답이 3초를 넘었다.

## 결정사항
- **가격 변경 시** 캐시를 즉시 삭제한다.

## 후속 작업
내용 | 담당자 | 마감일
--- | --- | ---
**Redis 캐시** 적용 | jiyun Go | 2026-12-30
| 메일 문구 정리 | YUBEEN | 미정 |

※ 담당자 이름은 발언자 기준이다.

## 참고 근거
- **전사 #3:** [자료](https://redis.io/docs/)`;

describe('parseSummary', () => {
  it('양식대로 쓴 요약을 네 부분으로 나누고 본문은 마크다운 그대로 둔다', () => {
    const s = parseSummary(SUMMARY_TEXT)!;
    expect(s.map((x) => x.kind)).toEqual(['keyPoints', 'decisions', 'openIssues', 'actionItems']);
    expect(s[0]!.body).toMatch(/^3차 스프린트를/);
    expect(s[1]!.body.split('\n')).toHaveLength(4);
    expect(s[1]!.body).toMatch(/^- 3차 스프린트 기간은/);
    expect(s[3]!.actionItems[0]).toEqual({
      content: 'PG사에 웹훅 재시도 정책 문의 후 회신 공유',
      assignee: '이서연',
      due: '2026-11-27',
    });
    expect(s[3]!.actionItems[3]!.due).toBeNull();
    expect(s[3]!.body).toBe('');
  });

  it('표 형식 후속 작업을 할 일로 읽고, 머리 행·구분선은 버리고, 메모는 본문에 남긴다', () => {
    const s = parseSummary(BACKEND_TEXT)!;
    expect(s.map((x) => x.title)).toEqual(['핵심 요약', '주요 안건과 논의', '결정사항', '후속 작업', '참고 근거']);
    const actions = s[3]!;
    expect(actions.actionItems).toEqual([
      { content: '**Redis 캐시** 적용', assignee: 'jiyun Go', due: '2026-12-30' },
      { content: '메일 문구 정리', assignee: 'YUBEEN', due: null },
    ]);
    expect(actions.body).toBe('※ 담당자 이름은 발언자 기준이다.');
  });

  it('아는 제목보다 작은 소제목은 나누지 않고 본문에 남긴다', () => {
    const s = parseSummary(BACKEND_TEXT)!;
    expect(s[1]!.body).toBe('### 1. 결제 응답 지연\n- **배경:** 응답이 3초를 넘었다.');
    expect(s[4]!.body).toContain('[자료](https://redis.io/docs/)');
  });

  it('제목 표기가 조금 달라도 알아보고, 모르는 제목과 머리글은 그대로 둔다', () => {
    const s = parseSummary('회의 메모\n\n### 결정 사항:\n1. A\n2) B\n\n### 참고\n- C')!;
    expect(s.map((x) => [x.kind, x.title])).toEqual([
      ['other', ''],
      ['decisions', '결정사항'],
      ['other', '참고'],
    ]);
    expect(s[0]!.body).toBe('회의 메모');
    expect(s[1]!.body).toBe('1. A\n2) B');
    expect(s[2]!.body).toBe('- C');
  });

  it('아는 제목이 없으면 null (글 전체를 마크다운으로 보여 준다)', () => {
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
