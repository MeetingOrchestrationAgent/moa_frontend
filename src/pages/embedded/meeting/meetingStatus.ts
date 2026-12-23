import type { CollectionAction } from '@/shared/api/endpoints';
import type { AgentStatus, CollectionStatus, MeetingDetail } from '@/shared/model';

export type Tone = 'success' | 'danger' | 'neutral';

/** 회의 머리 상태 줄. "연결됨 · 음성 수집 중 00:35:02" */
export type StatusLine =
  | { kind: 'ended'; text: string }
  | {
      kind: 'live';
      agent: { label: string; tone: Tone };
      /** AI 가 연결된 동안만 수집 상태를 붙인다 */
      collection: { label: string; collecting: boolean } | null;
    };

const AGENT_LABEL: Record<AgentStatus, { label: string; tone: Tone }> = {
  DISCONNECTED: { label: 'AI 미입장', tone: 'neutral' },
  CONNECTING: { label: 'AI 입장 중', tone: 'neutral' },
  LOBBY: { label: 'AI 입장 허용 대기', tone: 'neutral' },
  CONNECTED: { label: '연결됨', tone: 'success' },
  RECONNECTING: { label: '재연결 중', tone: 'neutral' },
  FAILED: { label: '연결 실패', tone: 'danger' },
};

