import type { ReactNode, Ref } from 'react';
import { ArrowDownIcon, cx } from '@/shared/ui';
import styles from './TabPane.module.css';

export interface TabPaneProps {
  /** 목록 위 고정 줄 (검색창 등) */
  top?: ReactNode;
  /** 하단 고정 영역 (질문 입력 등) */
  footer?: ReactNode;
  children: ReactNode;
  scrollRef?: Ref<HTMLDivElement>;
  /** 맨 아래가 아니면 '최신 내용 보기' 버튼 */
  showJump?: boolean;
  onJump?: () => void;
  jumpLabel?: string;
  listClassName?: string;
  /** 목록을 아래에 붙인다 (채팅·전사) */
  bottomAligned?: boolean;
  label?: string;
}

/** 회의 탭 한 칸: 고정 머리 / 스크롤 목록 / 고정 하단 */
export function TabPane({
  top,
  footer,
  children,
  scrollRef,
  showJump = false,
  onJump,
  jumpLabel = '최신 내용 보기',
  listClassName,
  bottomAligned = false,
  label,
}: TabPaneProps) {
  return (
    <div className={styles.pane}>
      {top}
      <div className={styles.scrollWrap}>
        <div ref={scrollRef} className={styles.scroll} aria-label={label} tabIndex={-1}>
          <div className={cx(styles.list, bottomAligned && styles.bottom, listClassName)}>
            {children}
          </div>
        </div>
        {showJump && (
          <button type="button" className={styles.jump} onClick={onJump}>
            <ArrowDownIcon size={14} />
            {jumpLabel}
          </button>
        )}
      </div>
      {footer}
    </div>
  );
}
