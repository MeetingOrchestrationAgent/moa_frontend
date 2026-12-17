import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { displayName, type Project } from '@/shared/model';
import {
  AppHeader,
  Button,
  ChevronRightIcon,
  cx,
  PlusIcon,
  Screen,
  StateView,
  VideoIcon,
} from '@/shared/ui';
import { useMe } from '../signup/signupQueries';
import { useLogout } from '../useLogout';
import { useUnreadCount } from '../notifications/notificationQueries';
import styles from './Project.module.css';
import { ProjectNameDialog } from './ProjectNameDialog';
import { useCreateProject, useCurrentWebexMeeting, useProjects } from './projectQueries';
import { formatDate, ROLE_LABEL } from './projectRules';

/** E-02 프로젝트 목록 (B-15) */
export function ProjectsPage() {
  const unread = useUnreadCount();
  const me = useMe();
  const logout = useLogout();
  const projects = useProjects();
  const current = useCurrentWebexMeeting();
  const create = useCreateProject();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const list = projects.data?.pages.flatMap((p) => p.items) ?? [];
  const openCreate = () => {
    create.reset();
    setCreating(true);
  };

  let content;
  if (projects.isPending) {
    content = <StateView kind="loading" description="프로젝트를 불러오는 중입니다" />;
  } else if (projects.isError) {
    content = (
      <StateView
        kind="error"
        title="프로젝트를 불러오지 못했습니다"
        error={projects.error}
        actions={
          <Button variant="secondary" onClick={() => void projects.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (list.length === 0) {
    content = (
      <StateView
        kind="empty"
        title="아직 프로젝트가 없습니다"
        description="프로젝트를 만들고 Webex 회의를 연결하면 회의 기록이 여기에 모입니다."
        actions={
          <Button icon={<PlusIcon size={14} />} onClick={openCreate}>
            새 프로젝트
          </Button>
        }
      />
    );
  } else {
    content = (
      <>
        <ul className={styles.rows}>
          {list.map((p) => (
            <li key={p.projectId}>
              <ProjectRow project={p} />
            </li>
          ))}
        </ul>
        {projects.hasNextPage && (
          <Button
            variant="secondary"
            size="md"
            className={styles.more}
            onClick={() => void projects.fetchNextPage()}
            disabled={projects.isFetchingNextPage}
            aria-busy={projects.isFetchingNextPage}
          >
            더 보기
          </Button>
        )}
      </>
    );
  }

  return (
    <Screen
      header={
        <AppHeader
          userName={me.data ? displayName(me.data) : null}
          notificationsTo={paths.embedded.notifications}
          unreadCount={unread.data ?? 0}
          account={{ email: me.data?.email, onLogout: logout }}
        />
      }
      bodyClassName={cx(styles.page, styles.list)}
    >
      <div className={styles.titleRow}>
        <h1 className={styles.h1}>프로젝트</h1>
        {list.length > 0 && (
          <Button size="md" icon={<PlusIcon size={14} />} onClick={openCreate}>
            새 프로젝트
          </Button>
        )}
      </div>
      {current.data?.kind === 'unregistered' && list.length > 0 && (
        // 등록되지 않은 Webex 회의로 들어왔을 때 (B-10 진입). 디자인에 없는 안내
        <p className={styles.notice} role="status">
          <VideoIcon size={15} />
          <span>
            지금 Webex 회의는 아직 프로젝트에 연결되지 않았습니다. 프로젝트를 열고 &lsquo;현재 Webex
            회의 연결&rsquo;을 누르세요.
          </span>
        </p>
      )}
      {content}
      <ProjectNameDialog
        open={creating}
        pending={create.isPending}
        error={create.error}
        onCancel={() => setCreating(false)}
        onSubmit={(name) =>
          create.mutate(name, {
            onSuccess: (p) => {
              setCreating(false);
              navigate(paths.embedded.project(p.projectId));
            },
          })
        }
      />
    </Screen>
  );
}

/** TODO(명세): 디자인의 설명·회의 수·진행 중 회의·마지막 회의 날짜는 Project 에 없다 (이슈 #19) */
function ProjectRow({ project: p }: { project: Project }) {
  return (
    <Link to={paths.embedded.project(p.projectId)} className={styles.projectRow}>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{p.name}</span>
        <span className={styles.rowMeta}>
          {ROLE_LABEL[p.myRole]} · {formatDate(p.createdAt)} 생성
        </span>
      </span>
      <ChevronRightIcon size={16} />
    </Link>
  );
}
