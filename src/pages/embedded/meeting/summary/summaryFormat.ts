/**
 * 요약 글 양식 해석 (이슈 #17). 명세 Summary.summary 는 글 한 덩어리라서,
 * 요약 프롬프트가 아래 양식을 지키게 하고 화면은 이를 나눠 보여 준다.
 *
 *   ## 핵심 요약
 *   문단
 *   ## 결정사항 / ## 미해결 사항
 *   - 항목
 *   ## 후속 작업
 *   - 내용 | 담당자 | 마감일(YYYY-MM-DD 또는 미정)   (표 형식도 읽는다)
 *
 * 각 부분의 본문은 마크다운 그대로 두고 화면이 렌더링한다 (이슈 #62).
 * 아는 제목이 하나도 없으면 null 을 돌려주고, 화면은 글 전체를 그대로 보여 준다.
 */

export type SectionKind = 'keyPoints' | 'decisions' | 'openIssues' | 'actionItems' | 'other';

export interface ActionItem {
  content: string;
  assignee: string | null;
  /** YYYY-MM-DD 이면 날짜, 그 밖의 글은 그대로. 없거나 "미정"이면 null */
  due: string | null;
}

export interface SummarySection {
  kind: SectionKind;
  title: string;
  /** 제목 아래 본문 마크다운. 후속 작업에서는 할 일로 읽은 줄을 뺀 나머지(※ 메모 등) */
  body: string;
  actionItems: ActionItem[];
}

const KNOWN: { kind: Exclude<SectionKind, 'other'>; names: string[] }[] = [
  { kind: 'keyPoints', names: ['핵심요약', '요약'] },
  { kind: 'decisions', names: ['결정사항', '결정된사항'] },
  { kind: 'openIssues', names: ['미해결사항', '미결사항', '미해결'] },
  { kind: 'actionItems', names: ['후속작업', '할일', '액션아이템'] },
];

/** 화면에 쓰는 제목. 글의 제목 표기가 조금 달라도 디자인 표기로 맞춘다 */
export const SECTION_TITLE: Record<Exclude<SectionKind, 'other'>, string> = {
  keyPoints: '핵심 요약',
  decisions: '결정사항',
  openIssues: '미해결 사항',
  actionItems: '후속 작업',
};

function kindOf(title: string): SectionKind {
  const key = title.replace(/[\s:：*_]/g, '');
  return KNOWN.find((k) => k.names.includes(key))?.kind ?? 'other';
}

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const BULLET = /^(?:[-*•+]|\d+[.)])\s+(.+)$/;
/** 표 구분선: --- | --- 또는 |:---|---:| */
const TABLE_RULE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;
const HEADER_CELLS = /^(내용|할\s*일|작업|담당자?|마감일?|기한)$/;
const UNDECIDED = /^(미정|없음|-|n\/a|tbd)$/i;

export function parseActionItem(text: string): ActionItem {
  const [content = '', assignee = '', due = ''] = text.split('|').map((p) => p.trim());
  return {
    content,
    assignee: assignee && !UNDECIDED.test(assignee) ? assignee : null,
    due: due && !UNDECIDED.test(due) ? due : null,
  };
}

/** 후속 작업 한 줄을 할 일로 읽는다. 할 일이 아니면 null, 표 머리 행·구분선이면 'skip' */
function readActionLine(line: string): ActionItem | 'skip' | null {
  if (TABLE_RULE.test(line)) return 'skip';
  const bullet = BULLET.exec(line);
  const text = (bullet ? bullet[1]! : line).replace(/^\|/, '').replace(/\|$/, '').trim();
  if (!bullet && !line.includes('|')) return null;
  const cells = text.split('|').map((c) => c.trim());
  if (cells.length > 1 && cells.every((c) => HEADER_CELLS.test(c))) return 'skip';
  return parseActionItem(text);
}

/**
 * 요약 글을 아는 제목 기준으로 나눈다. 아는 제목 중 가장 큰 제목 단계보다 작은 제목(### 안건 등)은
 * 나누지 않고 본문 마크다운에 남긴다.
 */
export function parseSummary(text: string): SummarySection[] | null {
  const lines = text.split(/\r?\n/);
  let level = 7;
  for (const line of lines) {
    const h = HEADING.exec(line.trim());
    if (h && kindOf(h[2]!) !== 'other') level = Math.min(level, h[1]!.length);
  }
  if (level === 7) return null;

  type Draft = { kind: SectionKind; title: string; lines: string[]; actionItems: ActionItem[] };
  const drafts: Draft[] = [];
  const preamble: string[] = [];
  let current: Draft | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    const h = HEADING.exec(line);
    if (h && h[1]!.length <= level) {
      const title = h[2]!;
      const kind = kindOf(title);
      current = { kind, title: kind === 'other' ? title : SECTION_TITLE[kind], lines: [], actionItems: [] };
      drafts.push(current);
      continue;
    }
    if (!current) {
      preamble.push(raw);
      continue;
    }
    if (current.kind === 'actionItems' && line) {
      const item = readActionLine(line);
      if (item === 'skip') continue;
      if (item) {
        current.actionItems.push(item);
        continue;
      }
    }
    current.lines.push(raw);
  }

  const sections: SummarySection[] = drafts.map((d) => ({
    kind: d.kind,
    title: d.title,
    body: d.lines.join('\n').trim(),
    actionItems: d.actionItems,
  }));
  const intro = preamble.join('\n').trim();
  if (intro) sections.unshift({ kind: 'other', title: '', body: intro, actionItems: [] });
  return sections;
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

/** 2026-11-27 → 11월 27일 (금). 날짜가 아니면 글 그대로 */
export function formatDue(due: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  if (!m) return due;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime()) || d.getDate() !== Number(m[3])) return due;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAY[d.getDay()]})`;
}
