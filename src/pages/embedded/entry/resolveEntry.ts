import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import { needsSignup, type Meeting, type User } from '@/shared/model';
import type { WebexContext } from '@/shared/webex/context';
import { isWebexContextError } from '@/shared/webex/WebexContextError';

/**
 * B-10 진입 순서: Webex 회의 정보(E02·E03) → 로그인 확인(U04) → 약관 동의 확인(B-13) → 현재 회의 조회(A03)
 * → 참가 등록(A21, 이슈 #40).
 * 가입(약관 동의)은 로그인 콜백의 status=SIGNUP 으로만 시작한다 (이슈 #26).
 * 화면 이동은 entryRedirect 가 정하고, 이동하지 않는 결과는 진입 화면이 상태로 보여 준다.
 */
export type EntryResult =
  | { kind: 'outside-webex'; error: unknown }
  | { kind: 'login'; reason: 'no-token' | 'expired' | 'signup' }
  | { kind: 'meeting'; context: WebexContext; user: User; meeting: Meeting }
  | { kind: 'unregistered'; context: WebexContext; user: User }
  | { kind: 'forbidden'; error: unknown }
  | { kind: 'error'; error: unknown };

export interface EntryDeps {
  getContext: () => Promise<WebexContext>;
  getAccessToken: () => string | null;
  clearToken: () => void;
  getMe: (signal?: AbortSignal) => Promise<User>;
  findMeeting: (webexMeetingId: string, signal?: AbortSignal) => Promise<Meeting | null>;
  /** A21. 회의 화면(A02 등)은 참가 기록이 있어야 열리므로 들어가기 전에 만든다 */
  joinMeeting: (meetingId: string) => Promise<unknown>;
}

export async function resolveEntry(deps: EntryDeps, signal?: AbortSignal): Promise<EntryResult> {
  let context: WebexContext;
  try {
    context = await deps.getContext();
  } catch (error) {
    return isWebexContextError(error) ? { kind: 'outside-webex', error } : { kind: 'error', error };
  }

  if (!deps.getAccessToken()) return { kind: 'login', reason: 'no-token' };

  let user: User;
  try {
    user = await deps.getMe(signal);
  } catch (error) {
    if (isApiError(error) && error.status === 401) {
      deps.clearToken();
      return { kind: 'login', reason: 'expired' };
    }
    return { kind: 'error', error };
  }

  // 약관 동의 전 사용자의 토큰이면 버리고 다시 로그인한다. 다시 로그인하면 콜백이 SIGNUP 으로 와서 약관 동의로 간다.
  // (moa_backend 는 가입을 마친 사용자에게만 토큰을 주므로 정상 흐름에서는 오지 않는다)
  if (needsSignup(user)) {
    deps.clearToken();
    return { kind: 'login', reason: 'signup' };
  }

  let meeting: Meeting | null;
  try {
    meeting = await deps.findMeeting(context.meeting.instanceId || context.meeting.id, signal);
  } catch (error) {
    return meetingFailure(deps, error);
  }
  if (!meeting) return { kind: 'unregistered', context, user };

  try {
    await deps.joinMeeting(meeting.meetingId);
  } catch (error) {
    // 종료된 회의는 참가 등록 없이 요약 화면으로 간다
    if (!(isApiError(error) && error.code === 'MEETING_ALREADY_ENDED')) {
      return meetingFailure(deps, error);
    }
  }
  return { kind: 'meeting', context, user, meeting };
}

function meetingFailure(deps: EntryDeps, error: unknown): EntryResult {
  if (isApiError(error) && error.status === 403) return { kind: 'forbidden', error };
  if (isApiError(error) && error.status === 401) {
    deps.clearToken();
    return { kind: 'login', reason: 'expired' };
  }
  return { kind: 'error', error };
}

/** 이동할 화면. null 이면 진입 화면에 상태를 보여 준다. */
export function entryRedirect(result: EntryResult): string | null {
  switch (result.kind) {
    case 'login':
      return paths.embedded.login;
    case 'meeting':
      // 종료된 회의는 요약(E-05), 진행 중이면 AI 채팅(E-03)
      return result.meeting.meetingStatus === 'COMPLETED'
        ? paths.embedded.meetingSummary(result.meeting.meetingId)
        : paths.embedded.meetingChat(result.meeting.meetingId);
    case 'forbidden':
      // 프로젝트 멤버가 아니면 참여 요청(E-06, B-16)
      return paths.embedded.join;
    case 'unregistered':
      // 회의를 프로젝트에 연결(A01)하는 화면은 프로젝트 상세(B-15)에 있다
      return paths.embedded.projects;
    default:
      return null;
  }
}
