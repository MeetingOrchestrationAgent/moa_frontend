/**
 * dev 가짜 실시간 흐름. 백엔드 없이 W01 이벤트와 A04·A12·A13 의 비동기 진행을 흉내 낸다.
 * - 가짜 응답(handlers.ts)이 상태를 바꾸고 emit 으로 이벤트를 낸다
 * - fixtureTransport 가 그 이벤트를 소켓 메시지처럼 화면에 넘긴다
 * 시나리오를 바꾸면 처음 상태로 돌아간다. 프로덕션 빌드에는 들어가지 않는다.
 */
import type {
  AgentStatus,
  InteractionDetail,
  InteractionStatus,
  SummaryResponse,
  TranscriptSegment,
} from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import type { RealtimeEventPayloadMap, RealtimeEventType, RealtimeTransport } from '@/shared/ws';
import {
  CHAT_ANSWER,
  CHAT_EVIDENCE,
  initialInteractions,
  initialTranscripts,
  LIVE_LINES,
  makeSegment,
  VOICE_ANSWER,
  VOICE_QUESTION,
} from './liveData';
import {
  endedInteractions,
  endedTranscripts,
  initialSummary,
  readySummary,
  SUMMARY_TEXT,
} from './endedData';
import { readFixtureMeeting, updateFixtureMeeting } from './meetingStore';
import { getFixtureScenario, isEndedScenario, type FixtureScenario } from './scenario';

interface LiveState {
  scenario: FixtureScenario;
  transcripts: TranscriptSegment[];
  interactions: InteractionDetail[];
  /** A17 요약 상태 */
  summary: SummaryResponse;
  /** Idempotency-Key → interactionId */
  idempotency: Map<string, string>;
  nextInteractionId: number;
  nextLine: number;
  /** answering 시나리오의 진행 중 답변을 처음 연결될 때 이어서 진행했는지 */
  resumed: boolean;
}

let state: LiveState | null = null;
let sequence = 1000;
const listeners = new Set<(message: string) => void>();
const timers = new Set<ReturnType<typeof setTimeout>>();

export function live(scenario: FixtureScenario = getFixtureScenario()): LiveState {
  if (!state || state.scenario !== scenario) {
    for (const t of timers) clearTimeout(t);
    timers.clear();
    const now = Date.now();
    const ended = isEndedScenario(scenario);
    state = {
      scenario,
      transcripts: ended ? endedTranscripts() : initialTranscripts(scenario, now),
      interactions: ended ? endedInteractions(scenario) : initialInteractions(scenario, now),
      summary: initialSummary(scenario),
      idempotency: new Map(),
      nextInteractionId: 800,
      nextLine: 0,
      resumed: false,
    };
    if (scenario === 'summary-pending') {
      // 요약 생성 중 → 몇 초 뒤 완료. SUMMARY_STATUS_CHANGED 를 보낸다
      later(6000, () => {
        const s = live();
        s.summary = readySummary(SUMMARY_TEXT);
        emit('SUMMARY_STATUS_CHANGED', {
          status: 'READY',
          summaryId: s.summary.summary!.summaryId,
        });
      });
    }
  }
  return state;
}

function later(ms: number, fn: () => void) {
  const t = setTimeout(() => {
    timers.delete(t);
    fn();
  }, ms);
  timers.add(t);
}

export function emit<T extends RealtimeEventType>(type: T, payload: RealtimeEventPayloadMap[T]) {
  sequence += 1;
  const meeting = readFixtureMeeting(live().scenario);
  const message = JSON.stringify({
    type,
    meetingId: meeting.meetingId,
    eventSequence: String(sequence),
    occurredAt: new Date().toISOString(),
    payload,
  });
  for (const l of listeners) l(message);
}

// ---------- AI 입장 (A04) ----------

function setAgent(agentStatus: AgentStatus) {
  updateFixtureMeeting(live().scenario, { agentStatus });
  emit('AGENT_STATUS_CHANGED', { agentStatus, reasonCode: null });
}

export function startAgentJoin() {
  setAgent('CONNECTING');
  later(1500, () => setAgent('LOBBY'));
  later(4000, () => setAgent('CONNECTED'));
}

// ---------- 문답 (A12·A13) ----------

function setInteraction(id: string, patch: Partial<InteractionDetail>) {
  const s = live();
  const i = s.interactions.find((x) => x.interactionId === id);
  if (!i) return null;
  Object.assign(i, patch);
  if (patch.status) {
    const finished = isInteractionFinished(patch.status);
    if (i.meetingId === readFixtureMeeting(s.scenario).meetingId) {
      updateFixtureMeeting(s.scenario, {
        activeInteraction: finished ? null : { interactionId: id, status: patch.status },
      });
    }
    emit('INTERACTION_STATUS_CHANGED', {
      interactionId: id,
      status: patch.status,
      reasonCode: null,
    });
  }
  return i;
}

const isLive = (id: string) => {
  const i = live().interactions.find((x) => x.interactionId === id);
  return !!i && !isInteractionFinished(i.status) && i.status !== 'CANCELING';
};

function step(id: string, ms: number, fn: () => void) {
  later(ms, () => {
    if (isLive(id)) fn();
  });
}

function completeChat(id: string, delay: number) {
  step(id, delay, () =>
    setInteraction(id, {
      status: 'COMPLETED',
      answerText: CHAT_ANSWER,
      evidence: CHAT_EVIDENCE,
      responseStartedAt: new Date().toISOString(),
      responseEndedAt: new Date().toISOString(),
    }),
  );
}

