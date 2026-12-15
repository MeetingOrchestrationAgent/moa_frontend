import type { ReactNode } from 'react';
import { isApiError } from '@/shared/api';
import { cx } from './cx';
import { AlertIcon, InboxIcon, LockIcon } from './icons';
import styles from './StateView.module.css';

export type StateKind = 'loading' | 'empty' | 'error' | 'forbidden' | 'info';

const DEFAULT_TITLE: Record<StateKind, string> = {
  loading: '불러오는 중입니다',
  empty: '아직 내용이 없습니다',
  error: '문제가 발생했습니다',
  forbidden: '볼 수 있는 권한이 없습니다',
  info: '',
};

export interface StateViewProps {
  kind: StateKind;
  title?: ReactNode;
  description?: ReactNode;
  /** 오류 객체. ApiError 면 메시지와 요청 ID 를 보여 준다 */
  error?: unknown;
  /** 다시 시도 등 버튼 */
  actions?: ReactNode;
  /** 목록 안 등 좁은 자리에서 쓸 때 */
  compact?: boolean;
  /** info 등에서 아이콘을 바꿀 때 */
  icon?: ReactNode;
}

function errorText(error: unknown): { message?: string; requestId?: string } {
  if (isApiError(error)) return { message: error.message, requestId: error.requestId };
  if (error instanceof Error) return { message: error.message };
  return {};
}

/** 로딩 · 빈 목록 · 오류 · 권한 없음 · 안내 */
export function StateView({
  kind,
  title,
  description,
  error,
  actions,
  compact = false,
  icon,
}: StateViewProps) {
  const { message, requestId } = errorText(error);
  const heading = title ?? DEFAULT_TITLE[kind];

  if (kind === 'loading') {
    return (
      <div className={cx(styles.state, compact && styles.compact)} role="status" aria-live="polite">
        <span className={styles.dots} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        {title && description ? (
          // 제목을 준 로딩(예: 요약 생성 중)은 제목과 설명을 함께 보여 준다
          <div className={styles.text}>
            <h2 className={styles.title}>{title}</h2>
            <p className={styles.description}>{description}</p>
          </div>
        ) : (
          <span className={description ? styles.description : styles.srOnly}>
            {description ?? heading}
          </span>
        )}
      </div>
    );
  }

  const glyph =
    icon ??
    (kind === 'error' ? (
      <AlertIcon size={20} />
    ) : kind === 'forbidden' ? (
      <LockIcon size={20} />
    ) : (
      <InboxIcon size={20} />
    ));

  return (
    <div
      className={cx(styles.state, compact && styles.compact)}
      role={kind === 'error' ? 'alert' : undefined}
    >
      <span className={cx(styles.icon, kind === 'error' && styles.danger)} aria-hidden="true">
        {glyph}
      </span>
      <div className={styles.text}>
        {heading && <h2 className={styles.title}>{heading}</h2>}
        {(description ?? message) && <p className={styles.description}>{description ?? message}</p>}
        {description && message && <p className={styles.description}>{message}</p>}
        {requestId && <span className={styles.meta}>요청 ID {requestId}</span>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
