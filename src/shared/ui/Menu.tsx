import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { IconButton } from './Button';
import { cx } from './cx';
import { MoreIcon } from './icons';
import styles from './Menu.module.css';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

export interface MoreMenuProps {
  items: MenuItem[];
  /** 여는 버튼의 접근성 이름 */
  label?: string;
  /** 여는 버튼 안 모양. 기본은 ··· 아이콘 (계정 메뉴는 아바타) */
  icon?: ReactNode;
  /** 항목 위에 보여 줄 내용 (예: 계정 이름·이메일). 누를 수 없다 */
  heading?: ReactNode;
}

/** 헤더의 "더 보기" 메뉴. 바깥을 누르거나 Esc 로 닫히고, 화살표로 항목을 옮긴다 */
export function MoreMenu({ items, label = '더 보기', icon, heading }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  function onKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    const buttons = Array.from(menuRef.current?.querySelectorAll('button') ?? []);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      setOpen(false);
      wrapRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      buttons[(i + 1) % buttons.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    }
  }

  if (items.length === 0) return null;

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <IconButton
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {icon ?? <MoreIcon />}
      </IconButton>
      {open && (
        <ul className={styles.menu} role="menu" id={menuId} ref={menuRef} onKeyDown={onKeyDown}>
          {heading && (
            <li role="presentation" className={styles.heading}>
              {heading}
            </li>
          )}
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                className={cx(styles.item, item.danger && styles.danger)}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
