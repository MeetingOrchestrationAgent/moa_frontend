import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cx } from './cx';
import styles from './Markdown.module.css';

export interface MarkdownProps {
  children: string;
  className?: string;
}

/**
 * AI 답변처럼 서버가 준 마크다운 글을 렌더링한다 (제목, 굵게, 목록, 코드, 표, 링크).
 * 글 속 HTML 은 실행하지 않고 글자로도 내보내지 않으며(skipHtml), javascript: 같은 위험한 주소는 지운다(react-markdown 기본).
 * 링크는 Webex 패널을 벗어나 새 창으로 연다.
 */
export function Markdown({ children, className }: MarkdownProps) {
  return (
    <div className={cx(styles.markdown, className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** react-markdown 이 넘기는 node(구문 트리)는 DOM 속성이 아니라 뺀다 */
function withoutNode<T extends { node?: unknown }>({ node, ...rest }: T): Omit<T, 'node'> {
  void node;
  return rest;
}

const components: Components = {
  a: (props) => <a {...withoutNode(props)} target="_blank" rel="noopener noreferrer" />,
  // 표는 패널 폭을 넘으면 가로로 스크롤한다
  table: (props) => (
    <div className={styles.tableWrap}>
      <table {...withoutNode(props)} />
    </div>
  ),
};
