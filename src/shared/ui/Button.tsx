import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import styles from './Button.module.css';
import { cx } from './cx';

export type ButtonVariant =
  'primary' | 'secondary' | 'outline' | 'danger' | 'dangerOutline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

interface CommonProps {
  variant?: ButtonVariant;
  /** sm 28, md 32, lg 40, xl 44 */
  size?: ButtonSize;
  /** 둥근 알약 모양 (E-01) */
  pill?: boolean;
  /** 가로 전체 */
  block?: boolean;
  /** 글자 앞 아이콘 */
  icon?: ReactNode;
  className?: string;
  children?: ReactNode;
}

type AsLink = CommonProps & Omit<LinkProps, 'className' | 'children'> & { to: LinkProps['to'] };
type AsAnchor = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> & { href: string };
type AsButton = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & {
    to?: undefined;
    href?: undefined;
  };

export type ButtonProps = AsLink | AsAnchor | AsButton;

/** 버튼 모양. to 면 라우터 링크, href 면 일반 링크, 둘 다 없으면 button 이다. */
export function Button(props: ButtonProps) {
  const {
    variant = 'primary',
    size = 'lg',
    pill = false,
    block = false,
    icon,
    className,
    children,
    ...rest
  } = props;
  const cls = cx(
    styles.button,
    styles[variant],
    styles[size],
    pill && styles.pill,
    block && styles.block,
    className,
  );
  const content = (
    <>
      {icon && <span className={styles.icon}>{icon}</span>}
      {children}
    </>
  );

  if ('to' in rest && rest.to !== undefined) {
    return (
      <Link className={cls} {...(rest as Omit<AsLink, keyof CommonProps>)}>
        {content}
      </Link>
    );
  }
  if ('href' in rest && rest.href !== undefined) {
    return (
      <a className={cls} {...(rest as Omit<AsAnchor, keyof CommonProps>)}>
        {content}
      </a>
    );
  }
  const { type = 'button', ...buttonRest } = rest as Omit<AsButton, keyof CommonProps>;
  return (
    <button type={type} className={cls} {...buttonRest}>
      {content}
    </button>
  );
}

type IconButtonBase = { label: string; children: ReactNode; className?: string };

export type IconButtonProps =
  | (IconButtonBase & Omit<LinkProps, 'className' | 'children'> & { to: LinkProps['to'] })
  | (IconButtonBase &
      Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { to?: undefined });

/** 32×32 아이콘 버튼. label 은 화면 읽기 프로그램이 읽는 이름이다. */
export function IconButton({ label, children, className, ...rest }: IconButtonProps) {
  const cls = cx(styles.iconButton, className);
  if ('to' in rest && rest.to !== undefined) {
    return (
      <Link className={cls} aria-label={label} {...(rest as Omit<LinkProps, 'className'>)}>
        {children}
      </Link>
    );
  }
  const { type = 'button', ...buttonRest } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={type} className={cls} aria-label={label} {...buttonRest}>
      {children}
    </button>
  );
}
