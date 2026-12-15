import type { InputHTMLAttributes, ReactNode } from 'react';
import styles from './Checkbox.module.css';
import { cx } from './cx';
import { CheckIcon } from './icons';

export interface CheckboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'children'
> {
  children: ReactNode;
  className?: string;
}

/** E-01a 모양의 체크박스. 실제 input 은 보이지 않게 두고 키보드·화면 읽기는 그대로 쓴다 */
export function Checkbox({ children, className, ...rest }: CheckboxProps) {
  return (
    <label className={cx(styles.label, className)}>
      <input type="checkbox" className={styles.input} {...rest} />
      <span className={styles.box} aria-hidden="true">
        <CheckIcon size={12} />
      </span>
      <span className={styles.text}>{children}</span>
    </label>
  );
}
