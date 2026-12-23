import { useState } from 'react';
import { Navigate } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import { pendingInvite } from '@/shared/auth/pendingInvite';
import { tokenStore } from '@/shared/auth/tokenStore';
import { displayName, needsSignup } from '@/shared/model';
import { Button, CheckIcon, MoaMark, StateView } from '@/shared/ui';
import styles from './SignupDonePage.module.css';
import { useInWebexMeeting, useMe } from './signupQueries';

const PROVIDER_LABEL: Record<string, string> = { WEBEX: 'Webex 계정' };

/**
 * E-01b 회원가입 완료 (B-13).
 * Webex 회의 안에서 가입했으면 '회의로 돌아가기'를 주 버튼으로 둔다 (디자인에 없는 버튼, 이슈 #15 에서 정함).
 */
export function SignupDonePage() {
  const me = useMe();
  const inMeeting = useInWebexMeeting().data === true;
  // 초대 링크에서 가입을 시작했으면 그 초대로 이어간다
  const [inviteCode] = useState(() => pendingInvite.get());

  if (!tokenStore.getAccessToken()) return <Navigate to={paths.embedded.login} replace />;
  if (me.isPending) {
    return (
      <div className={styles.page}>
        <StateView kind="loading" />
      </div>
    );
  }
  if (me.isError) {
    if (isApiError(me.error) && me.error.status === 401) {
      tokenStore.clear();
      return <Navigate to={paths.embedded.login} replace state={{ loginReason: 'expired' }} />;
    }
    return (
      <div className={styles.page}>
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
      </div>
    );
  }
  const user = me.data;
  if (needsSignup(user)) return <Navigate to={paths.embedded.signupConsent} replace />;

  return (
    <div className={styles.page}>
      <div className={styles.brand}>
        <MoaMark variant="md" />
        <span className={styles.brandName}>MOA</span>
      </div>

      <main className={styles.main}>
        <span className={styles.check} aria-hidden="true">
          <CheckIcon size={20} />
        </span>
        <div className={styles.text}>
          <h1 className={styles.title}>회원가입이 완료되었습니다</h1>
          <p className={styles.lead}>
            {displayName(user)} 님, 이제 Webex 회의에서 MOA를 사용할 수 있습니다.
          </p>
        </div>
        <dl className={styles.info}>
          {user.email && (
            <div className={styles.row}>
              <dt>계정</dt>
              <dd>{user.email}</dd>
            </div>
          )}
          <div className={styles.row}>
            <dt>가입 방식</dt>
            <dd>{PROVIDER_LABEL[user.authProvider] ?? user.authProvider}</dd>
          </div>
        </dl>
      </main>

      <div className={styles.actions}>
        {inviteCode ? (
          <Button variant="primary" size="xl" block to={paths.invite(inviteCode)} replace>
            초대받은 회의로 계속
          </Button>
        ) : inMeeting ? (
          <Button variant="primary" size="xl" block to={paths.embedded.entry} replace>
            회의로 돌아가기
          </Button>
        ) : (
          // TODO(B-15): 프로젝트 만들기 대화상자를 바로 연다
          <Button variant="primary" size="xl" block to={paths.embedded.projects} replace>
            첫 프로젝트 만들기
          </Button>
        )}
        <Button variant="secondary" size="xl" block to={paths.embedded.projects} replace>
          프로젝트 목록으로
        </Button>
      </div>
    </div>
  );
}
