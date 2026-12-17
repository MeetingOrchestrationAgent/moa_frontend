import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { startWebexLogin } from '@/shared/auth/login';
import { env } from '@/shared/config/env';
import { Button, VideoIcon } from '@/shared/ui';
import { TermsDialog } from './signup/TermsDialog';
import styles from './LoginPage.module.css';

type LoginState =
  | { status: 'idle' }
  | { status: 'pending'; via: 'login' | 'signup' }
  | { status: 'error'; message: string };

/**
 * E-01 MOA 시작하기. 로그인은 U01 → Webex 인가 → /auth/complete → 진입 화면으로 돌아온다.
 * 회원가입도 같은 Webex 로그인으로 시작한다. 처음 로그인한 사용자는 콜백이 status=SIGNUP 으로 돌아와
 * 약관 동의(E-01a)로 가고, 동의하면 가입과 함께 토큰을 받는다 (B-13, 이슈 #26).
 */
export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const loginReason = (location.state as { loginReason?: string } | null)?.loginReason;
  const expired = loginReason === 'expired';
  const loggedOut = loginReason === 'logout';
  const [state, setState] = useState<LoginState>({ status: 'idle' });
  const [doc, setDoc] = useState<string | null>(null);

  async function login(via: 'login' | 'signup') {
    setState({ status: 'pending', via });
    try {
      const { signedUp } = await startWebexLogin(env.loginMode, paths.embedded.entry);
      // 새 창 로그인이 끝나면 진입 화면에서 다시 확인한다 (redirect 는 여기까지 오지 않는다).
      // 새 창에서 가입까지 마쳤으면 가입 완료(E-01b)를 먼저 보여 준다.
      navigate(signedUp ? paths.embedded.signupDone : paths.embedded.entry, { replace: true });
    } catch (e) {
      setState({
        status: 'error',
        message: e instanceof Error ? e.message : '로그인을 시작하지 못했습니다.',
      });
    }
  }

  const pending = state.status === 'pending';
  const pendingLabel = (via: 'login' | 'signup') =>
    state.status === 'pending' && state.via === via
      ? env.loginMode === 'popup'
        ? '새 창에서 로그인하는 중…'
        : 'Webex 로그인으로 이동하는 중…'
      : null;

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
            onClick={() => void login('login')}
            disabled={pending}
            aria-busy={pending}
          >
            {pendingLabel('login') ?? 'Webex 계정으로 로그인하기'}
          </Button>
          <Button
            variant="outline"
            size="xl"
            pill
            block
            onClick={() => void login('signup')}
            disabled={pending}
            aria-busy={pending}
          >
            {pendingLabel('signup') ?? 'Webex 계정으로 회원가입하기'}
          </Button>
          {expired && state.status === 'idle' && (
            <p className={styles.notice} role="status">
              로그인이 만료되었습니다. 다시 로그인해 주세요.
            </p>
          )}
          {loggedOut && state.status === 'idle' && (
            <p className={styles.notice} role="status">
              로그아웃했습니다.
            </p>
          )}
          {state.status === 'error' && (
            <p className={`${styles.notice} ${styles.error}`} role="alert">
              {state.message}
            </p>
          )}
        </div>
      </main>

      <p className={styles.footer}>
        <button type="button" className={styles.footerLink} onClick={() => setDoc('이용약관')}>
          이용약관
        </button>{' '}
        ·{' '}
        <button
          type="button"
          className={styles.footerLink}
          onClick={() => setDoc('개인정보 처리방침')}
        >
          개인정보 처리방침
        </button>
      </p>
      <TermsDialog title={doc} onClose={() => setDoc(null)} />
    </div>
  );
}
