import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import { tokenStore } from '@/shared/auth/tokenStore';
import { displayName, needsSignup, type User } from '@/shared/model';
import {
  Avatar,
  BottomBar,
  Button,
  Checkbox,
  cx,
  Hint,
  PageHeader,
  Screen,
  StateView,
  StatusDot,
} from '@/shared/ui';
import styles from './SignupConsentPage.module.css';
import { meKey, useAgreementsMutation, useMe } from './signupQueries';
import { TermsDialog } from './TermsDialog';
import { allAgreed, noneAgreed, requiredAgreed, TERMS, toggleAll, type Agreements } from './terms';

/**
 * E-01a 회원가입 · 약관 동의 (B-13). Webex 로그인(U01~U03)을 마친 뒤, 약관에 아직 동의하지 않은 사용자가 온다.
 * 동의 없이 '처음으로' 나가면 로그아웃한다. 다음에 로그인하면 진입 화면이 다시 이리로 보낸다.
 */
export function SignupConsentPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useMe();

  const leave = () => {
    tokenStore.clear();
    qc.removeQueries({ queryKey: meKey });
    navigate(paths.embedded.login, { replace: true });
  };
  const header = <PageHeader back={{ onClick: leave, label: '처음으로' }} />;

  if (!tokenStore.getAccessToken()) return <Navigate to={paths.embedded.login} replace />;
  if (me.isPending) {
    return (
      <Screen header={header}>
        <StateView kind="loading" description="계정 정보를 불러오는 중입니다" />
      </Screen>
    );
  }
  if (me.isError) {
    if (isApiError(me.error) && me.error.status === 401) {
      tokenStore.clear();
      return <Navigate to={paths.embedded.login} replace state={{ loginReason: 'expired' }} />;
    }
    return (
      <Screen header={header}>
        <StateView
          kind="error"
          title="계정 정보를 불러오지 못했습니다"
          error={me.error}
          actions={
            <Button variant="secondary" onClick={() => void me.refetch()}>
              다시 시도
            </Button>
          }
        />
      </Screen>
    );
  }
  return <ConsentForm user={me.data} header={header} />;
}

function ConsentForm({ user, header }: { user: User; header: React.ReactNode }) {
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState<Agreements>(noneAgreed);
  const [doc, setDoc] = useState<string | null>(null);
  const save = useAgreementsMutation();

  // 이미 가입을 마친 사용자 (저장 직후는 완료 화면으로 가는 중이라 제외)
  if (!needsSignup(user) && !save.isSuccess) {
    return <Navigate to={paths.embedded.entry} replace />;
  }

  const canSubmit = requiredAgreed(agreed) && !save.isPending;
  const submit = () => {
    if (!canSubmit) return;
    save.mutate(agreed, {
      onSuccess: () => navigate(paths.embedded.signupDone, { replace: true }),
    });
  };
  const errorText = save.error
    ? isApiError(save.error)
      ? save.error.message
      : '가입하지 못했습니다. 다시 시도해 주세요.'
    : null;
  const name = displayName(user);

  return (
    <Screen
      header={header}
      bodyClassName={styles.body}
      footer={
        <BottomBar>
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

      <div className={styles.account}>
        <Avatar name={name} size={36} decorative />
        <span className={styles.accountText}>
          <span className={styles.accountName}>{name}</span>
          {user.email && <span className={styles.accountEmail}>{user.email}</span>}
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
