import type { Id } from '@/shared/api';
import type { ProjectRole } from './status';

/**
 * [API 명세서] v1 「2. 사용자 · 프로젝트」 Member = projectId, userId, nickname?, role
 * TODO(명세): 디자인 E-02c 의 이메일은 Member 에 없다 (이슈 #19).
 */
export interface Member {
  projectId: Id;
  userId: Id;
  nickname?: string | null;
  role: ProjectRole;
}
