import { describe, expect, it } from 'vitest';
import {
  activeInteractionId,
  canCancel,
  chatBlockReason,
  urlHost,
  voiceBlockReason,
} from './chatRules';

const m = {
  agentStatus: 'CONNECTED',
  collectionStatus: 'COLLECTING',
  activeInteraction: null,
  myParticipantId: '1',
  myRole: 'PARTICIPANT',
} as const;

describe('질문 잠금', () => {
  it('끝난 문답은 잠금으로 보지 않는다', () => {
    expect(
      activeInteractionId({ activeInteraction: { interactionId: '5', status: 'GENERATING' } }),
    ).toBe('5');
    expect(
      activeInteractionId({ activeInteraction: { interactionId: '5', status: 'COMPLETED' } }),
    ).toBeNull();
    expect(activeInteractionId({ activeInteraction: null })).toBeNull();
  });
});

describe('voiceBlockReason', () => {
  it('AI 연결·수집 중·잠금 없음이면 호출할 수 있다', () => {
    expect(voiceBlockReason(m)).toBeNull();
  });
  it('막는 이유를 순서대로 알려 준다', () => {
    expect(voiceBlockReason({ ...m, agentStatus: 'LOBBY', collectionStatus: 'STOPPED' })).toMatch(
      /연결/,
    );
    expect(voiceBlockReason({ ...m, collectionStatus: 'PAUSED' })).toMatch(/수집/);
    expect(
      voiceBlockReason({ ...m, activeInteraction: { interactionId: '5', status: 'QUEUED' } }),
    ).toMatch(/다른 질문/);
  });
});

describe('chatBlockReason', () => {
  it('채팅은 수집 상태와 상관없이 잠금만 본다', () => {
    expect(
      chatBlockReason({ ...m, agentStatus: 'DISCONNECTED', collectionStatus: 'STOPPED' }),
    ).toBeNull();
    expect(
      chatBlockReason({ ...m, activeInteraction: { interactionId: '5', status: 'LISTENING' } }),
    ).toMatch(/다른 질문/);
  });
});

describe('canCancel', () => {
  it('질문자 본인 또는 회의 관리자, 진행 중일 때만', () => {
    expect(canCancel(m, { askedByParticipantId: '1', status: 'GENERATING' })).toBe(true);
    expect(canCancel(m, { askedByParticipantId: '2', status: 'GENERATING' })).toBe(false);
    expect(
      canCancel({ ...m, myRole: 'HOST' }, { askedByParticipantId: null, status: 'LISTENING' }),
    ).toBe(true);
    expect(canCancel(m, { askedByParticipantId: '1', status: 'COMPLETED' })).toBe(false);
    expect(canCancel(m, { askedByParticipantId: '1', status: 'CANCELING' })).toBe(false);
  });
});

describe('urlHost', () => {
  it('도메인만, 잘못된 주소면 null', () => {
    expect(urlHost('https://developers.example.com/pg/webhook')).toBe('developers.example.com');
    expect(urlHost('not a url')).toBeNull();
  });
});
