import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import { displayName, type JoinTarget, type User } from '@/shared/model';
import {
  AppHeader,
  BottomBar,
  Button,
  cx,
  Dots,
  Hint,
  PersonChip,
  Screen,
  SendIcon,
  StateView,
  StatusDot,
  VideoIcon,
} from '@/shared/ui';
import { isWebexContextError } from '@/shared/webex/WebexContextError';
import { errorText } from '../project/projectRules';
import { useMe } from '../signup/signupQueries';
import { useLogout } from '../useLogout';
import { useCancelJoinRequest, useJoinTarget, useSendJoinRequest } from './joinQueries';
import { formatClock, joinStep } from './joinRules';
import styles from './JoinRequestPage.module.css';

/**
 * E-06 프로젝트 참여 요청 · E-06a 요청 완료 (B-16).
 * 연결된 회의에서 프로젝트 멤버가 아니면(A03 403) 진입이 이 화면으로 보낸다.
 * 수락을 기다리는 동안 다시 조회하고, 수락되면 회의 화면으로 이동한다.
 */
export function JoinRequestPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useMe();
  const logout = useLogout();
  const join = useJoinTarget();
  const send = useSendJoinRequest();
  const cancel = useCancelJoinRequest();

  const step = join.data ? joinStep(join.data.target) : null;
  const alreadyMember = isApiError(join.error) && join.error.code === 'ALREADY_MEMBER';
  const to = step?.kind === 'accepted' ? step.to : alreadyMember ? paths.embedded.entry : null;

  useEffect(() => {
    if (!to) return;
    // 멤버가 됐으니 이전에 확인한 회의 등록 상태(403)는 버린다
    void qc.invalidateQueries({ queryKey: ['webex', 'current-meeting'] });
    navigate(to, { replace: true });
  }, [navigate, qc, to]);

  // 로그인 전(Webex 밖 등)이면 아바타를 숨기고, 불러오는 중이면 빈 아바타
  const header = (
    <AppHeader
      userName={me.data ? displayName(me.data) : me.isLoading ? null : undefined}
      account={me.data ? { email: me.data.email, onLogout: logout } : undefined}
    />
  );

  if (join.isPending || to) {
    return (
      <Screen header={header}>
        <StateView
          kind="loading"
          description={
            step?.kind === 'accepted'
              ? '참여 요청이 수락되었습니다. 회의로 이동합니다'
              : '참여 요청 정보를 불러오는 중입니다'
          }
        />
      </Screen>
    );
  }

  if (join.isError) {
    // WebexContextError 와 Error 는 모양이 같아 좁히면 never 가 되므로 unknown 으로 본다
    const err: unknown = join.error;
    let body;
    if (isWebexContextError(err)) {
      body = (
        <StateView
          kind="info"
          icon={<VideoIcon size={20} />}
          title="Webex 회의 안에서 열어 주세요"
          description="참여 요청은 프로젝트에 연결된 Webex 회의 안에서 보낼 수 있습니다."
        />
      );
    } else if (isApiError(err) && err.status === 404) {
      body = (
        <StateView
          kind="empty"
          title="이 회의는 프로젝트에 연결되지 않았습니다"
          description="참여를 요청할 프로젝트가 없습니다. 내 프로젝트에서 회의를 연결할 수 있습니다."
          actions={
            <Button variant="secondary" to={paths.embedded.projects}>
              프로젝트 목록
            </Button>
          }
        />
      );
    } else {
      body = (
        <StateView
          kind="error"
          title="참여 요청 정보를 불러오지 못했습니다"
          error={join.error}
          actions={
            <Button variant="secondary" onClick={() => void join.refetch()}>
              다시 시도
            </Button>
          }
        />
      );
    }
    return <Screen header={header}>{body}</Screen>;
  }

  const { target, webexMeetingRef } = join.data;

  if (step?.kind === 'pending') {
    return (
      <Screen
        header={header}
        bodyClassName={styles.body}
        footer={
          <BottomBar>
            <Button
              variant="secondary"
              size="xl"
              block
              disabled={cancel.isPending}
              aria-busy={cancel.isPending}
              onClick={() => cancel.mutate(step.request)}
            >
              요청 취소
            </Button>
            {cancel.isError && (
              <p className={styles.error} role="alert">
                {errorText(cancel.error)}
              </p>
            )}
          </BottomBar>
        }
      >
        <div className={cx(styles.intro, styles.sent)}>
          <span className={styles.sentIcon} aria-hidden="true">
            <SendIcon size={20} strokeWidth={1.8} />
          </span>
          <h1 className={styles.h1}>참여 요청을 보냈습니다</h1>
          <p className={styles.lead}>
            {ownerName(target)} 님이나 관리자가 수락하면 이 화면에서 바로 회의로 이동합니다.
          </p>
        </div>
        <div className={styles.status} role="status">
          <Dots />
          수락 대기 중 · {formatClock(step.request.requestedAt)} 요청
        </div>
        <JoinCard target={target} me={me.data} />
      </Screen>
    );
  }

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
            disabled={send.isPending}
            aria-busy={send.isPending}
            onClick={() => send.mutate(webexMeetingRef)}
          >
            참여 요청 보내기
          </Button>
          {send.isError ? (
            <p className={styles.error} role="alert">
              {errorText(send.error)}
            </p>
          ) : (
            <Hint center>소유자나 관리자가 수락하면 바로 회의로 이동합니다.</Hint>
          )}
        </BottomBar>
      }
    >
      <div className={styles.intro}>
        <h1 className={styles.h1}>프로젝트 참여 요청</h1>
        <p className={styles.lead}>
          이 회의는 아래 프로젝트에 연결되어 있습니다. 프로젝트 멤버만 AI 채팅과 전사 기록을 볼 수
          있습니다.
        </p>
      </div>
      {step?.kind === 'form' && step.rejected && (
        <p className={styles.notice} role="status">
          이전 참여 요청이 거절되었습니다. 필요하면 다시 요청할 수 있습니다.
        </p>
      )}
      <JoinCard target={target} me={me.data} />
    </Screen>
  );
}

const ownerName = (t: JoinTarget) => t.owner.nickname || '소유자';

function JoinCard({ target, me }: { target: JoinTarget; me: User | undefined }) {
  const live = target.meeting.meetingStatus === 'ACTIVE';
  return (
    <section className={styles.card} aria-label="참여 요청 내용">
      <div className={styles.cardTop}>
        <span className={styles.label}>프로젝트</span>
        <span className={styles.projectName}>{target.project.name}</span>
      </div>
      <dl className={styles.facts}>
        <dt>소유자</dt>
        <dd>
          <PersonChip name={ownerName(target)} />
        </dd>
        <dt>{live ? '현재 회의' : '회의'}</dt>
        <dd className={styles.meeting}>
          <StatusDot tone={live ? 'success' : 'neutral'} />
          {target.meeting.title}
        </dd>
        <dt>요청자</dt>
        <dd className={styles.requester}>
          <span>
            <PersonChip name={me ? displayName(me) : '나'} />
          </span>
          {me?.email && <span className={styles.email}>{me.email} · Webex 계정</span>}
        </dd>
      </dl>
    </section>
  );
}
