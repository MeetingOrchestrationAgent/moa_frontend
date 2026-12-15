import { Outlet } from 'react-router';
import styles from './EmbeddedAppLayout.module.css';

/**
 * 임베디드 앱 화면(E-01 ~ E-07) 레이아웃. 다크 토큰(data-theme="moa-dark")은 이 범위에만 적용한다.
 * 개발용 진단 화면(/embedded/webex/debug)은 기존 EmbeddedLayout 을 그대로 쓴다.
 */
export function EmbeddedAppLayout() {
  return (
    <div className={styles.root} data-theme="moa-dark">
      <Outlet />
    </div>
  );
}

/** 첫 화면 코드를 받는 동안 패널이 하얗게 깜빡이지 않도록 어두운 배경만 그린다 */
export function EmbeddedHydrateFallback() {
  return <div className={styles.root} data-theme="moa-dark" />;
}
