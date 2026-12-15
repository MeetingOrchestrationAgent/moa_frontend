/**
 * 봇 연동 확인 패널(개발용)의 API 와 상태 계산.
 * 상대는 moa_meeting_bot 의 가짜 백엔드(Spring 대역)다. 경로는 명세(A03, A04)와 같게 두고,
 * 명세에 아직 없는 조작(음성 전달, 퇴장, 이벤트 스트림)은 /v1/dev/ 아래에 둔다.
 */
import { api } from '@/shared/api';

export type AgentStatus =
  'DISCONNECTED' | 'CONNECTING' | 'LOBBY' | 'CONNECTED' | 'RECONNECTING' | 'FAILED';

/** A03 응답 중 이 패널이 쓰는 값 */
export interface MeetingSummary {
  meetingId: string;
  webexMeetingId: string;
  title: string | null;
  agentStatus: AgentStatus;
}

export interface AudioStats {
  processingEpoch: number;
  receivedSeconds: number;
  frames: number;
  gapFrames: number;
  rms: number;
  latencyMs: number;
}

/** 가짜 백엔드 SSE 이벤트. W01 공통 필드(type, meetingId, occurredAt, payload)를 따른다 */
export interface DevEvent {
  type: string;
  meetingId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}

export interface BotView {
  agentStatus: AgentStatus;
  reasonCode: string | null;
  mediaReady: boolean;
  forwarding: boolean;
  processingEpoch: number;
  audio: AudioStats | null;
  logs: string[];
}

export const initialBotView: BotView = {
  agentStatus: 'DISCONNECTED',
  reasonCode: null,
  mediaReady: false,
  forwarding: false,
  processingEpoch: 0,
  audio: null,
  logs: [],
};

const MAX_LOGS = 30;

const ACTIVE: ReadonlySet<AgentStatus> = new Set([
  'CONNECTING',
  'LOBBY',
  'CONNECTED',
  'RECONNECTING',
]);
export const isAgentActive = (s: AgentStatus) => ACTIVE.has(s);

export const AGENT_STATUS_LABEL: Record<AgentStatus, string> = {
  DISCONNECTED: '연결 안 됨',
  CONNECTING: '입장 중',
  LOBBY: '로비 대기 (호스트가 입장 허용 필요)',
  CONNECTED: '회의 참가 중',
  RECONNECTING: '재연결 중',
  FAILED: '실패',
};

function withLog(view: BotView, at: string, message: string): BotView {
  const time = new Date(at).toLocaleTimeString();
  return { ...view, logs: [`${time} ${message}`, ...view.logs].slice(0, MAX_LOGS) };
}

/** 이벤트 하나를 화면 상태에 반영한다 */
export function applyDevEvent(view: BotView, event: DevEvent): BotView {
  const p = event.payload;
  switch (event.type) {
    case 'SNAPSHOT':
      return {
        ...view,
        agentStatus: (p.agentStatus as AgentStatus) ?? view.agentStatus,
        mediaReady: Boolean(p.mediaReady),
        forwarding: Boolean(p.forwarding),
        processingEpoch: Number(p.processingEpoch ?? 0),
      };
    case 'AGENT_STATUS_CHANGED': {
      const agentStatus = p.agentStatus as AgentStatus;
      const reasonCode = (p.reasonCode as string | null) ?? null;
      const next = {
        ...view,
        agentStatus,
        reasonCode,
        forwarding: isAgentActive(agentStatus) ? view.forwarding : false,
      };
      return withLog(
        next,
        event.occurredAt,
        `AI 상태 ${agentStatus}${reasonCode ? ` (${reasonCode})` : ''}`,
      );
    }
    case 'MEDIA_STATUS_CHANGED':
      return withLog(
        { ...view, mediaReady: Boolean(p.ready) },
        event.occurredAt,
        `미디어 연결(M03) ${p.ready ? '준비됨' : '끊김'}`,
      );
    case 'FORWARDING_CHANGED': {
      const forwarding = Boolean(p.forwarding);
      const processingEpoch = Number(p.processingEpoch ?? view.processingEpoch);
      return withLog(
        {
          ...view,
          forwarding,
          processingEpoch,
          audio: forwarding && processingEpoch !== view.processingEpoch ? null : view.audio,
        },
        event.occurredAt,
        `음성 전달 ${forwarding ? '시작' : '중지'} (세대 ${processingEpoch})`,
      );
    }
    case 'AUDIO_STATS':
      return { ...view, audio: p as unknown as AudioStats };
    case 'DEV_LOG':
      return withLog(view, event.occurredAt, String(p.message ?? ''));
    default:
      return view;
  }
}

/** RMS(0~1)를 0~100 막대 길이로. 말소리는 대개 0.01~0.2 라 로그 눈금이 보기 쉽다 */
export function rmsToPercent(rms: number): number {
  if (!(rms > 0)) return 0;
  const db = 20 * Math.log10(rms); // -60dB → 0, 0dB → 100
  return Math.max(0, Math.min(100, Math.round(((db + 60) / 60) * 100)));
}

export const botApi = {
  /** A03 */
  findMeeting: (webexMeetingRef: string) =>
    api.get<MeetingSummary>('/v1/meetings/by-webex', { query: { webexMeetingRef } }),
  /** A04 */
  joinAgent: (meetingId: string) =>
    api.post<{ meetingId: string; agentStatus: AgentStatus }>(
      `/v1/meetings/${encodeURIComponent(meetingId)}/agent/join`,
    ),
  /** 개발용 (A06 대역) */
  setAudioForwarding: (meetingId: string, enabled: boolean) =>
    api.post(`/v1/dev/meetings/${encodeURIComponent(meetingId)}/audio-forwarding`, { enabled }),
  /** 개발용 (A09 중 LEAVE) */
  leaveAgent: (meetingId: string) =>
    api.post(`/v1/dev/meetings/${encodeURIComponent(meetingId)}/agent/leave`),
  /**
   * 개발용 이벤트 폴링 (W01 대역). Cloudflare 임시 터널이 SSE 를 전달하지 않아 폴링을 쓴다.
   * after 를 빼면 SNAPSHOT 과 현재 커서를 받는다.
   */
  pollEvents: (meetingId: string, after: number | null) =>
    api.get<{ events: DevEvent[]; cursor: number }>(
      `/v1/dev/meetings/${encodeURIComponent(meetingId)}/events/poll`,
      after == null ? {} : { query: { after: String(after) } },
    ),
};
