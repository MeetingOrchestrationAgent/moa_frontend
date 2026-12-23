import { useState } from 'react';
import { Outlet, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import type { MeetingDetail, ProjectRole } from '@/shared/model';
import { Button, ConfirmDialog, Screen, StateView, type MenuItem } from '@/shared/ui';
import { AgentPanel } from './AgentPanel';
import { CollectionPanel } from './CollectionPanel';
import { ConnectionBanner } from './ConnectionBanner';
import { useMeetingLive } from './live/useMeetingLive';
import { useMeetingEventStream } from './live/useMeetingEventStream';
import { isMeetingLive, type MeetingOutletContext } from './meetingContext';
import { ConsentScreen } from './ConsentScreen';
import { MeetingHeader } from './MeetingHeader';
import styles from './MeetingLayout.module.css';
import {
  useConsentMutation,
  useCreateInvite,
  useEndMeeting,
  useMeetingDetail,
  useProject,
} from './meetingQueries';
import { agentNotice, collectionNotice } from './meetingStatus';
import { EmbeddedHeader } from '../EmbeddedHeader';
import { InviteLinkDialog } from './InviteLinkDialog';
import { canCreateInvite } from './inviteRules';

/**
 * meetings/:meetingId 공통 틀 (B-11). A02 로 회의 상태를 읽고
 * - 진행 중인 회의에 아직 동의하지 않았으면(PENDING) 동의 화면을 먼저 보여 주고
 * - 그 밖에는 회의 머리(상태 줄·탭) + 수집 안내 + 탭 화면(Outlet)을 보여 준다.
 * 진행 중인 회의는 W01 로 상태·전사·문답을 실시간으로 고친다 (B-12, useMeetingLive).
 */
export function MeetingLayout() {
  const { meetingId = '' } = useParams();
  const meeting = useMeetingDetail(meetingId);
  const project = useProject(meeting.data?.projectId);
  const projectName = project.data?.name ?? null;

  if (meeting.isPending) {
    return (
      <Screen header={<EmbeddedHeader back={{ to: paths.embedded.projects, label: '프로젝트' }} />}>
        <StateView kind="loading" description="회의 정보를 불러오는 중입니다" />
      </Screen>
    );
  }

  if (meeting.isError) {
    const status = isApiError(meeting.error) ? meeting.error.status : 0;
    return (
      <Screen header={<EmbeddedHeader back={{ to: paths.embedded.projects, label: '프로젝트' }} />}>
        {status === 403 ? (
          <StateView
            kind="forbidden"
            title="이 회의를 볼 수 있는 권한이 없습니다"
            description="프로젝트 멤버만 회의 기록을 볼 수 있습니다."
          />
        ) : status === 404 ? (
          <StateView
            kind="empty"
            title="회의를 찾을 수 없습니다"
            description="삭제되었거나 주소가 잘못되었습니다."
          />
        ) : (
          <StateView
            kind="error"
            title="회의 정보를 불러오지 못했습니다"
            error={meeting.error}
            actions={
              <Button variant="secondary" onClick={() => void meeting.refetch()}>
                다시 시도
              </Button>
            }
          />
        )}
      </Screen>
    );
  }

  return (
    <MeetingView
      meeting={meeting.data}
      projectName={projectName}
      projectRole={project.data?.myRole ?? null}
    />
  );
}

function MeetingView({
  meeting,
  projectName,
  projectRole,
}: {
  meeting: MeetingDetail;
  projectName: string | null;
  projectRole: ProjectRole | null;
}) {
  const [reconsent, setReconsent] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const invite = useCreateInvite(meeting.meetingId);
  const end = useEndMeeting(meeting);
  const consent = useConsentMutation(meeting.meetingId);
  // moa_backend 는 SSE 하나(useMeetingEventStream), 가짜 데이터는 티켓 + WebSocket(useMeetingLive) 으로 연결한다
  const wsConnection = useMeetingLive(meeting);
  const sseConnection = useMeetingEventStream(meeting);
  const connection = sseConnection ?? wsConnection;
  const live = isMeetingLive(meeting);

  if (live && (meeting.myConsent === 'PENDING' || reconsent)) {
    return (
      <ConsentScreen
        meeting={meeting}
        projectName={projectName}
        onClose={meeting.myConsent === 'PENDING' ? undefined : () => setReconsent(false)}
      />
    );
  }

  const menuItems: MenuItem[] =
    live && meeting.myConsent === 'ACCEPTED'
      ? [{ label: '음성 수집 동의 철회', danger: true, onSelect: () => setConfirmRevoke(true) }]
      : [];

  if (live && meeting.myRole === 'HOST') {
    menuItems.push({ label: 'MOA 회의 종료', danger: true, onSelect: () => setConfirmEnd(true) });
  }

  // AI 가 연결되지 않았으면 AI 안내를 먼저 보여 준다. 내 동의 문제(다시 동의하기)는 함께 보여 준다
  const agent = agentNotice(meeting);
  const collection = collectionNotice(meeting);
  const showCollection = !!collection && (!agent || collection.reconsent);
  const showBanner = connection === 'reconnecting' || connection === 'failed';
  const context: MeetingOutletContext = { meeting };
  // 열 때마다 새 링크를 받는다 (StrictMode 에서 두 번 만들지 않도록 effect 가 아니라 클릭에서 요청)
  const openInvite = () => {
    setInviteOpen(true);
    invite.mutate();
  };

  return (
    <Screen
      header={
        <MeetingHeader
          meeting={meeting}
          projectName={projectName}
          menuItems={menuItems}
          onInvite={canCreateInvite(meeting, projectRole) ? openInvite : undefined}
        />
      }
      flush
      bodyClassName={styles.body}
    >
      {(showBanner || agent || showCollection) && (
        <div className={styles.notices}>
          <ConnectionBanner state={connection} />
          {agent && <AgentPanel meeting={meeting} notice={agent} />}
          {showCollection && (
            <CollectionPanel meeting={meeting} onReconsent={() => setReconsent(true)} />
          )}
        </div>
      )}
      <Outlet context={context} />
      <InviteLinkDialog
        open={inviteOpen}
        invite={invite.data}
        pending={invite.isPending}
        error={invite.error}
        onRenew={() => invite.mutate()}
        onClose={() => {
          setInviteOpen(false);
          invite.reset();
        }}
      />
      <ConfirmDialog
        open={confirmEnd}
        title="MOA 회의를 종료할까요?"
        description="음성 수집을 멈추고 지금까지 저장된 전사를 회의 기록으로 남깁니다."
        confirmLabel="회의 종료"
        danger
        pending={end.isPending}
        error={end.isError ? '회의를 종료하지 못했습니다. 다시 시도해 주세요.' : null}
        onCancel={() => {
          end.reset();
          setConfirmEnd(false);
        }}
        onConfirm={() => end.mutate(undefined, { onSuccess: () => setConfirmEnd(false) })}
      />
      <ConfirmDialog
        open={confirmRevoke}
        title="음성 수집 동의를 철회할까요?"
        description="철회하면 이 회의의 음성 수집이 바로 멈춥니다. 다시 동의하면 회의 관리자가 수집을 재개할 수 있습니다."
        confirmLabel="철회"
        danger
        pending={consent.isPending}
        error={consent.isError ? '철회하지 못했습니다. 다시 시도해 주세요.' : null}
        onCancel={() => {
          consent.reset();
          setConfirmRevoke(false);
        }}
        onConfirm={() => consent.mutate('REVOKED', { onSuccess: () => setConfirmRevoke(false) })}
      />
    </Screen>
  );
}
