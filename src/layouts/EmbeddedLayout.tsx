import { Outlet } from 'react-router';
import styles from './layouts.module.css';

/** Webex 회의 사이드바 안에서 쓰는 레이아웃. SDK 초기화(onReady 등)는 B-10 에서 붙인다. */
export function EmbeddedLayout() {
  return (
    <div className={styles.embedded}>
      <main className={styles.embeddedMain}>
        <Outlet />
      </main>
    </div>
  );
}
