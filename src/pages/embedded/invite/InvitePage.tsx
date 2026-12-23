import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import { joinMeeting, requestJoinByInvite, resolveMeetingInvite } from '@/shared/api/endpoints';
import { pendingInvite } from '@/shared/auth/pendingInvite';
import { startWebexLogin } from '@/shared/auth/login';
import { tokenStore } from '@/shared/auth/tokenStore';
import { env } from '@/shared/config/env';
import { needsSignup } from '@/shared/model';
import {
  BottomBar,
  Button,
  CheckIcon,
  Dots,
  Hint,
  LinkIcon,
  Screen,
  StateView,
  VideoIcon,
} from '@/shared/ui';
import { EmbeddedHeader } from '../EmbeddedHeader';
import { useInWebexMeeting, useMe } from '../signup/signupQueries';
import styles from '../join/JoinRequestPage.module.css';
import { INVITE_POLL_MS, inviteErrorKind, inviteStep, shouldPollInvite } from './inviteFlow';

const header = <EmbeddedHeader />;

/**
 * 회의 초대 링크 (/join/{code}).
 * 로그인 → (처음이면) 회원가입 → (멤버가 아니면) 참여 요청·승인 대기 → 회의 입장.
 * Webex 패널 안이면 회의 화면으로 바로 가고, 브라우저면 Webex 회의를 새 창으로 열면서 MOA 회의 화면으로 간다.
 */