export function createInteraction(
  channel: 'VOICE' | 'CHAT',
  questionText: string | null,
  askedBy: string,
  meetingId: string = readFixtureMeeting(live().scenario).meetingId,
): InteractionDetail {
  const s = live();
  const id = String(s.nextInteractionId++);
  const now = new Date().toISOString();
  const current = meetingId === readFixtureMeeting(s.scenario).meetingId;
  const interaction: InteractionDetail = {
    interactionId: id,
    meetingId,
    askedByParticipantId: askedBy,
    channel,
    invocationType: channel === 'CHAT' ? 'CHAT' : 'BUTTON',
    questionText: channel === 'CHAT' ? questionText : null,
    answerText: null,
    status: 'QUEUED',
    questionStartedAt: now,
    questionEndedAt: channel === 'CHAT' ? now : null,
    responseStartedAt: null,
    responseEndedAt: null,
    failReason: null,
    evidence: [],
  };
  s.interactions.push(interaction);
  if (current) {
    updateFixtureMeeting(s.scenario, {
      activeInteraction: { interactionId: id, status: 'QUEUED' },
    });
  }

  if (channel === 'CHAT') {
    step(id, 600, () => setInteraction(id, { status: 'GENERATING' }));
    completeChat(id, 3500);
  } else {
    step(id, 400, () => setInteraction(id, { status: 'LISTENING' }));
    step(id, 3000, () => {
      const seg = appendSegment([askedBy, VOICE_QUESTION, 'QUESTION'], 2500);
      emit('TRANSCRIPT_FINAL', { utteranceId: `utt-q-${id}`, segment: seg });
      setInteraction(id, {
        questionText: VOICE_QUESTION,
        questionEndedAt: new Date().toISOString(),
        status: 'GENERATING',
      });
    });
    step(id, 6000, () =>
      setInteraction(id, {
        status: 'COMPLETED',
        answerText: VOICE_ANSWER,
        evidence: [
          {
            evidenceId: `e${id}`,
            sourceType: 'TRANSCRIPT',
            sourceId: '5007',
            sourceUrl: null,
            available: true,
          },
        ],
        responseStartedAt: new Date().toISOString(),
        responseEndedAt: new Date().toISOString(),
      }),
    );
  }
  return interaction;
}

export function cancel(id: string): InteractionStatus {
  setInteraction(id, { status: 'CANCELING' });
  later(700, () => setInteraction(id, { status: 'CANCELED' }));
  return 'CANCELING';
}

// ---------- 전사 ----------

function appendSegment(line: Parameters<typeof makeSegment>[1], durationMs: number) {
  const s = live();
  const seq = (s.transcripts.at(-1)?.seq ?? 0) + 1;
  const seg = makeSegment(seq, line, Date.now() - durationMs, durationMs);
  s.transcripts.push(seg);
  return seg;
}

/** 수집 중이면 몇 초마다 한 발언을 중간 전사 → 확정 전사로 흘려보낸다 */
function speakNext() {
  const s = live();
  if (readFixtureMeeting(s.scenario).collectionStatus !== 'COLLECTING') return;
  const line = LIVE_LINES[s.nextLine % LIVE_LINES.length]!;
  s.nextLine += 1;
  const utteranceId = `utt-${s.scenario}-${s.nextLine}`;
  const words = line[1].split(' ');
  const startedAt = new Date().toISOString();
  const cut = (n: number) => words.slice(0, Math.max(1, Math.ceil(words.length * n))).join(' ');
  emit('TRANSCRIPT_PARTIAL', {
    utteranceId,
    text: cut(0.35),
    speakerParticipantId: line[0],
    startedAt,
  });
  later(1200, () =>
    emit('TRANSCRIPT_PARTIAL', {
      utteranceId,
      text: cut(0.7),
      speakerParticipantId: line[0],
      startedAt,
    }),
  );
  later(2400, () => {
    const seg = appendSegment(line, 2400);
    emit('TRANSCRIPT_FINAL', { utteranceId, segment: seg });
  });
}

let ticker: ReturnType<typeof setInterval> | null = null;
let dropped = false;

/** 소켓 대신 쓰는 연결. 실제 WebSocket 과 같은 콜백 순서를 지킨다 */
export const fixtureTransport: RealtimeTransport = (_meetingId, _ticket, handlers) => {
  const s = live();
  const listener = (m: string) => handlers.onMessage(m);
  let closed = false;
  const openTimer = setTimeout(() => {
    if (closed) return;
    listeners.add(listener);
    handlers.onOpen();
    if (s.scenario === 'answering' && !s.resumed) {
      s.resumed = true;
      completeChat('502', 3000);
    }
  }, 250);
  ticker ??= setInterval(speakNext, 5000);

  let dropTimer: ReturnType<typeof setTimeout> | null = null;
  if (s.scenario === 'realtime-drop' && !dropped) {
    dropTimer = setTimeout(() => {
      dropped = true;
      listeners.delete(listener);
      closed = true;
      handlers.onClose();
    }, 6000);
  }

  return () => {
    closed = true;
    clearTimeout(openTimer);
    if (dropTimer) clearTimeout(dropTimer);
    listeners.delete(listener);
    if (listeners.size === 0 && ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  };
};
