import { paths } from '@/app/paths';
import { tokenStore } from '@/shared/auth/tokenStore';
import { displayName } from '@/shared/model';
import { HeaderUser } from '@/shared/ui';
import { useUnreadCount } from './notifications/notificationQueries';
import { useMe } from './signup/signupQueries';
import { useLogout } from './useLogout';

/**
 * 모든 임베디드 화면 머리 오른쪽의 알림 · 내 프로필.
 * 내 정보·읽지 않은 알림 수·로그아웃을 스스로 불러와, 화면은 헤더의 end 에 넣기만 하면 된다.
 * 로그인 전(토큰 없음)이면 아무것도 그리지 않는다.
 */
export function HeaderUserSlot() {
  const me = useMe();
  const unread = useUnreadCount();
  const logout = useLogout();

  if (!tokenStore.getAccessToken()) return null;

  return (
    <HeaderUser
      // 불러오는 중이면 빈 아바타, 내 정보를 못 받으면(오류) 아바타를 숨긴다
      userName={me.data ? displayName(me.data) : me.isPending ? null : undefined}
      notificationsTo={paths.embedded.notifications}
      unreadCount={unread.data ?? 0}
      account={me.data ? { email: me.data.email, onLogout: logout } : undefined}
    />
  );
}
