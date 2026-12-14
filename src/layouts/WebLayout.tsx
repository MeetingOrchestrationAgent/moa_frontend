import { Link, Outlet } from 'react-router';
import { paths } from '@/app/paths';
import styles from './layouts.module.css';

export function WebLayout() {
  return (
    <div className={styles.web}>
      <header className={styles.header}>
        <Link to={paths.home} className={styles.brand}>
          MOA
        </Link>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
