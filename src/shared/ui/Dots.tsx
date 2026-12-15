import { cx } from './cx';
import styles from './Dots.module.css';

/** 글자 옆 작은 진행 표시 (답변 생성 중, AI 입장 중). 화면 읽기에서는 숨긴다 */
export function Dots({ className }: { className?: string }) {
  return (
    <span className={cx(styles.dots, className)} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}
