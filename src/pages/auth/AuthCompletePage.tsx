import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { handOffToOpener } from '@/shared/auth/login';
import { signupTicketStore } from '@/shared/auth/signupTicket';
import { Button, Screen, StateView } from '@/shared/ui';
import styles from './AuthCompletePage.module.css';
import { completeLogin, loginReturnTo, readAuthCallback } from './completeLogin';

/**
 * 로그인 콜백이 돌아오는 화면 (/auth/complete#status=LOGIN|SIGNUP&ticket=...).
 * - LOGIN: U03 으로 토큰을 받고 돌아갈 화면으로 보낸다. 새 창 로그인이면 토큰을 원래 패널에 넘기고 창을 닫는다.
 * - SIGNUP: 가입 티켓을 이 창에 두고 약관 동의(E-01a)로 보낸다. 티켓이 이 창의 세션에 묶여 있어 새 창이어도 여기서 동의한다.
 */
export function AuthCompletePage() {
  const navigate = useNavigate();
  const [callback] = useState(() => readAuthCallback(window.location.hash));
  const [error, setError] = useState<unknown>(
    callback ? null : new Error('로그인 정보가 없습니다.'),
  );
  const returnTo = loginReturnTo();
  const embedded = returnTo?.startsWith(paths.embeddedWebex) ?? false;
  // 초대 링크에서 시작한 로그인이면 초대 화면으로 돌아가 다시 시도한다
  const fromInvite = returnTo?.startsWith('/join/') ?? false;
  const retryTo = fromInvite && returnTo ? returnTo : embedded ? paths.embedded.login : paths.home;

  useEffect(() => {
    if (!callback) return;
    // 티켓이 주소창·방문 기록에 남지 않게 지운다
    window.history.replaceState(window.history.state, '', window.location.pathname);

    if (callback.status === 'SIGNUP') {
      signupTicketStore.save(callback.ticket);
      navigate(paths.embedded.signupConsent, { replace: true });
      return;
    }

    let active = true;
    completeLogin(callback.ticket).then(
      ({ token, returnTo: next }) => {
        if (!active) return;
        if (handOffToOpener(token)) return;
        navigate(next ?? paths.home, { replace: true });
      },
      (e: unknown) => {
        if (active) setError(e);
      },
    );
    return () => {
      active = false;
    };
  }, [navigate, callback]);

  const content = error ? (
    <StateView
      kind="error"
      title="로그인을 마치지 못했습니다"
      error={error}
      actions={
        <Button variant="secondary" to={retryTo}>
          다시 로그인
        </Button>
      }
    />
  ) : (
    <StateView kind="loading" description="로그인을 마무리하는 중입니다" />
  );

  // 잠깐 지나가는 화면이라 웹·임베디드 모두 다크 토큰으로 보여 준다
  return (
    <div className={styles.root} data-theme="moa-dark">
      <Screen>{content}</Screen>
    </div>
  );
}
