import type { Id } from '@/shared/api';

/** [API 명세서] v1 「2. 사용자 · 프로젝트」 User = userId, name?, nickname?, email?, authProvider, createdAt */
export interface User {
  userId: Id;
  name?: string | null;
  nickname?: string | null;
  email?: string | null;
  authProvider: string;
  /** UTC ISO 8601 */
  createdAt: string;
}

/** 화면에 보여 줄 이름. 별명 → 이름 → 이메일 순으로 쓴다. */
export function displayName(user: Pick<User, 'name' | 'nickname' | 'email'>): string {
  return user.nickname || user.name || user.email || '사용자';
}
