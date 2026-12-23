import { describe, expect, it } from 'vitest';
import type { MeetingDetail } from '@/shared/model';
import { agentNotice, collectionNotice, formatElapsed, meetingStatusLine } from './meetingStatus';

const live: MeetingDetail = {
  meetingId: 'm',
  projectId: 'p',
  webexMeetingId: 'w',
  title: 't',
  meetingStatus: 'IN_PROGRESS',
  agentStatus: 'CONNECTED',
  startedAt: '2026-11-26T05:00:00Z',
  endedAt: null,
  myParticipantId: '1',
  myRole: 'ATTENDEE',
  collectionStatus: 'COLLECTING',
  myConsent: 'ACCEPTED',
  consentSatisfied: true,
};

describe('formatElapsed', () => {
  it('startedAt 부터 HH:MM:SS', () => {
    const start = Date.parse('2026-11-26T05:00:00Z');
    expect(formatElapsed('2026-11-26T05:00:00Z', start + (35 * 60 + 2) * 1000)).toBe('00:35:02');
    expect(formatElapsed('2026-11-26T05:00:00Z', start + 26 * 3600 * 1000)).toBe('26:00:00');
    expect(formatElapsed(null, start)).toBe('00:00:00');
    expect(formatElapsed('2026-11-26T05:00:00Z', start - 1000)).toBe('00:00:00');
  });
});

describe('meetingStatusLine', () => {
  it('연결됨이면 수집 상태를 붙인다', () => {
    expect(meetingStatusLine(live)).toEqual({
      kind: 'live',
      agent: { label: '연결됨', tone: 'success' },
      collection: { label: '음성 수집 중', collecting: true },
    });
    expect(meetingStatusLine({ ...live, collectionStatus: 'WAITING_CONSENT' })).toMatchObject({
      collection: { label: '동의 대기 중', collecting: false },
    });
  });

  it('AI 가 연결되지 않았으면 연결 상태만', () => {
    expect(meetingStatusLine({ ...live, agentStatus: 'LOBBY' })).toMatchObject({
      agent: { label: 'AI 입장 허용 대기' },
      collection: null,
    });
    expect(meetingStatusLine({ ...live, agentStatus: 'FAILED' })).toMatchObject({
      agent: { tone: 'danger' },
    });
  });

  it('종료된 회의는 시작–종료 시각', () => {
    const line = meetingStatusLine({
      ...live,
      meetingStatus: 'COMPLETED',
      endedAt: '2026-11-26T06:10:00Z',
    });
    expect(line.kind).toBe('ended');
    expect(line.kind === 'ended' && line.text).toMatch(
      /^종료됨 · 2026\.11\.26 \d{2}:00 – \d{2}:10$/,
    );
  });
});

describe('collectionNotice', () => {
  it('참석자 · 수집 중이면 안내하지 않는다', () => {
    expect(collectionNotice(live)).toBeNull();
  });

  it('내가 거절·철회했으면 다시 동의하기', () => {
    expect(
      collectionNotice({ ...live, myConsent: 'REVOKED', collectionStatus: 'WAITING_CONSENT' }),
    ).toMatchObject({
      title: '음성 수집 동의를 철회했습니다',
      reconsent: true,
      control: null,
    });
  });

  it('회의 관리자: 수집 중이면 일시중지', () => {
    expect(collectionNotice({ ...live, myRole: 'HOST' })?.control).toEqual({
      action: 'PAUSE',
      label: '일시중지',
      disabledReason: null,
    });
  });

  it('회의 관리자: 동의가 모자라면 재개를 막고 이유를 준다', () => {
    const n = collectionNotice({
      ...live,
      myRole: 'HOST',
      collectionStatus: 'WAITING_CONSENT',
      consentSatisfied: false,
    });
    expect(n?.tone).toBe('warning');
    expect(n?.control).toMatchObject({
      action: 'RESUME',
      disabledReason: expect.stringContaining('동의'),
    });
  });

  it('회의 관리자: AI 미연결이면 수집 시작을 막는다', () => {
    expect(
      collectionNotice({
        ...live,
        myRole: 'HOST',
        collectionStatus: 'STOPPED',
        agentStatus: 'LOBBY',
      })?.control,
    ).toMatchObject({ action: 'START', disabledReason: expect.stringContaining('AI') });
  });

  it('종료된 회의는 안내하지 않는다', () => {
    expect(collectionNotice({ ...live, meetingStatus: 'COMPLETED', myConsent: 'DECLINED' })).toBeNull();
  });
});

describe('agentNotice', () => {
  it('연결됐거나 종료된 회의면 안내하지 않는다', () => {
    expect(agentNotice(live)).toBeNull();
    expect(agentNotice({ ...live, agentStatus: 'FAILED', meetingStatus: 'COMPLETED' })).toBeNull();
  });

  it('미입장·연결 실패: 회의 관리자에게만 입장 버튼', () => {
    expect(agentNotice({ ...live, agentStatus: 'DISCONNECTED', myRole: 'HOST' })).toMatchObject({
      joinLabel: 'AI 입장',
    });
    expect(agentNotice({ ...live, agentStatus: 'DISCONNECTED' })?.joinLabel).toBeNull();
    expect(agentNotice({ ...live, agentStatus: 'FAILED', myRole: 'HOST' })).toMatchObject({
      tone: 'warning',
      joinLabel: '다시 입장',
    });
  });

  it('입장 중·대기실·재연결 중은 진행 표시만', () => {
    for (const agentStatus of ['CONNECTING', 'LOBBY', 'RECONNECTING'] as const) {
      expect(agentNotice({ ...live, agentStatus, myRole: 'HOST' })).toMatchObject({
        busy: true,
        joinLabel: null,
      });
    }
  });
});
