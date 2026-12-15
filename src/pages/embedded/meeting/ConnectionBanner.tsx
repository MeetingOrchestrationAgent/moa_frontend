import type { ConnectionState } from '@/shared/ws';
import { Dots } from '@/shared/ui';
import styles from './ConnectionBanner.module.css';

/**
 * W01 연결이 끊겼을 때만 보이는 띠. 처음 연결 중에는 화면이 A02 로 이미 채워져 있어 보이지 않는다.
 * 디자인에 없는 상태다.
 */
export function ConnectionBanner({ state }: { state: ConnectionState | null }) {
  if (state === 'reconnecting') {
    return (
      <p className={styles.banner} role="status">
        실시간 연결이 끊겨 다시 연결하는 중입니다
        <Dots />
      </p>
    );
  }
  if (state === 'failed') {
    return (
      <p className={styles.banner} role="alert">
        실시간 업데이트를 받을 수 없습니다.
        <button type="button" className={styles.reload} onClick={() => window.location.reload()}>
          새로 고침
        </button>
      </p>
    );
  }
  return null;
}
