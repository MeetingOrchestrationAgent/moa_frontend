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
  /**
   * 약관에 동의한 시각. null 이면 아직 가입(약관 동의)을 마치지 않은 사용자다.
   * TODO(명세): User 에 없는 필드라 B-13(이슈 #15)에서 제안했다. 서버가 아직 이 필드를 보내지 않으면(undefined)
   * 가입을 마친 것으로 본다. 필드가 없는 서버에서 모두가 약관 화면에 갇히지 않게 하기 위해서다.
   */
  termsAgreedAt?: string | null;
}

/** 약관 동의(회원가입)를 마쳐야 하는 사용자인가 */
export function needsSignup(user: Pick<User, 'termsAgreedAt'>): boolean {
  return user.termsAgreedAt === null;
}

/** 화면에 보여 줄 이름. 별명 → 이름 → 이메일 순으로 쓴다. */
export function displayName(user: Pick<User, 'name' | 'nickname' | 'email'>): string {
  return user.nickname || user.name || user.email || '사용자';
}
