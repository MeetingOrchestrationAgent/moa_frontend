import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import type { Meeting, Project } from '@/shared/model';
import {
  AvatarStack,
  Button,
  ChevronRightIcon,
  cx,
  IconButton,
  Screen,
  SettingsIcon,
  StateView,
  StatusDot,
  VideoIcon,
} from '@/shared/ui';
import { formatDateTime } from '../meeting/meetingStatus';
import styles from './Project.module.css';
import { MeetingTitleDialog } from './MeetingTitleDialog';
import { ProjectGate } from './ProjectGate';
import {
  useCurrentWebexMeeting,
  useMembers,
  useProjectMeetings,
  useRegisterMeeting,
} from './projectQueries';
import {
  defaultMeetingTitle,
  MEETING_STATUS_LABEL,
  meetingTarget,
  memberSummary,
  sortMeetings,
  sortMembers,
} from './projectRules';
import { EmbeddedHeader } from '../EmbeddedHeader';

/** E-02b 프로젝트 상세 (B-15) */
export function ProjectDetailPage() {
  return (
    <ProjectGate back={() => ({ to: paths.embedded.projects, label: '프로젝트' })}>
      {(project) => <ProjectDetail project={project} />}
    </ProjectGate>
  );
}

function ProjectDetail({ project }: { project: Project }) {
  return (
    <Screen
      header={<EmbeddedHeader back={{ to: paths.embedded.projects, label: '프로젝트' }} />}
      bodyClassName={cx(styles.page, styles.detail)}
    >
      <div className={styles.block}>
        <div className={styles.titleRow}>
          <h1 className={styles.h1}>{project.name}</h1>
          <IconButton to={paths.embedded.projectSettings(project.projectId)} label="프로젝트 설정">
            <SettingsIcon />
          </IconButton>
        </div>
        {/* TODO(명세): 디자인의 프로젝트 설명은 Project 에 없다 (이슈 #19) */}
        <ConnectMeeting project={project} />
        <Members projectId={project.projectId} />
      </div>
      {/* TODO(명세): 디자인의 "목표 및 제약사항"은 Project 에 없다. 명세에 추가되면 넣는다 (이슈 #19) */}
      <Meetings projectId={project.projectId} />
    </Screen>
  );
}

/**
 * 현재 Webex 회의 연결 (A01). Webex 회의 안에서 열렸고 그 회의가 아직 등록되지 않았을 때만 보인다.
 * 누르면 회의 이름을 정하고(기본 "{프로젝트 이름}의 {n}번째 회의"), 등록하면 그 회의의 AI 채팅(E-03)으로 간다.
 * 호스트 확인은 서버가 한다.
 */
function ConnectMeeting({ project }: { project: Project }) {
  const current = useCurrentWebexMeeting();
  const meetings = useProjectMeetings(project.projectId);
  const register = useRegisterMeeting(project.projectId);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [joinUrl, setJoinUrl] = useState('');
  const c = current.data;
  if (c?.kind !== 'unregistered') return null;
  const validUrl =
    !joinUrl.trim() || /^https:\/\/(?:[a-z0-9-]+\.)*webex\.com\//i.test(joinUrl.trim());

  return (
    <div className={styles.block}>
      <label>
        Webex 참가 링크 (선택)
        <input
          className={styles.input}
          type="url"
          value={joinUrl}
          onChange={(event) => setJoinUrl(event.target.value)}
          aria-invalid={!validUrl}
        />
      </label>
      {!validUrl && (
        <span className={styles.fieldError}>Webex의 HTTPS 참가 링크를 입력해 주세요.</span>
      )}
      <Button
        size="lg"
        block
        icon={<VideoIcon size={15} />}
        disabled={register.isPending || !validUrl}
        onClick={() => {
          register.reset();
          setOpen(true);
        }}
      >
        현재 Webex 회의 연결
      </Button>
      <MeetingTitleDialog
        open={open}
        initialTitle={defaultMeetingTitle(project.name, meetings.data?.length ?? 0)}
        pending={register.isPending}
        error={register.error}
        onCancel={() => setOpen(false)}
        onSubmit={(title) =>
          register.mutate(
            {
              webexMeetingId: c.webexMeetingId,
              webexScheduledMeetingId: c.webexScheduledMeetingId ?? undefined,
              webexJoinUrl: joinUrl.trim() || undefined,
              title,
            },
            {
              onSuccess: (m) => {
                setOpen(false);
                navigate(paths.embedded.meetingChat(m.meetingId));
              },
            },
          )
        }
      />
    </div>
  );
}

