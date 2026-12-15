import { cx } from './cx';
import styles from './MoaMark.module.css';

export interface MoaMarkProps {
  /** sm 18px(채팅 머리글), md 24px(로고 헤더), round 18px 원형(참가자·화자 자리) */
  variant?: 'sm' | 'md' | 'round';
  /** 장식이면 비운다 */
  label?: string;
  className?: string;
}

export function MoaMark({ variant = 'md', label, className }: MoaMarkProps) {
  return (
    <span
      className={cx(styles.mark, styles[variant], className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className={styles.bar} />
      <span className={styles.bar} />
      <span className={styles.bar} />
    </span>
  );
}
