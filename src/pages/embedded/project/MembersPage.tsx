import { useState } from 'react';
import { Link } from 'react-router';
import { paths } from '@/app/paths';
import type { Member, Project } from '@/shared/model';
import { Avatar, Button, ConfirmDialog, cx, Screen, StateView } from '@/shared/ui';
import { useNotifications } from '../notifications/notificationQueries';
import { canResolveJoinRequests, pendingJoinCount } from '../notifications/notificationRules';
import { useMe } from '../signup/signupQueries';
import styles from './Project.module.css';
import { ProjectGate } from './ProjectGate';
import { useMembers, useRemoveMember } from './projectQueries';
import {
  canRemoveMembers,
  removeBlockReason,
  ROLE_LABEL,
  sortMembers,
  errorText,
  projectEyebrow,
} from './projectRules';
import { EmbeddedHeader } from '../EmbeddedHeader';

/** E-02c 프로젝트 멤버 (B-15) */
export function MembersPage() {
  return (
    <ProjectGate back={(id) => ({ to: paths.embedded.project(id), label: '프로젝트' })}>
      {(project) => <MembersView project={project} />}
    </ProjectGate>
  );
}

function MembersView({ project }: { project: Project }) {
  const members = useMembers(project.projectId);
  const remove = useRemoveMember(project.projectId);
  const me = useMe();
  const [target, setTarget] = useState<Member | null>(null);
  const owner = canRemoveMembers(project.myRole);
  const canResolve = canResolveJoinRequests(project.myRole);
  const notifications = useNotifications();
  const waiting = canResolve
    ? pendingJoinCount(notifications.data?.pages.flatMap((p) => p.items) ?? [], project.projectId)
    : 0;
  const list = sortMembers(members.data ?? []);

  let content;
  if (members.isPending) {
    content = <StateView kind="loading" compact description="멤버를 불러오는 중입니다" />;
  } else if (members.isError) {
    content = (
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
    );
  } else {
    content = (
      <ul className={styles.rows}>
        {list.map((m) => {
          const name = m.nickname ?? '멤버';
          const blocked = removeBlockReason(m);
          return (
            <li key={m.userId} className={styles.memberRow}>
              <Avatar name={name} size={32} decorative />
              {/* TODO(명세): 디자인의 이메일은 Member 에 없다 (이슈 #19) */}
              <span className={styles.memberName}>
                {name}
                {m.userId === me.data?.userId && <span className={styles.me}> (나)</span>}
              </span>
              <span className={m.role === 'OWNER' ? styles.ownerBadge : styles.role}>
                {ROLE_LABEL[m.role]}
              </span>
              {owner && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!!blocked}
                  title={blocked ?? undefined}
                  aria-label={blocked ?? `${name} 삭제`}
                  onClick={() => {
                    remove.reset();
                    setTarget(m);
                  }}
                >
                  삭제
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  const targetName = target?.nickname ?? '이 멤버';

  return (
    <Screen
      header={
        <EmbeddedHeader
          back={{ to: paths.embedded.project(project.projectId), label: project.name }}
        />
      }
      bodyClassName={styles.page}
    >
      <div className={styles.intro}>
        <div className={styles.heading}>
          <span className={styles.eyebrow}>{projectEyebrow(project.name)}</span>
          <h1 className={styles.h1}>멤버</h1>
        </div>
        <p className={styles.lead}>
          멤버는 이 프로젝트의 회의, 전사 기록, 요약을 볼 수 있습니다.
          <br />
          멤버 삭제는 소유자만 할 수 있습니다.
        </p>
      </div>
      {/* TODO(명세): 디자인의 이메일 초대·초대 대기는 API 가 없다 (이슈 #19) */}
      {waiting > 0 && (
        <p className={styles.notice} role="status">
          <span>
            처리 대기 중인 참여 요청이 {waiting}건 있습니다.{' '}
            <Link to={paths.embedded.notifications} className={styles.noticeLink}>
              알림에서 확인
            </Link>
          </span>
        </p>
      )}
      <section className={cx(styles.block)} aria-label="멤버 목록">
        <div className={styles.sectionTitle}>
          <h2 className={styles.h2}>멤버</h2>
          {members.isSuccess && <span className={styles.count}>{list.length}</span>}
        </div>
        {content}
      </section>
      <ConfirmDialog
        open={!!target}
        title={`${targetName} 님을 삭제할까요?`}
        description="삭제하면 이 프로젝트의 회의, 전사 기록, 요약을 더 볼 수 없습니다. 지금까지 참여한 회의 기록은 남습니다."
        confirmLabel="삭제"
        danger
        pending={remove.isPending}
        error={remove.isError ? errorText(remove.error) : null}
        onCancel={() => setTarget(null)}
        onConfirm={() =>
          target && remove.mutate(target.userId, { onSuccess: () => setTarget(null) })
        }
      />
    </Screen>
  );
}
