import { env } from '@/shared/config/env';
import { getEmbeddedApp } from './embeddedApp';
import { fixtureWebexContext } from './fixtureContext';
import { WebexContextError } from './WebexContextError';

/**
 * 임베디드 앱 진입에 필요한 Webex 값. E02 getMeeting(), E03 사용자 정보.
 * SDK 2.x 에서 getUser() 는 NOT_SUPPORTED 라 application.states.user 를 먼저 본다 (X-01 실측).
 * 이 값은 개인 정보 보호 설정에 따라 파생값일 수 있으므로 서버 식별자와 같다고 가정하지 않는다.
 */
export interface WebexContext {
  meeting: {
    /** A01·A03 의 webexMeetingRef 로 보낸다. 예약 회의 ID(32hex) (X-02) */
    id: string;
    instanceId: string | null;
    title: string | null;
  };
  user: {
    id: string | null;
    displayName: string | null;
    email: string | null;
  };
}

export async function getWebexContext(): Promise<WebexContext> {
  if (import.meta.env.DEV && env.useFixtures) return fixtureWebexContext();

  let app;
  try {
    app = await getEmbeddedApp();
  } catch (cause) {
    throw new WebexContextError('Webex 회의 안에서 열어 주세요.', { cause });
  }

  let meeting;
  try {
    meeting = await app.context.getMeeting();
  } catch (cause) {
    throw new WebexContextError(
      '회의 정보를 읽지 못했습니다. 회의에 참여한 상태인지 확인해 주세요.',
      {
        cause,
      },
    );
  }

  let user: { id?: string | null; displayName?: string | null; email?: string | null } | null =
    app.application.states.user ?? null;
  if (!user) {
    user = await app.context.getUser().catch(() => null);
  }

  if (!meeting.id) {
    throw new WebexContextError(
      '회의 정보를 읽지 못했습니다. 회의에 참여한 상태인지 확인해 주세요.',
    );
  }

  return {
    meeting: {
      id: meeting.id,
      instanceId: meeting.instanceId ?? null,
      title: meeting.title ?? null,
    },
    user: {
      id: user?.id ?? null,
      displayName: user?.displayName ?? null,
      email: user?.email ?? null,
    },
  };
}
