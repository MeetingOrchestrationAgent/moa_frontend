import { useEffect, useReducer, useState } from 'react';
import { isApiError } from '@/shared/api';
import {
  AGENT_STATUS_LABEL,
  applyDevEvent,
  botApi,
  initialBotView,
  isAgentActive,
  rmsToPercent,
  type BotView,
  type DevEvent,
  type MeetingSummary,
} from './botControl';
import styles from './WebexDebugPage.module.css';

type Action = { type: 'event'; event: DevEvent } | { type: 'reset' };

function reducer(view: BotView, action: Action): BotView {
  return action.type === 'reset' ? initialBotView : applyDevEvent(view, action.event);
}

const errorMessage = (e: unknown) =>
  isApiError(e) ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : String(e);

/**
 * 봇 연동 확인 (개발용). webexMeetingId 가 바뀌면 부모가 key 로 새로 그린다.
 * Webex 회의 패널에서 버튼으로 AI 입장 → 음성 전달 → 퇴장을 요청하고
 * 봇 상태와 백엔드가 받은 음성 길이·음량을 본다. 상대는 moa_meeting_bot 의 가짜 백엔드다.
 */
export function BotControlPanel({ webexMeetingId }: { webexMeetingId: string | null }) {
  const [ref, setRef] = useState(webexMeetingId ?? '');
  const [meeting, setMeeting] = useState<MeetingSummary | null>(null);
  const [view, dispatch] = useReducer(reducer, initialBotView);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [streamOk, setStreamOk] = useState(false);

  // A03 결과가 생기면 1초마다 이벤트를 가져온다
  useEffect(() => {
    if (!meeting) return;
    let cursor: number | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const { events, cursor: next } = await botApi.pollEvents(meeting.meetingId, cursor);
        if (stopped) return;
        cursor = next;
        for (const event of events) dispatch({ type: 'event', event });
        setStreamOk(true);
      } catch {
        if (!stopped) setStreamOk(false);
      }
      if (!stopped) timer = setTimeout(tick, 1000);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [meeting]);

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const findMeeting = () =>
    run(async () => {
      const found = await botApi.findMeeting(ref.trim());
      dispatch({ type: 'reset' });
      setStreamOk(false);
      setMeeting(found);
    });

  const active = isAgentActive(view.agentStatus);
  const canJoin = !!meeting && !busy && !active;
  const canForward = !!meeting && !busy && view.agentStatus === 'CONNECTED' && view.mediaReady;
  const level = view.forwarding && view.audio ? rmsToPercent(view.audio.rms) : 0;

  return (
    <section className={styles.section}>
      <h3>봇 연동 확인 (개발용)</h3>
      <p className={styles.muted}>
        moa_meeting_bot 의 가짜 백엔드(npm run dev:backend)와 봇(npm start)이 떠 있어야 합니다.
      </p>

      <div className={styles.row}>
        <label>
          Webex meeting.id{' '}
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            size={34}
            placeholder="getMeeting().id"
          />
        </label>
        <button onClick={findMeeting} disabled={busy || !ref.trim()}>
          회의 연결 (A03)
        </button>
      </div>

      {meeting && (
        <>
          <p className={styles.muted}>
            MOA 회의 {meeting.meetingId.slice(0, 8)}… {meeting.title ? `· ${meeting.title}` : ''} ·
            이벤트 {streamOk ? '수신 중' : '연결 중…'}
          </p>
          <div className={styles.row}>
            <button
              onClick={() => run(() => botApi.joinAgent(meeting.meetingId))}
              disabled={!canJoin}
            >
              AI 입장 (A04)
            </button>
            {view.forwarding ? (
              <button
                onClick={() => run(() => botApi.setAudioForwarding(meeting.meetingId, false))}
                disabled={busy}
              >
                음성 전달 중지
              </button>
            ) : (
              <button
                onClick={() => run(() => botApi.setAudioForwarding(meeting.meetingId, true))}
                disabled={!canForward}
              >
                음성 전달 시작
              </button>
            )}
            <button
              onClick={() => run(() => botApi.leaveAgent(meeting.meetingId))}
              disabled={busy || !active}
            >
              AI 퇴장
            </button>
          </div>

          <dl className={styles.facts}>
            <dt>AI 상태</dt>
            <dd>
              <strong>{AGENT_STATUS_LABEL[view.agentStatus]}</strong>
              {view.reasonCode && <span className={styles.muted}> ({view.reasonCode})</span>}
            </dd>
            <dt>미디어(M03)</dt>
            <dd>{view.mediaReady ? '준비됨' : '없음'}</dd>
            <dt>음성 전달</dt>
            <dd>{view.forwarding ? `켜짐 (세대 ${view.processingEpoch})` : '꺼짐'}</dd>
            {view.audio && (
              <>
                <dt>받은 음성</dt>
                <dd>
                  {view.audio.receivedSeconds.toFixed(1)}초 · GAP {view.audio.gapFrames}프레임 ·
                  지연 {view.audio.latencyMs}ms
                </dd>
                <dt>음량</dt>
                <dd>
                  <span className={styles.meter} aria-label={`음량 ${level}%`}>
                    <span style={{ width: `${level}%` }} />
                  </span>{' '}
                  RMS {view.audio.rms.toFixed(3)}
                </dd>
              </>
            )}
          </dl>
        </>
      )}

      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}

      {view.logs.length > 0 && <pre className={styles.pre}>{view.logs.join('\n')}</pre>}
    </section>
  );
}
