/**
 * 요약 글 양식 해석 (이슈 #17). 명세 Summary.summary 는 글 한 덩어리라서,
 * 요약 프롬프트가 아래 양식을 지키게 하고 화면은 이를 나눠 보여 준다.
 *
 *   ## 핵심 요약
 *   문단
 *   ## 결정사항 / ## 미해결 사항
 *   - 항목
 *   ## 후속 작업
 *   - 내용 | 담당자 | 마감일(YYYY-MM-DD 또는 미정)
 *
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
  /** 항목이 아닌 문단 */
  paragraphs: string[];
  items: string[];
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
  const key = title.replace(/[\s:：]/g, '');
  return KNOWN.find((k) => k.names.includes(key))?.kind ?? 'other';
}

const HEADING = /^#{1,6}\s+(.+?)\s*#*\s*$/;
const ITEM = /^(?:[-*•]|\d+[.)])\s+(.+)$/;
const UNDECIDED = /^(미정|없음|-|n\/a|tbd)$/i;

export function parseActionItem(text: string): ActionItem {
  const [content = '', assignee = '', due = ''] = text.split('|').map((p) => p.trim());
  return {
    content,
    assignee: assignee && !UNDECIDED.test(assignee) ? assignee : null,
    due: due && !UNDECIDED.test(due) ? due : null,
  };
}

export function parseSummary(text: string): SummarySection[] | null {
  const sections: SummarySection[] = [];
  let current: SummarySection | null = null;
  let paragraph: string[] = [];
  const preamble: string[] = [];

  const flush = () => {
    if (paragraph.length === 0) return;
    const joined = paragraph.join(' ');
    if (current) current.paragraphs.push(joined);
    else preamble.push(joined);
    paragraph = [];
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const title = heading[1]!;
      const kind = kindOf(title);
      current = {
        kind,
        title: kind === 'other' ? title : SECTION_TITLE[kind],
        paragraphs: [],
        items: [],
        actionItems: [],
      };
      sections.push(current);
      continue;
    }
    if (!line) {
      flush();
      continue;
    }
    const item = ITEM.exec(line);
    if (item && current) {
      flush();
      if (current.kind === 'actionItems') current.actionItems.push(parseActionItem(item[1]!));
      else current.items.push(item[1]!);
      continue;
    }
    paragraph.push(line);
  }
  flush();

  if (!sections.some((s) => s.kind !== 'other')) return null;
  if (preamble.length > 0) {
    sections.unshift({
      kind: 'other',
      title: '',
      paragraphs: preamble,
      items: [],
      actionItems: [],
    });
  }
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
