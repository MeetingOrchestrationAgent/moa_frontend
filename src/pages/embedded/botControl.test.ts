import { describe, expect, it } from 'vitest';
import { applyDevEvent, initialBotView, rmsToPercent, type DevEvent } from './botControl';

const ev = (type: string, payload: Record<string, unknown>): DevEvent => ({
  type,
  meetingId: 'm1',
  occurredAt: '2026-12-15T00:00:00.000Z',
  payload,
});

describe('applyDevEvent', () => {
  it('SNAPSHOT 으로 현재 상태를 맞춘다', () => {
    const v = applyDevEvent(
      initialBotView,
      ev('SNAPSHOT', {
        agentStatus: 'CONNECTED',
        mediaReady: true,
        forwarding: true,
        processingEpoch: 2,
      }),
    );
    expect(v).toMatchObject({
      agentStatus: 'CONNECTED',
      mediaReady: true,
      forwarding: true,
      processingEpoch: 2,
    });
  });

  it('AI 가 연결을 잃으면 음성 전달도 꺼진 것으로 본다', () => {
    const on = { ...initialBotView, agentStatus: 'CONNECTED' as const, forwarding: true };
    const v = applyDevEvent(
      on,
      ev('AGENT_STATUS_CHANGED', { agentStatus: 'FAILED', reasonCode: 'LOBBY_TIMEOUT' }),
    );
    expect(v).toMatchObject({
      agentStatus: 'FAILED',
      reasonCode: 'LOBBY_TIMEOUT',
      forwarding: false,
    });
    expect(v.logs[0]).toContain('FAILED (LOBBY_TIMEOUT)');
  });

  it('새 세대로 전달을 시작하면 이전 음성 통계를 지운다', () => {
    const before = {
      ...initialBotView,
      processingEpoch: 1,
      audio: {
        processingEpoch: 1,
        receivedSeconds: 3,
        frames: 30,
        gapFrames: 0,
        rms: 0.1,
        latencyMs: 5,
      },
    };
    const v = applyDevEvent(
      before,
      ev('FORWARDING_CHANGED', { forwarding: true, processingEpoch: 2 }),
    );
    expect(v).toMatchObject({ forwarding: true, processingEpoch: 2, audio: null });
    const stats = {
      processingEpoch: 2,
      receivedSeconds: 1,
      frames: 10,
      gapFrames: 0,
      rms: 0.2,
      latencyMs: 3,
    };
    expect(applyDevEvent(v, ev('AUDIO_STATS', stats)).audio).toEqual(stats);
  });

  it('로그는 최신순으로 30개까지만', () => {
    let v = initialBotView;
    for (let i = 0; i < 35; i++) v = applyDevEvent(v, ev('DEV_LOG', { message: `m${i}` }));
    expect(v.logs).toHaveLength(30);
    expect(v.logs[0]).toContain('m34');
  });

  it('모르는 이벤트는 무시한다', () => {
    expect(applyDevEvent(initialBotView, ev('SOMETHING', {}))).toBe(initialBotView);
  });
});

describe('rmsToPercent', () => {
  it('-60dB 이하는 0, 0dB 는 100', () => {
    expect(rmsToPercent(0)).toBe(0);
    expect(rmsToPercent(0.001)).toBe(0);
    expect(rmsToPercent(1)).toBe(100);
    expect(rmsToPercent(0.1)).toBe(67);
  });
});
