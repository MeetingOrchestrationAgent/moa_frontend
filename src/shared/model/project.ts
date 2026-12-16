import type { Id } from '@/shared/api';
import type { ProjectRole } from './status';

/**
 * [API 명세서] v1 「2. 사용자 · 프로젝트」 Project = projectId, name, createdAt, endedAt?, myRole
 * TODO(명세): 디자인 E-02·E-02b 의 설명·목표·제약, 목록의 회의 수·진행 중 회의·마지막 회의 날짜는 없다 (이슈 #19).
 */
export interface Project {
  projectId: Id;
  name: string;
  createdAt: string;
  endedAt?: string | null;
  myRole: ProjectRole;
}
