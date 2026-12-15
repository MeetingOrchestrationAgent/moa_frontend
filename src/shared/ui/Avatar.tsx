import type { ReactNode } from 'react';
import styles from './Avatar.module.css';
import { cx } from './cx';
import { initialOf } from './initial';
import { MoaMark } from './MoaMark';

export type AvatarSize = 18 | 26 | 28 | 32 | 36;

export interface AvatarProps {
  name?: string | null;
  size?: AvatarSize;
  /** 미확인 화자 */
  unknown?: boolean;
  /** 이름을 옆에 같이 쓰면 true (화면 읽기에서 숨김) */
  decorative?: boolean;
  className?: string;
}

export function Avatar({
  name,
  size = 32,
  unknown = false,
  decorative = false,
  className,
}: AvatarProps) {
  return (
    <span
      className={cx(styles.avatar, styles[`s${size}`], unknown && styles.unknown, className)}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : unknown ? '미확인 화자' : (name ?? undefined)}
      aria-hidden={decorative ? true : undefined}
    >
      {unknown ? '?' : initialOf(name)}
    </span>
  );
}

export interface AvatarStackProps {
  names: string[];
  /** 보여 줄 최대 수 */
  max?: number;
}

/** 겹친 아바타 (E-02b 멤버 요약). 이름은 옆 글자로 읽히므로 장식으로 둔다. */
export function AvatarStack({ names, max = 5 }: AvatarStackProps) {
  return (
    <span className={styles.stack} aria-hidden="true">
      {names.slice(0, max).map((n, i) => (
        <Avatar key={`${n}-${i}`} name={n} size={28} decorative />
      ))}
    </span>
  );
}

export interface PersonChipProps {
  name?: string | null;
  /** 이름 뒤 회색 글자 (예: 호스트) */
  note?: ReactNode;
  kind?: 'person' | 'moa' | 'unknown';
}

/** 이름 칩: 참가자 목록, 전사 화자, 소유자 표시 */
export function PersonChip({ name, note, kind = 'person' }: PersonChipProps) {
  return (
    <span className={cx(styles.chip, kind === 'unknown' && styles.chipUnknown)}>
      {kind === 'moa' ? (
        <MoaMark variant="round" />
      ) : (
        <Avatar name={name} size={18} unknown={kind === 'unknown'} decorative />
      )}
      {kind === 'moa' ? 'MOA' : kind === 'unknown' ? '미확인 화자' : name}
      {note && <span className={styles.chipNote}> {note}</span>}
    </span>
  );
}

export interface StatusDotProps {
  tone?: 'success' | 'danger' | 'neutral';
  /** 7px (회의 연결 상태) */
  large?: boolean;
  className?: string;
}

export function StatusDot({ tone = 'success', large = false, className }: StatusDotProps) {
  return (
    <span
      className={cx(styles.dot, styles[tone], large && styles.dotLg, className)}
      aria-hidden="true"
    />
  );
}
