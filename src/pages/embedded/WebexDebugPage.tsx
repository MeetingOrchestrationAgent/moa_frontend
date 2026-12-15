import { useEffect, useMemo, useState } from 'react';
import {
  decodeJwtPayload,
  getEmbeddedApp,
  maskSecret,
  normalizeWebexId,
} from '@/shared/webex/embeddedApp';
import { BotControlPanel } from './BotControlPanel';
import styles from './WebexDebugPage.module.css';

/**
 * PoC 진단 화면 (/embedded/webex/debug, 개발 모드 전용).
 * - X-01 ③: getUser().id 수집. webex-id-poc 의 compare.mjs 가 읽는 embedded_<라벨>.json 형식으로 내보낸다.
 * - X-02: getMeeting() 원본 값 확인. 회의 식별자 정규화 규칙을 정하는 데 쓴다.
 * 토큰(user.token, meeting.permissionToken)은 가리고, user.token 은 payload claim 만 보여 준다.
 */

type Settled<T> = { ok: true; value: T } | { ok: false; error: string };

interface Diagnostics {
  collectedAt: string;
  environment: Record<string, unknown>;
  user: Settled<Record<string, unknown>>;
  userTokenClaims: Record<string, unknown> | null;
  meeting: Settled<Record<string, unknown>>;
  space: Settled<Record<string, unknown>>;
}

/** SDK 는 실패 시 숫자 코드로 reject 한다 (constants/error.js) */
const SDK_ERROR_NAMES: Record<number, string> = {
  1: 'GENERIC_ERROR',
  2: 'INVALID_ARGUMENT',
  5: 'BAD_CONTEXT',
  6: 'NOT_SUPPORTED',
  7: 'NOT_INITIALIZED',
  8: 'ACCESS_DENIED',
  9: 'TIMED_OUT',
  10: 'RATE_LIMITED',
};

const errorText = (e: unknown): string => {
  if (e instanceof Error) return e.message;
  if (typeof e === 'number') return `SDK 에러 ${e} (${SDK_ERROR_NAMES[e] ?? '알 수 없음'})`;
  if (e === undefined) return '코드 없음 (같은 요청이 이미 진행 중일 때 SDK 가 이렇게 실패한다)';
  return JSON.stringify(e);
};

async function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await p };
  } catch (e) {
    return { ok: false, error: errorText(e) };
  }
}

/**
 * SDK 는 같은 종류의 요청이 진행 중이면 두 번째 요청을 코드 없이 실패시킨다.
 * 개발 모드 StrictMode 가 effect 를 두 번 돌리므로, 진행 중인 수집은 공유한다.
 */
