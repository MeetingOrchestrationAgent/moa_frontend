import { PageHeader, type PageHeaderProps } from '@/shared/ui';
import { HeaderUserSlot } from './HeaderUserSlot';

/**
 * 임베디드 화면 공통 머리. 모든 화면이 이 컴포넌트를 써서 맨 위 줄 모양이 같다.
 * 왼쪽은 back 에 따라 뒤로 가기 또는 MOA 로고, 오른쪽은 항상 알림 · 내 프로필(로그인했을 때).
 */
export function EmbeddedHeader(props: Omit<PageHeaderProps, 'end'>) {
  return <PageHeader {...props} end={<HeaderUserSlot />} />;
}
