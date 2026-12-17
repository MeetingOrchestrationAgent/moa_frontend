import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import { handOffToOpener } from '@/shared/auth/login';
import { signupTicketStore } from '@/shared/auth/signupTicket';
import { tokenStore } from '@/shared/auth/tokenStore';
import {
  Avatar,
  BottomBar,
  Button,
  Checkbox,
  cx,
  Hint,
  PageHeader,
  Screen,
  StatusDot,
} from '@/shared/ui';
import styles from './SignupConsentPage.module.css';
import { useSignupMutation } from './signupQueries';
import { TermsDialog } from './TermsDialog';
import { allAgreed, noneAgreed, requiredAgreed, TERMS, toggleAll, type Agreements } from './terms';

/** 가입 티켓이 만료됐거나 다른 브라우저 세션의 것이다 → 처음부터 다시 로그인해야 한다 */
function isTicketError(e: unknown): boolean {
  return isApiError(e) && (e.status === 401 || e.code === 'INVALID_LOGIN_TICKET');
}

/**
 * E-01a 회원가입 · 약관 동의 (B-13, 이슈 #26).
 * Webex 로그인 콜백이 status=SIGNUP 으로 돌아온 신규 사용자가 온다. 가입 티켓과 동의 항목을 보내면(POST /auth/signup)
 * 가입이 끝나고 MOA 토큰을 받는다. 새 창 로그인이었으면 토큰을 패널에 넘기고 창을 닫는다.
 * 동의 없이 '처음으로' 나가면 티켓을 버린다. 다음에 로그인하면 다시 SIGNUP 으로 돌아온다.
 */
export function SignupConsentPage() {
  const navigate = useNavigate();
  const [ticket] = useState(() => signupTicketStore.get());
  const [agreed, setAgreed] = useState<Agreements>(noneAgreed);
  const [doc, setDoc] = useState<string | null>(null);
  const save = useSignupMutation();

  const leave = () => {
    signupTicketStore.clear();
    // 새 창이면 닫는다 (패널은 '로그인 창이 닫혔습니다'를 보여 준다)
    const opener = window.opener as Window | null;
    if (opener && !opener.closed) {
      window.close();
      return;
    }
    navigate(paths.embedded.login, { replace: true });
  };
  const header = <PageHeader back={{ onClick: leave, label: '처음으로' }} />;

  // 가입 중인 사용자가 아니다: 이미 로그인했으면 진입 화면, 아니면 로그인
  if (!ticket && !save.isSuccess) {
    return (
      <Navigate
        to={tokenStore.getAccessToken() ? paths.embedded.entry : paths.embedded.login}
        replace
      />
    );
  }

  const ticketExpired = isTicketError(save.error);
  const canSubmit = !!ticket && requiredAgreed(agreed) && !save.isPending && !ticketExpired;
  const submit = () => {
    if (!canSubmit || !ticket) return;
    save.mutate(
      { ticket, agreements: agreed },
      {
        onSuccess: (token) => {
          if (handOffToOpener(token, true)) return;
          navigate(paths.embedded.signupDone, { replace: true });
        },
        onError: (e) => {
          if (isTicketError(e)) signupTicketStore.clear();
        },
      },
    );
  };
  const errorText = save.error
    ? ticketExpired
      ? '가입 확인 시간이 지났습니다. 처음부터 다시 로그인해 주세요.'
      : isApiError(save.error)
        ? save.error.message
        : '가입하지 못했습니다. 다시 시도해 주세요.'
    : null;

  return (
    <Screen
      header={header}
      bodyClassName={styles.body}
      footer={
        <BottomBar>
          {ticketExpired ? (
            <Button variant="primary" size="xl" block onClick={leave}>
              다시 로그인
            </Button>
          ) : (
            <Button
              variant="primary"
              size="xl"
              block
              disabled={!canSubmit}
              aria-busy={save.isPending}
              onClick={submit}
            >
              동의하고 가입하기
            </Button>
          )}
          {errorText ? (
            <p className={styles.error} role="alert">
              {errorText}
            </p>
          ) : (
            <Hint center>필수 항목에 모두 동의해야 가입할 수 있습니다.</Hint>
          )}
        </BottomBar>
      }
    >
      <div className={styles.intro}>
        <span className={styles.eyebrow}>회원가입 · 약관 동의</span>
        <h1 className={styles.title}>서비스 이용에 동의해 주세요</h1>
      </div>

      {/* TODO(명세): 가입 전에는 이름·이메일을 받을 API 가 없어 계정 이름 대신 Webex 계정 확인만 보여 준다 (이슈 #26) */}
      <div className={styles.account}>
        <Avatar name="Webex" size={36} decorative />
        <span className={styles.accountText}>
          <span className={styles.accountName}>Webex 계정</span>
        </span>
        <span className={styles.verified}>
          <StatusDot tone="success" />
          Webex 계정 확인됨
        </span>
      </div>

      <fieldset className={styles.terms}>
        <legend className={styles.srOnly}>약관 동의</legend>
        <Checkbox
          className={styles.all}
          checked={allAgreed(agreed)}
          onChange={() => setAgreed((a) => toggleAll(a))}
        >
          <span className={styles.allRow}>
            <span className={styles.allLabel}>전체 동의</span>
            <span className={styles.allNote}>선택 항목 포함</span>
          </span>
        </Checkbox>
        {TERMS.map((t) => (
          <div key={t.key} className={styles.term}>
            <Checkbox
              className={styles.termCheck}
              checked={agreed[t.key]}
              onChange={(e) => {
                const value = e.target.checked;
                setAgreed((a) => ({ ...a, [t.key]: value }));
              }}
            >
              <span>
                <span className={cx(styles.badge, !t.required && styles.optional)}>
                  {t.required ? '[필수]' : '[선택]'}
                </span>{' '}
                {t.title}
              </span>
              {t.description && <span className={styles.description}>{t.description}</span>}
            </Checkbox>
            <button
              type="button"
              className={styles.view}
              onClick={() => setDoc(t.title.replace(/ 동의$/, ''))}
              aria-label={`${t.title} 보기`}
            >
              보기
            </button>
          </div>
        ))}
      </fieldset>
      <TermsDialog title={doc} onClose={() => setDoc(null)} />
    </Screen>
  );
}
