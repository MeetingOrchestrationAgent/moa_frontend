import type { Id } from '@/shared/api';
import type { ProjectRole } from './status';

/** [API 명세서] v1 「2. 사용자 · 프로젝트」 Project = projectId, name, createdAt, endedAt?, myRole */
export interface Project {
  projectId: Id;
  name: string;
  createdAt: string;
  endedAt?: string | null;
  myRole: ProjectRole;
}
