import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { clearSession, defaultSessionStores } from '@/shared/auth/logout';

/** 로그아웃하고 E-01 로 보낸다. E-01 은 "로그아웃했습니다"를 보여 준다 */
export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useCallback(() => {
    // 화면을 먼저 옮겨, 지운 캐시를 지금 화면이 다시 불러오지 않게 한다
    navigate(paths.embedded.login, { replace: true, state: { loginReason: 'logout' } });
    clearSession(defaultSessionStores(() => qc.clear()));
  }, [navigate, qc]);
}
