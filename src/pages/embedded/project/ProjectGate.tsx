import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import type { Project } from '@/shared/model';
import { Button, PageHeader, Screen, StateView } from '@/shared/ui';
import { useProject } from './projectQueries';
import { HeaderUserSlot } from '../HeaderUserSlot';

/** P03 을 읽고, 불러오는 중·권한 없음·없음·오류는 이 틀이 보여 준다 */
export function ProjectGate({
  back,
  children,
}: {
  /** 상태 화면의 뒤로가기 */
  back: (projectId: string) => { to: string; label: string };
  children: (project: Project) => ReactNode;
}) {
  const { projectId = '' } = useParams();
  const project = useProject(projectId);

  if (project.isSuccess) return <>{children(project.data)}</>;

  const status = project.isError && isApiError(project.error) ? project.error.status : 0;
  return (
    <Screen header={<PageHeader end={<HeaderUserSlot />} back={back(projectId)} />}>
      {project.isPending ? (
        <StateView kind="loading" description="프로젝트를 불러오는 중입니다" />
      ) : status === 403 ? (
        <StateView
          kind="forbidden"
          title="이 프로젝트를 볼 수 있는 권한이 없습니다"
          description="프로젝트 멤버만 볼 수 있습니다. 소유자에게 참여를 요청해 주세요."
        />
      ) : status === 404 ? (
        <StateView
          kind="empty"
          title="프로젝트를 찾을 수 없습니다"
          description="삭제되었거나 주소가 잘못되었습니다."
          actions={
            <Button variant="secondary" to={paths.embedded.projects}>
              프로젝트 목록
            </Button>
          }
        />
      ) : (
        <StateView
          kind="error"
          title="프로젝트를 불러오지 못했습니다"
          error={project.error}
          actions={
            <Button variant="secondary" onClick={() => void project.refetch()}>
              다시 시도
            </Button>
          }
        />
      )}
    </Screen>
  );
}