let inflight: Promise<Diagnostics> | null = null;
function collectShared(): Promise<Diagnostics> {
  inflight ??= collect().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function collect(): Promise<Diagnostics> {
  const app = await getEmbeddedApp();
  const [userCall, meeting, space] = await Promise.all([
    settle(app.context.getUser()),
    settle(app.context.getMeeting()),
    settle(app.context.getSpace()),
  ]);
  // Webex 클라이언트가 SDK 2.x 면 getUser() 는 NOT_SUPPORTED(6) 이고,
  // 사용자 정보는 초기화 때 app.application.states.user 로 들어온다 (SDK 타입 문서의 현재 방식).
  const stateUser = app.application.states.user;
  const userFromState = !userCall.ok && stateUser != null;
  const user = userFromState ? { ok: true as const, value: stateUser } : userCall;

  const rawToken = user.ok ? user.value.token : null;
  return {
    collectedAt: new Date().toISOString(),
    environment: {
      sdkVersion: app.sdkVersion,
      about: app.about,
      deviceType: app.deviceType,
      displayContext: app.displayContext,
      theme: app.theme,
      language: app.language,
      isPrivateDataAvailable: app.isPrivateDataAvailable,
      userSource: userFromState ? 'application.states.user' : 'context.getUser()',
      getUserCall: userCall.ok ? 'ok' : userCall.error,
      isShared: app.isShared,
      capabilities: app.capabilities,
      userAgent: navigator.userAgent,
      href: location.href,
    },
    user: user.ok
      ? {
          ok: true,
          value: {
            ...user.value,
            token: maskSecret(rawToken),
            normalizedId: normalizeWebexId(user.value.id),
          },
        }
      : user,
    userTokenClaims: decodeJwtPayload(rawToken),
    meeting: meeting.ok
      ? {
          ok: true,
          value: {
            id: meeting.value.id,
            instanceId: meeting.value.instanceId,
            url: meeting.value.url,
            title: meeting.value.title,
            startTime: meeting.value.startTime,
            endTime: meeting.value.endTime,
            meetingType: meeting.value.meetingType,
            userRoles: meeting.value.userRoles,
            displayName: meeting.value.displayName,
            isPresenting: meeting.value.isPresenting,
            permissionToken: maskSecret(meeting.value.permissionToken),
          },
        }
      : meeting,
    space: space.ok ? { ok: true, value: { ...space.value } } : space,
  };
}

/** webex-id-poc/compare.mjs 가 읽는 형식 */
function toX01Embedded(d: Diagnostics, label: string) {
  const u = d.user.ok ? d.user.value : {};
  const m = d.meeting.ok ? d.meeting.value : {};
  return {
    label,
    isPrivateDataAvailable: d.environment.isPrivateDataAvailable,
    userId: u.id ?? null,
    orgId: u.orgId ?? null,
    email: u.email ?? null,
    displayName: u.displayName ?? null,
    meetingId: m.id ?? null,
    meetingTitle: m.title ?? null,
  };
}

function download(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function Section({ title, data }: { title: string; data: unknown }) {
  return (
    <section className={styles.section}>
      <h3>{title}</h3>
      <pre className={styles.pre}>{JSON.stringify(data, null, 2)}</pre>
    </section>
  );
}

export function WebexDebugPage() {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error'; error: string }
    | { status: 'ready'; data: Diagnostics }
  >({ status: 'loading' });
  const [label, setLabel] = useState('A');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    collectShared().then(
      (data) => alive && setState({ status: 'ready', data }),
      (e: unknown) => alive && setState({ status: 'error', error: errorText(e) }),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const x01 = useMemo(
    () => (state.status === 'ready' ? toX01Embedded(state.data, label) : null),
    [state, label],
  );

  const sdkMeetingId =
    state.status === 'ready' && state.data.meeting.ok && state.data.meeting.value.id
      ? String(state.data.meeting.value.id)
      : null;

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  const copyX01 = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(x01, null, 2));
      setNotice(`복사됨 → webex-id-poc/out/embedded_${label}.json 으로 저장하세요`);
    } catch {
      setNotice('클립보드 접근이 막혀 있습니다. [다운로드]를 쓰거나 아래 JSON 을 직접 복사하세요.');
    }
  };

  return (
    <div className={styles.page}>
      <h2>Webex PoC 진단</h2>
      <p className={styles.muted}>X-01 ③ getUser · X-02 getMeeting 원본 값 (개발 모드 전용)</p>

      <BotControlPanel key={sdkMeetingId ?? 'manual'} webexMeetingId={sdkMeetingId} />

      {state.status === 'loading' && <p>SDK 준비 중…</p>}

      {state.status === 'error' && (
        <div role="alert" className={styles.error}>
          <p>{state.error}</p>
          <button onClick={retry}>다시 시도</button>
        </div>
      )}

      {state.status === 'ready' && x01 && (
        <>
          <section className={styles.section}>
            <h3>X-01 ③ 내보내기</h3>
            <div className={styles.row}>
              <label>
                계정 라벨{' '}
                <input value={label} onChange={(e) => setLabel(e.target.value)} size={3} />
              </label>
              <button onClick={copyX01}>JSON 복사</button>
              <button onClick={() => download(`embedded_${label}.json`, x01)}>다운로드</button>
            </div>
            {notice && <p className={styles.muted}>{notice}</p>}
            <pre className={styles.pre}>{JSON.stringify(x01, null, 2)}</pre>
          </section>

          <section className={styles.section}>
            <h3>X-02 내보내기</h3>
            <div className={styles.row}>
              <button onClick={() => download(`x02_embedded_${label}.json`, state.data)}>
                전체 진단값 다운로드
              </button>
              <button onClick={retry}>다시 읽기</button>
            </div>
          </section>

          <Section title="getMeeting()" data={state.data.meeting} />
          <Section title="getUser()" data={state.data.user} />
          <Section title="user.token claims (서명 검증 안 함)" data={state.data.userTokenClaims} />
          <Section title="환경" data={state.data.environment} />
          <Section title="getSpace()" data={state.data.space} />
        </>
      )}
    </div>
  );
}
