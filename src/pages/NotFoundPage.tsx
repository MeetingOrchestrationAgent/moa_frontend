import { Link } from 'react-router';
import { paths } from '@/app/paths';

export function NotFoundPage() {
  return (
    <section style={{ padding: 24 }}>
      <h1>페이지를 찾을 수 없습니다</h1>
      <Link to={paths.home}>처음으로</Link>
    </section>
  );
}
