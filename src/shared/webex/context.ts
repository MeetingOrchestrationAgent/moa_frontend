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

/** 회의 패널 안에서 처음 열면 SDK 준비 직후의 getMeeting() 이 실패하거나 ID 가 비는 경우가 있어 몇 번 다시 읽는다 (이슈 #58) */
const MEETING_ATTEMPTS = 6;
const MEETING_RETRY_MS = 800;

/** Webex 앱 패널은 iframe 이다. iframe 이 아니면 SDK 를 기다리지 않는다 */
export function isInFrame(win: { self: unknown; top: unknown } = window): boolean {
  try {
    return win.self !== win.top;
  } catch {
    // 다른 출처의 top 에 접근하면 막힌다. 그 자체가 iframe 이라는 뜻이다
    return true;
  }
}

export async function getWebexContext(): Promise<WebexContext> {
  if (import.meta.env.DEV && env.useFixtures) return fixtureWebexContext();
  if (!isInFrame()) throw new WebexContextError('Webex 회의 안에서 열어 주세요.');
  return loadWebexContext(getEmbeddedApp);
}

/** SDK 중 이 파일이 쓰는 부분 */
export interface WebexAppLike {
  context: {
    getMeeting(): Promise<{
      id?: string | null;
      instanceId?: string | null;
      title?: string | null;
    }>;
    getUser(): Promise<{ id?: string | null; displayName?: string | null; email?: string | null }>;
  };
  application: {
    states: {
      user?: { id?: string | null; displayName?: string | null; email?: string | null } | null;
    };
  };
}

export async function loadWebexContext(
  getApp: () => Promise<WebexAppLike>,
  {
    attempts = MEETING_ATTEMPTS,
    delayMs = MEETING_RETRY_MS,
    sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  }: { attempts?: number; delayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<WebexContext> {
  let app: WebexAppLike;
  try {
    app = await getApp();
  } catch (cause) {
    console.warn('[webex] SDK 준비 실패', cause);
    throw new WebexContextError('Webex 회의 안에서 열어 주세요.', { cause });
  }

  let meeting: Awaited<ReturnType<WebexAppLike['context']['getMeeting']>> | null = null;
  let lastCause: unknown = null;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(delayMs);
    try {
      const m = await app.context.getMeeting();
      if (m?.id) {
        meeting = m;
        break;
      }
      lastCause = new Error('회의 ID 가 비어 있습니다');
    } catch (e) {
      lastCause = e;
    }
  }
  if (!meeting?.id) {
    console.warn('[webex] 회의 정보 읽기 실패', lastCause);
    throw new WebexContextError(
      '회의 정보를 읽지 못했습니다. 회의에 참여한 상태인지 확인해 주세요.',
      { cause: lastCause, reason: 'meeting' },
    );
  }

  let user = app.application.states.user ?? null;
  if (!user) {
    user = await app.context.getUser().catch(() => null);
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