export function InvitePage() {
  const { code = '' } = useParams();
  // 새 창 로그인은 페이지를 떠나지 않으므로 토큰을 받은 뒤 다시 그린다
  const [, setLoginTick] = useState(0);
  const hasToken = !!tokenStore.getAccessToken();
  const me = useMe();

  useEffect(() => {
    pendingInvite.save(code);
  }, [code]);

  if (!hasToken || (me.isError && isApiError(me.error) && me.error.status === 401)) {
    return <InviteLogin code={code} onLoggedIn={() => setLoginTick((n) => n + 1)} />;
  }
  if (me.isPending)
    return (
      <Screen header={header}>
        <StateView kind="loading" />
      </Screen>
    );
  if (me.isError) {
    return (
      <Screen header={header}>
        <StateView
          kind="error"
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
  if (needsSignup(me.data)) {
    return <InviteLogin code={code} signup onLoggedIn={() => setLoginTick((n) => n + 1)} />;
  }
  return <InviteMember code={code} />;
}

function InviteLogin({
  code,
  signup = false,
  onLoggedIn,
}: {
  code: string;
  signup?: boolean;
  onLoggedIn: () => void;
}) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function login() {
    setError(null);
    setBusy(true);
    pendingInvite.save(code);
    try {
      await startWebexLogin(env.loginMode, paths.invite(code));
      await qc.invalidateQueries({ queryKey: ['users', 'me'] });
      onLoggedIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : '로그인하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      header={header}
      bodyClassName={styles.body}
      footer={
        <BottomBar>
          <Button block size="lg" onClick={() => void login()} disabled={busy}>
            {signup ? '회원가입 마치기' : 'Webex 계정으로 로그인'}
          </Button>
          <Hint center>처음이면 로그인한 뒤 약관 동의로 가입이 이어집니다</Hint>
        </BottomBar>
      }
    >
      <div className={styles.intro}>
        <span className={styles.sentIcon} aria-hidden="true">
          <LinkIcon />
        </span>
        <h1 className={styles.h1}>회의에 초대받았습니다</h1>
        <p className={styles.lead}>
          {signup
            ? '약관 동의를 마치면 초대받은 회의로 이어서 들어갑니다.'
            : 'MOA 에 로그인하면 초대받은 회의로 들어갈 수 있습니다.'}
        </p>
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </Screen>
  );
}

function InviteMember({ code }: { code: string }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const key = ['meeting-invites', code] as const;

  const invite = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => resolveMeetingInvite(code, signal),
    retry: false,
    refetchInterval: (q) => (shouldPollInvite(q.state.data) ? INVITE_POLL_MS : false),
  });

  const request = useMutation({
    mutationFn: () => requestJoinByInvite(code),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  if (invite.isPending)
    return (
      <Screen header={header}>
        <StateView kind="loading" />
      </Screen>
    );

  if (invite.isError) {
    const kind = inviteErrorKind(invite.error);
    if (kind === 'unauthorized') {
      tokenStore.clear();
      return <InviteLogin code={code} onLoggedIn={() => void invite.refetch()} />;
    }
    if (kind !== 'other') pendingInvite.clear();
    const text = {
      'not-found': [
        '초대 링크를 찾을 수 없습니다',
        '링크가 정확한지 확인하거나 초대한 사람에게 새 링크를 요청해 주세요.',
      ],
      expired: [
        '초대 링크가 만료되었습니다',
        '초대 링크는 24시간 동안 쓸 수 있습니다. 초대한 사람에게 새 링크를 요청해 주세요.',
      ],
      ended: ['이미 끝난 회의입니다', '회의 기록은 프로젝트 멤버가 되면 MOA 에서 볼 수 있습니다.'],
      other: ['초대 정보를 불러오지 못했습니다', undefined],
    }[kind];
    return (
      <Screen header={header}>
        <StateView
          kind="error"
          title={text[0]}
          description={text[1]}
          error={kind === 'other' ? invite.error : undefined}
          actions={
            kind === 'other' ? (
              <Button variant="secondary" onClick={() => void invite.refetch()}>
                다시 시도
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => navigate(paths.embedded.projects)}>
                내 프로젝트로
              </Button>
            )
          }
        />
      </Screen>
    );
  }

  const step = inviteStep(invite.data);

  if (step.kind === 'ready') {
    return <InviteReady meetingId={step.meetingId} webexJoinUrl={step.webexJoinUrl} />;
  }

  if (step.kind === 'request') {
    const requestError =
      request.isError &&
      !(isApiError(request.error) && request.error.code === 'MEMBER_ALREADY_EXISTS')
        ? request.error
        : null;
    return (
      <Screen
        header={header}
        bodyClassName={styles.body}
        footer={
          <BottomBar>
            <Button block size="lg" onClick={() => request.mutate()} disabled={request.isPending}>
              {request.isPending ? '보내는 중…' : '참여 요청 보내기'}
            </Button>
            <Hint center>프로젝트 관리자가 수락하면 회의로 들어갑니다</Hint>
          </BottomBar>
        }
      >
        <div className={styles.intro}>
          <span className={styles.sentIcon} aria-hidden="true">
            <LinkIcon />
          </span>
          <h1 className={styles.h1}>프로젝트 참여가 필요합니다</h1>
          <p className={styles.lead}>
            이 회의는 프로젝트 멤버만 들어갈 수 있습니다. 참여 요청을 보내면 프로젝트 관리자에게
            알림이 갑니다.
          </p>
        </div>
        {requestError && (
          <p className={styles.error} role="alert">
            {isApiError(requestError) ? requestError.message : '요청을 보내지 못했습니다.'}
          </p>
        )}
      </Screen>
    );
  }

  if (step.kind === 'pending') {
    return (
      <Screen header={header} bodyClassName={styles.body}>
        <div className={`${styles.intro} ${styles.sent}`}>
          <span className={styles.sentIcon} aria-hidden="true">
            <CheckIcon />
          </span>
          <h1 className={styles.h1}>참여 요청을 보냈습니다</h1>
          <p className={styles.lead}>
            프로젝트 관리자가 수락하면 이 화면에서 바로 회의로 이어집니다.
          </p>
        </div>
        <div className={styles.status} role="status" aria-live="polite">
          <Dots />
          수락을 기다리는 중
        </div>
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <StateView
        kind="forbidden"
        title="참여 요청이 거절되었습니다"
        description="이 프로젝트에 참여하려면 프로젝트 관리자에게 직접 문의해 주세요."
        actions={
          <Button variant="secondary" onClick={() => navigate(paths.embedded.projects)}>
            내 프로젝트로
          </Button>
        }
      />
    </Screen>
  );
}

/** 멤버 확인이 끝난 뒤. 회의 참가자로 등록(A21)하고 회의 화면으로 보낸다 */
function InviteReady({
  meetingId,
  webexJoinUrl,
}: {
  meetingId: string;
  webexJoinUrl: string | null;
}) {
  const navigate = useNavigate();
  const inWebex = useInWebexMeeting();
  const join = useQuery({
    queryKey: ['meetings', meetingId, 'participants', 'me'],
    queryFn: ({ signal }) => joinMeeting(meetingId, signal),
    retry: false,
    staleTime: Infinity,
  });
  const meetingPath = paths.embedded.meetingChat(meetingId);

  useEffect(() => {
    if (join.isSuccess) pendingInvite.clear();
  }, [join.isSuccess]);

  // Webex 패널 안: 이미 그 회의에 있으므로 MOA 회의 화면으로 바로 간다
  useEffect(() => {
    if (join.isSuccess && inWebex.data === true) navigate(meetingPath, { replace: true });
  }, [join.isSuccess, inWebex.data, navigate, meetingPath]);

  if (join.isPending || (join.isSuccess && inWebex.data === true)) {
    return (
      <Screen header={header}>
        <StateView kind="loading" title="회의에 들어가는 중입니다" />
      </Screen>
    );
  }
  if (join.isError) {
    return (
      <Screen header={header}>
        <StateView
          kind="error"
          title="회의에 들어가지 못했습니다"
          error={join.error}
          actions={
            <Button variant="secondary" onClick={() => void join.refetch()}>
              다시 시도
            </Button>
          }
        />
      </Screen>
    );
  }

  function openBoth() {
    if (webexJoinUrl) window.open(webexJoinUrl, '_blank', 'noopener,noreferrer');
    navigate(meetingPath, { replace: true });
  }

  return (
    <Screen
      header={header}
      bodyClassName={styles.body}
      footer={
        <BottomBar>
          {webexJoinUrl ? (
            <>
              <Button block size="lg" onClick={openBoth}>
                <VideoIcon /> Webex 회의 참가하고 MOA 열기
              </Button>
              <Button
                block
                variant="secondary"
                onClick={() => navigate(meetingPath, { replace: true })}
              >
                MOA 회의 화면만 열기
              </Button>
            </>
          ) : (
            <Button block size="lg" onClick={() => navigate(meetingPath, { replace: true })}>
              MOA 회의 화면 열기
            </Button>
          )}
          <Hint center>Webex 회의는 새 창에서 열리고, 이 창에는 MOA 가 열립니다</Hint>
        </BottomBar>
      }
    >
      <div className={`${styles.intro} ${styles.sent}`}>
        <span className={styles.sentIcon} aria-hidden="true">
          <CheckIcon />
        </span>
        <h1 className={styles.h1}>회의에 들어갈 준비가 되었습니다</h1>
        <p className={styles.lead}>
          Webex 회의와 MOA 를 함께 열어 회의 중 AI 채팅과 실시간 전사를 볼 수 있습니다.
        </p>
      </div>
    </Screen>
  );
}
