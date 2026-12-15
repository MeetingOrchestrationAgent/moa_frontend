import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { startWebexLogin } from '@/shared/auth/login';
import { env } from '@/shared/config/env';
import { Button, VideoIcon } from '@/shared/ui';
import styles from './LoginPage.module.css';

type LoginState = { status: 'idle' } | { status: 'pending' } | { status: 'error'; message: string };

/** E-01 MOA 시작하기. 로그인은 U01 → Webex 인가 → /auth/complete → 진입 화면으로 돌아온다. */
export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const expired = (location.state as { loginReason?: string } | null)?.loginReason === 'expired';
  const [state, setState] = useState<LoginState>({ status: 'idle' });

  async function login() {
    setState({ status: 'pending' });
    try {
      await startWebexLogin(env.loginMode, paths.embedded.entry);
      // 새 창 로그인이 끝나면 진입 화면에서 다시 확인한다 (redirect 는 여기까지 오지 않는다)
      navigate(paths.embedded.entry, { replace: true });
    } catch (e) {
      setState({
        status: 'error',
        message: e instanceof Error ? e.message : '로그인을 시작하지 못했습니다.',
      });
    }
  }

  const pending = state.status === 'pending';

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <div className={styles.orbWrap} aria-hidden="true">
          <span className={styles.glow} />
          <span className={styles.ring} />
          <div className={styles.orb}>
            <span className={`${styles.orbit} ${styles.o1}`}>
              <span className={`${styles.blob} ${styles.blobBlue}`} />
            </span>
            <span className={`${styles.orbit} ${styles.o2}`}>
              <span className={`${styles.blob} ${styles.blobCyan}`} />
            </span>
            <span className={`${styles.orbit} ${styles.o3}`}>
              <span className={`${styles.blob} ${styles.blobGreen}`} />
            </span>
            <span className={styles.shine} />
          </div>
        </div>

        <div className={styles.intro}>
          <p className={styles.tagline}>회의에 함께 참여하는 AI 에이전트</p>
          <h1 className={styles.title}>MOA</h1>
        </div>

        <div className={styles.actions}>
          <Button
            variant="primary"
            size="xl"
            pill
            block
            icon={<VideoIcon />}
            onClick={() => void login()}
            disabled={pending}
            aria-busy={pending}
          >
            {pending && env.loginMode === 'popup'
              ? '새 창에서 로그인하는 중…'
              : pending
                ? 'Webex 로그인으로 이동하는 중…'
                : 'Webex 계정으로 로그인하기'}
          </Button>
          <Button variant="outline" size="xl" pill block to={paths.embedded.signupConsent}>
            Webex 계정으로 회원가입하기
          </Button>
          {expired && state.status === 'idle' && (
            <p className={styles.notice} role="status">
              로그인이 만료되었습니다. 다시 로그인해 주세요.
            </p>
          )}
          {state.status === 'error' && (
            <p className={`${styles.notice} ${styles.error}`} role="alert">
              {state.message}
            </p>
          )}
        </div>
      </main>

      {/* TODO(B-13): 약관 화면이 정해지면 연결한다. 지금은 문서 주소가 없다. */}
      <p className={styles.footer}>
        <a href="#terms">이용약관</a> · <a href="#privacy">개인정보 처리방침</a>
      </p>
    </div>
  );
}