/** 멤버 수 · 아바타 묶음 → 멤버 화면 (E-02c). 초대는 명세에 이메일 초대가 없어 뺐다 (이슈 #19) */
function Members({ projectId }: { projectId: string }) {
  const members = useMembers(projectId);
  const names = sortMembers(members.data ?? []).map((m) => m.nickname ?? '멤버');

  return (
    <>
      <div className={styles.sectionHead}>
        <div className={styles.sectionTitle}>
          <h2 className={styles.h2}>멤버</h2>
          {members.isSuccess && <span className={styles.count}>{names.length}</span>}
        </div>
      </div>
      {members.isError ? (
        <StateView
          kind="error"
          compact
          title="멤버를 불러오지 못했습니다"
          error={members.error}
          actions={
            <Button variant="secondary" size="md" onClick={() => void members.refetch()}>
              다시 시도
            </Button>
          }
        />
      ) : (
        <Link
          to={paths.embedded.projectMembers(projectId)}
          className={styles.membersCard}
          aria-label={`멤버 ${names.length}명 보기`}
          aria-busy={members.isPending}
        >
          <AvatarStack names={names} />
          <span className={styles.memberNames}>
            {members.isPending ? '불러오는 중' : memberSummary(names)}
          </span>
          <ChevronRightIcon size={16} />
        </Link>
      )}
    </>
  );
}

function Meetings({ projectId }: { projectId: string }) {
  const meetings = useProjectMeetings(projectId);
  const list = sortMeetings(meetings.data ?? []);

  let content;
  if (meetings.isPending) {
    content = <StateView kind="loading" compact description="회의를 불러오는 중입니다" />;
  } else if (meetings.isError) {
    content = (
      <StateView
        kind="error"
        compact
        title="회의를 불러오지 못했습니다"
        error={meetings.error}
        actions={
          <Button variant="secondary" size="md" onClick={() => void meetings.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (list.length === 0) {
    content = (
      <StateView
        kind="empty"
        compact
        title="아직 회의가 없습니다"
        description="Webex 회의에서 MOA 앱을 열고 '현재 Webex 회의 연결'을 누르면 여기에 표시됩니다."
      />
    );
  } else {
    content = (
      <ul className={styles.rows}>
        {list.map((m) => (
          <li key={m.meetingId}>
            <MeetingRow meeting={m} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className={styles.meetings} aria-label="회의">
      <div className={styles.sectionTitle}>
        <h2 className={styles.h2}>회의</h2>
        {meetings.isSuccess && <span className={styles.count}>{list.length}</span>}
      </div>
      {content}
    </section>
  );
}

function MeetingRow({ meeting: m }: { meeting: Meeting }) {
  const live = m.meetingStatus === 'IN_PROGRESS';
  return (
    <Link to={meetingTarget(m)} className={cx(styles.meetingRow, live && styles.active)}>
      <span className={styles.meetingText}>
        <span className={styles.meetingTitle}>{m.title}</span>
        {/* 예정 회의의 예약 시각은 Meeting 에 없다 */}
        <span className={styles.meetingWhen}>
          {m.startedAt ? formatDateTime(m.startedAt) : '시작 전'}
        </span>
      </span>
      <span className={cx(styles.meetingStatus, live && styles.live)}>
        {live && <StatusDot tone="success" />}
        {MEETING_STATUS_LABEL[m.meetingStatus]}
      </span>
    </Link>
  );
}
