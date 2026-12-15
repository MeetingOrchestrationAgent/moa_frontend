import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Screen.module.css';

export interface ScreenProps {
  header?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  /** 본문 여백을 화면이 직접 정할 때 */
  flush?: boolean;
  bodyClassName?: string;
}

/** Webex 패널 높이를 채우는 화면 틀. 본문만 스크롤된다. */
export function Screen({ header, footer, children, flush = false, bodyClassName }: ScreenProps) {
  return (
    <div className={styles.screen}>
      {header}
      <main className={cx(styles.body, flush && styles.flush, bodyClassName)}>{children}</main>
      {footer}
    </div>
  );
}

/** 하단 고정 동작 영역 (구분선 + 여백) */
export function BottomBar({ children }: { children: ReactNode }) {
  return <div className={styles.bottomBar}>{children}</div>;
}

/** 하단 동작 아래 회색 안내 글 */
export function Hint({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return <span className={cx(styles.hint, center && styles.center)}>{children}</span>;
}