const COLLECTION_LABEL: Record<CollectionStatus, string> = {
  COLLECTING: '음성 수집 중',
  WAITING_CONSENT: '동의 대기 중',
  PAUSED: '수집 일시중지',
  STOPPED: '수집 전',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** 경과 시간 HH:MM:SS. 시작 전이거나 시각이 없으면 00:00:00 */
export function formatElapsed(startedAt: string | null | undefined, now: number): string {
  const start = startedAt ? Date.parse(startedAt) : NaN;
  const sec = Number.isNaN(start) ? 0 : Math.max(0, Math.floor((now - start) / 1000));
  return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}

/** 2026.11.26 14:00 (브라우저 시간대) */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 14:31 (브라우저 시간대) */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 14:31:48 (브라우저 시간대). 전사 발언 시각 */
export function formatClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function meetingStatusLine(
  m: Pick<
    MeetingDetail,
    'meetingStatus' | 'agentStatus' | 'collectionStatus' | 'startedAt' | 'endedAt'
  >,
): StatusLine {
  if (m.meetingStatus === 'COMPLETED' || m.meetingStatus === 'ENDING') {
    const label = m.meetingStatus === 'ENDING' ? '종료 중' : '종료됨';
    const range =
      m.startedAt && m.endedAt
        ? ` · ${formatDateTime(m.startedAt)} – ${formatTime(m.endedAt)}`
        : m.startedAt
          ? ` · ${formatDateTime(m.startedAt)}`
          : '';
    return { kind: 'ended', text: `${label}${range}` };
  }
  return {
    kind: 'live',
    agent: AGENT_LABEL[m.agentStatus],
    collection:
      m.agentStatus === 'CONNECTED'
        ? {
            label: COLLECTION_LABEL[m.collectionStatus],
            collecting: m.collectionStatus === 'COLLECTING',
          }
        : null,
  };
}

/** 회의 관리자 수집 제어 버튼 하나. disabledReason 이 있으면 누를 수 없다 */
export interface CollectionControl {
  action: CollectionAction;
  label: string;
  disabledReason: string | null;
}

/** 본문 위 수집 안내. 회의 관리자에게는 제어 버튼을 함께 준다 */
export interface CollectionNotice {
  tone: 'info' | 'warning';
  title: string;
  description: string | null;
  /** 내가 거절·철회한 경우 다시 동의하기 */
  reconsent: boolean;
  control: CollectionControl | null;
}

/**
 * 진행 중 회의의 수집 안내. 참석자가 볼 것이 없으면(수집 중) null.
 * 정책(명세 A05–A06): 수집 대상 전원 동의가 필요하고, 조건이 복구되면 회의 관리자가 재개한다.
 */
export function collectionNotice(
  m: Pick<
    MeetingDetail,
    | 'meetingStatus'
    | 'agentStatus'
    | 'collectionStatus'
    | 'consentSatisfied'
    | 'myConsent'
    | 'myRole'
  >,
): CollectionNotice | null {
  if (m.meetingStatus !== 'IN_PROGRESS' && m.meetingStatus !== 'REGISTERED') return null;

  const isHost = m.myRole === 'HOST' || m.myRole === 'ADMIN';
  const control = isHost ? hostControl(m) : null;
  const iDeclined = m.myConsent === 'DECLINED' || m.myConsent === 'REVOKED';

  if (iDeclined) {
    return {
      tone: 'warning',
      title:
        m.myConsent === 'REVOKED'
          ? '음성 수집 동의를 철회했습니다'
          : '음성 수집에 동의하지 않았습니다',
      description: '참석자 모두 동의해야 회의 음성을 수집합니다. 지금은 수집이 멈춰 있습니다.',
      reconsent: true,
      control,
    };
  }

  switch (m.collectionStatus) {
    case 'COLLECTING':
      // 참석자에게는 머리 상태 줄로 충분하다. 회의 관리자에게만 일시중지를 보여 준다
      return control
        ? {
            tone: 'info',
            title: '음성을 수집하고 있습니다',
            description: null,
            reconsent: false,
            control,
          }
        : null;
    case 'WAITING_CONSENT':
      return m.consentSatisfied
        ? {
            tone: 'info',
            title: '모든 참석자가 동의했습니다',
            description: isHost
              ? '수집을 재개할 수 있습니다.'
              : '회의 관리자가 재개하면 음성 수집이 시작됩니다.',
            reconsent: false,
            control,
          }
        : {
            tone: 'warning',
            title: '동의하지 않은 참석자가 있어 수집을 기다리고 있습니다',
            // 회의 관리자에게는 버튼의 비활성 이유가 같은 내용을 말한다
            description: isHost
              ? null
              : '참석자 모두 동의하면 회의 관리자가 수집을 재개할 수 있습니다.',
            reconsent: false,
            control,
          };
    case 'PAUSED':
      return {
        tone: 'info',
        title: '음성 수집이 일시중지되었습니다',
        description: isHost ? null : '회의 관리자가 재개하면 다시 수집합니다.',
        reconsent: false,
        control,
      };
    case 'STOPPED':
      return {
        tone: 'info',
        title: '아직 음성을 수집하지 않습니다',
        description: isHost ? null : '회의 관리자가 수집을 시작하면 전사 기록이 쌓입니다.',
        reconsent: false,
        control,
      };
  }
}

function hostControl(
  m: Pick<MeetingDetail, 'agentStatus' | 'collectionStatus' | 'consentSatisfied'>,
): CollectionControl {
  if (m.collectionStatus === 'COLLECTING') {
    return { action: 'PAUSE', label: '일시중지', disabledReason: null };
  }
  const action: CollectionAction = m.collectionStatus === 'STOPPED' ? 'START' : 'RESUME';
  const label = action === 'START' ? '수집 시작' : '재개';
  const disabledReason =
    m.agentStatus !== 'CONNECTED'
      ? 'AI 가 회의에 연결되어야 수집할 수 있습니다.'
      : !m.consentSatisfied
        ? '모든 참석자가 동의해야 수집할 수 있습니다.'
        : null;
  return { action, label, disabledReason };
}

/** AI 연결 안내. 연결됐으면 null. 회의 관리자(HOST)에게는 A04 입장 버튼을 준다 */
export interface AgentNotice {
  tone: 'info' | 'warning';
  title: string;
  description: string | null;
  /** A04 버튼 글자. 버튼이 없으면 null */
  joinLabel: string | null;
  /** 진행 중 표시 (입장 중·재연결 중) */
  busy: boolean;
}

export function agentNotice(
  m: Pick<MeetingDetail, 'meetingStatus' | 'agentStatus' | 'myRole'>,
): AgentNotice | null {
  if (m.meetingStatus !== 'IN_PROGRESS' && m.meetingStatus !== 'REGISTERED') return null;
  const isHost = m.myRole === 'HOST' || m.myRole === 'ADMIN';
  switch (m.agentStatus) {
    case 'CONNECTED':
      return null;
    case 'DISCONNECTED':
      return {
        tone: 'info',
        title: 'AI 가 아직 회의에 들어오지 않았습니다',
        description: isHost
          ? 'AI 를 입장시키면 전사와 AI 답변을 쓸 수 있습니다.'
          : '회의 관리자가 AI 를 입장시키면 전사와 AI 답변을 쓸 수 있습니다.',
        joinLabel: isHost ? 'AI 입장' : null,
        busy: false,
      };
    case 'CONNECTING':
      return {
        tone: 'info',
        title: 'AI 가 회의에 들어가는 중입니다',
        description: null,
        joinLabel: null,
        busy: true,
      };
    case 'LOBBY':
      return {
        tone: 'info',
        title: 'AI 가 Webex 대기실에서 기다리고 있습니다',
        description: 'Webex 회의 호스트가 참가자 목록에서 MOA 의 입장을 허용해야 연결됩니다.',
        joinLabel: null,
        busy: true,
      };
    case 'RECONNECTING':
      return {
        tone: 'warning',
        title: 'AI 연결이 끊겨 다시 연결하는 중입니다',
        description: '다시 연결되는 동안 전사와 AI 호출이 멈춥니다.',
        joinLabel: null,
        busy: true,
      };
    case 'FAILED':
      return {
        tone: 'warning',
        title: 'AI 가 회의에 연결하지 못했습니다',
        description: isHost ? null : '회의 관리자가 AI 를 다시 입장시킬 수 있습니다.',
        joinLabel: isHost ? '다시 입장' : null,
        busy: false,
      };
  }
}
