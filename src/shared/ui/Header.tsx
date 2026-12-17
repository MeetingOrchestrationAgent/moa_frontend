import type { ReactNode } from 'react';
import { Link, NavLink, type To } from 'react-router';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import styles from './Header.module.css';
import { BellIcon, ChevronLeftIcon } from './icons';
import { MoreMenu } from './Menu';
import menuStyles from './Menu.module.css';
import { MoaMark } from './MoaMark';

export interface HeaderUserProps {
  /** 내 이름 (아바타 첫 글자). undefined 면 아바타를 숨기고, null 이면 빈 아바타(불러오는 중) */
  userName?: string | null;
  /** 알림 화면 경로. 없으면 알림 버튼을 숨긴다 */
  notificationsTo?: To;
  /** 읽지 않은 알림 수 */
  unreadCount?: number;
  /** 있으면 아바타를 눌러 계정 메뉴(이름·이메일, 로그아웃)를 연다 */
  account?: { email?: string | null; onLogout: () => void };
}

/** 헤더 오른쪽의 알림 버튼과 내 아바타(계정 메뉴). 모든 화면의 머리에 같은 모양으로 들어간다 */
export function HeaderUser({
  userName,
  notificationsTo,
  unreadCount = 0,
  account,
}: HeaderUserProps) {
  if (!notificationsTo && userName === undefined) return null;
  return (
    <div className={styles.user}>
      {notificationsTo && (
        <IconButton
          to={notificationsTo}
          label={unreadCount > 0 ? `알림 ${unreadCount}건` : '알림'}
          className={styles.bell}
        >
          <BellIcon />
          {unreadCount > 0 && <span className={styles.unread} />}
        </IconButton>
      )}
      {userName !== undefined &&
        (account ? (
          <MoreMenu
            label="계정 메뉴"
            icon={<Avatar name={userName} size={26} decorative />}
            heading={
              <>
                <span className={menuStyles.headingTitle}>{userName ?? '사용자'}</span>
                {account.email && <span className={menuStyles.headingSub}>{account.email}</span>}
              </>
            }
            items={[{ label: '로그아웃', onSelect: account.onLogout }]}
          />
        ) : (
          <Avatar name={userName} size={26} />
        ))}
    </div>
  );
}

export interface AppHeaderProps extends HeaderUserProps {
  /** 오른쪽에 둘 내용. 주면 userName 등 대신 이것을 쓴다 (보통 화면 쪽 공통 HeaderUser) */
  end?: ReactNode;
}

/** 로고 헤더 (목록 화면: E-02 프로젝트 목록, E-06 참여 요청 등) */
export function AppHeader({ end, ...user }: AppHeaderProps) {
  return (
    <header className={`${styles.header} ${styles.app}`}>
      <MoaMark variant="md" />
      <span className={styles.brand}>MOA</span>
      <div className={styles.end}>{end ?? <HeaderUser {...user} />}</div>
    </header>
  );
}

export interface PageHeaderProps {
  /** 뒤로가기. to 면 링크, onClick 이면 버튼(화면 안에서 닫기) */
  back?: { label: string } & (
    { to: To; onClick?: undefined } | { onClick: () => void; to?: undefined }
  );
  /** 이 화면의 동작 (더 보기 등). 제목이 있으면 제목 줄 오른쪽, 없으면 맨 위 줄에 둔다 */
  actions?: ReactNode;
  /** 맨 위 줄 오른쪽 (모든 화면 공통: 알림 · 내 프로필) */
  end?: ReactNode;
  /** 회의 화면 제목 */
  title?: ReactNode;
  /** 제목 아래 줄 (연결 상태, 종료 시각) */
  subtitle?: ReactNode;
  /** <Tabs /> */
  tabs?: ReactNode;
}

/**
 * 뒤로가기 헤더. 맨 위 줄은 뒤로 가기 + 공통 동작(end), 그 아래 제목 줄에 이 화면의 동작(actions).
 * 제목·부제·탭은 회의 화면에서만 쓴다.
 */
export function PageHeader({ back, actions, end, title, subtitle, tabs }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        {back?.onClick && (
          <button
            type="button"
            onClick={back.onClick}
            className={`${styles.back} ${styles.backButton}`}
          >
            <ChevronLeftIcon />
            <span className={styles.backLabel}>{back.label}</span>
          </button>
        )}
        {back?.to !== undefined && (
          <Link to={back.to} className={styles.back}>
            <ChevronLeftIcon />
            <span className={styles.backLabel}>{back.label}</span>
          </Link>
        )}
        {(end || (actions && !title)) && (
          <div className={styles.end}>
            {!title && actions}
            {end}
          </div>
        )}
      </div>
      {(title || subtitle) && (
        <div className={styles.titleBlock}>
          {title && (
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{title}</h1>
              {actions && <div className={styles.actions}>{actions}</div>}
            </div>
          )}
          {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
        </div>
      )}
      {tabs}
    </header>
  );
}

export interface TabItem {
  to: To;
  label: string;
}

/** 화면 전환 탭. 현재 경로와 같은 탭에 aria-current="page" 가 붙는다. */
export function Tabs({ items, label }: { items: TabItem[]; label: string }) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {items.map((item) => (
        <NavLink key={String(item.to)} to={item.to} end className={styles.tab}>
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
