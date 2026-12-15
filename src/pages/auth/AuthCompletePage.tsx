import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { LOGIN_MESSAGE_TYPE, type LoginMessage } from '@/shared/auth/login';
import { Button, Screen, StateView } from '@/shared/ui';
import styles from './AuthCompletePage.module.css';
import { completeLogin, loginReturnTo, readLoginTicket } from './completeLogin';

/**
 * U02 콜백이 돌아오는 화면 (/auth/complete#loginTicket=...). U03 으로 토큰을 받고 돌아갈 화면으로 보낸다.
 * 새 창 로그인이면 토큰을 원래 패널에 넘기고 창을 닫는다.
 */
export function AuthCompletePage() {
  const navigate = useNavigate();
  const [ticket] = useState(() => readLoginTicket(window.location.hash));
  const [error, setError] = useState<unknown>(ticket ? null : new Error('로그인 정보가 없습니다.'));
  const returnTo = loginReturnTo();
  const embedded = returnTo?.startsWith(paths.embeddedWebex) ?? false;

  useEffect(() => {
    if (!ticket) return;
    // 티켓이 주소창·방문 기록에 남지 않게 지운다
    window.history.replaceState(window.history.state, '', window.location.pathname);

    let active = true;
    completeLogin(ticket).then(
      ({ token, returnTo: next }) => {
        if (!active) return;
        const opener = window.opener as Window | null;
        if (opener && !opener.closed) {
          const message: LoginMessage = {
            type: LOGIN_MESSAGE_TYPE,
            token: {
              accessToken: token.accessToken,
              tokenType: token.tokenType,
              expiresIn: token.expiresIn,
            },
          };
          opener.postMessage(message, window.location.origin);
          window.close();
          return;
        }
        navigate(next ?? paths.home, { replace: true });
      },
      (e: unknown) => {
        if (active) setError(e);
      },
    );
    return () => {
      active = false;
    };
  }, [navigate, ticket]);

  const content = error ? (
    <StateView
      kind="error"
      title="로그인을 마치지 못했습니다"
      error={error}
      actions={
        <Button variant="secondary" to={embedded ? paths.embedded.login : paths.home}>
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
