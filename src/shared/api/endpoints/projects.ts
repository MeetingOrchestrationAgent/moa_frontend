import type { Project } from '@/shared/model';
import { api } from '../client';

/** P03. GET /api/v1/projects/{projectId} — 프로젝트 상세와 내 역할 */
export function getProject(projectId: string, signal?: AbortSignal) {
  return api.get<Project>(`/v1/projects/${encodeURIComponent(projectId)}`, { signal });
}
