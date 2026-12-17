import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import type { Project } from '@/shared/model';
import { Button, ConfirmDialog, PersonChip, Screen } from '@/shared/ui';
import styles from './Project.module.css';
import { ProjectGate } from './ProjectGate';
import {
  useDeleteProject,
  useMembers,
  useProjectMeetings,
  useRenameProject,
} from './projectQueries';
import {
  canDeleteProject,
  canRename,
  formatDate,
  PROJECT_NAME_MAX,
  projectNameError,
  errorText,
  projectEyebrow,
} from './projectRules';
import { EmbeddedHeader } from '../EmbeddedHeader';

/** E-02d 프로젝트 설정 + E-02e 삭제 확인 (B-15) */
export function ProjectSettingsPage() {
  return (
    <ProjectGate back={(id) => ({ to: paths.embedded.project(id), label: '프로젝트' })}>
      {(project) => <SettingsView key={project.projectId} project={project} />}
    </ProjectGate>
  );
}

function SettingsView({ project }: { project: Project }) {
  const members = useMembers(project.projectId);
  const meetings = useProjectMeetings(project.projectId);
  const del = useDeleteProject(project.projectId);
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);

  const owner = members.data?.find((m) => m.role === 'OWNER');
  const meetingCount = meetings.data?.length;
  const memberCount = members.data?.length;
  const records = [
    meetingCount !== undefined ? `회의 ${meetingCount}건` : null,
    memberCount !== undefined ? `멤버 ${memberCount}명` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen
      header={
        <EmbeddedHeader
          back={{ to: paths.embedded.project(project.projectId), label: project.name }}
        />
      }
      bodyClassName={styles.settings}
    >
      <div className={styles.intro}>
        <div className={styles.heading}>
          <span className={styles.eyebrow}>{projectEyebrow(project.name)}</span>
          <h1 className={styles.h1}>프로젝트 설정</h1>
        </div>
        <p className={styles.lead}>이름 변경은 소유자와 관리자, 삭제는 소유자만 할 수 있습니다.</p>
      </div>
      <RenameForm project={project} />
      <dl className={styles.facts}>
        <dt>소유자</dt>
        <dd>{owner ? <PersonChip name={owner.nickname ?? '소유자'} /> : '–'}</dd>
        <dt>생성일</dt>
        <dd>{formatDate(project.createdAt)}</dd>
        <dt>기록</dt>
        <dd>{records || '–'}</dd>
      </dl>
      {canDeleteProject(project.myRole) && (
        <section className={styles.danger} aria-labelledby="delete-project">
          <h2 id="delete-project" className={styles.h2}>
            프로젝트 삭제
          </h2>
          <p>프로젝트의 회의 기록, 전사, 요약이 모두 삭제되며 되돌릴 수 없습니다.</p>
          <Button
            variant="dangerOutline"
            size="md"
            onClick={() => {
              del.reset();
              setConfirming(true);
            }}
          >
            프로젝트 삭제
          </Button>
        </section>
      )}
      <ConfirmDialog
        open={confirming}
        title="프로젝트를 삭제할까요?"
        description={
          <>
            「{project.name}」의 기록이 전부 지워집니다. 그래도 삭제하시겠습니까?
            <span className={styles.dialogNote}>
              {meetingCount !== undefined ? `회의 ${meetingCount}건의 ` : '회의의 '}전사 기록과
              요약, 멤버 정보가 함께 삭제됩니다.
            </span>
          </>
        }
        confirmLabel="삭제"
        danger
        pending={del.isPending}
        error={del.isError ? errorText(del.error) : null}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          del.mutate(undefined, {
            onSuccess: () => navigate(paths.embedded.projects, { replace: true }),
          })
        }
      />
    </Screen>
  );
}

/** P04 이름 변경. 멤버(MEMBER)는 읽기만 */
function RenameForm({ project }: { project: Project }) {
  const rename = useRenameProject(project.projectId);
  const [name, setName] = useState(project.name);
  const [saved, setSaved] = useState(false);
  const inputId = useId();
  const hintId = useId();
  const allowed = canRename(project.myRole);
  const invalid = projectNameError(name);
  const changed = name.trim() !== project.name;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!allowed || invalid || !changed || rename.isPending) return;
    rename.mutate(name, { onSuccess: (p) => (setName(p.name), setSaved(true)) });
  };

  let hint;
  if (!allowed) {
    hint = <span className={styles.fieldHint}>이름은 소유자와 관리자만 바꿀 수 있습니다.</span>;
  } else if (changed && invalid) {
    hint = (
      <span className={styles.fieldError} role="alert">
        {invalid}
      </span>
    );
  } else if (rename.isError) {
    hint = (
      <span className={styles.fieldError} role="alert">
        {errorText(rename.error)}
      </span>
    );
  } else if (saved && !changed) {
    hint = (
      <span className={styles.fieldOk} role="status">
        저장했습니다. 모든 멤버에게 바로 반영됩니다.
      </span>
    );
  } else {
    hint = (
      <span className={styles.fieldHint}>
        변경한 이름은 모든 멤버에게 바로 반영됩니다. (최대 {PROJECT_NAME_MAX}자)
      </span>
    );
  }

  return (
    <form className={styles.field} onSubmit={submit} noValidate>
      <label htmlFor={inputId} className={styles.label}>
        프로젝트 이름
      </label>
      <div className={styles.inputRow}>
        <input
          id={inputId}
          className={styles.input}
          value={name}
          maxLength={PROJECT_NAME_MAX + 10}
          disabled={!allowed}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
            rename.reset();
          }}
          aria-invalid={changed && !!invalid}
          aria-describedby={hintId}
          autoComplete="off"
        />
        {allowed && (
          <Button
            type="submit"
            size="lg"
            disabled={!changed || !!invalid || rename.isPending}
            aria-busy={rename.isPending}
          >
            저장
          </Button>
        )}
      </div>
      <span id={hintId}>{hint}</span>
    </form>
  );
}
