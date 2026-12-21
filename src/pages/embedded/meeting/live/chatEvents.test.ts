import { describe, expect, it } from 'vitest';
import type { Interaction } from '@/shared/model';
import { applyChunk, applyFinished, parseChatEvent, upsertInteraction } from './chatEvents';

const base = (over: Partial<Interaction> = {}): Interaction => ({
  interactionId: '1',
  meetingId: 'm1',
  channel: 'CHAT',
  invocationType: 'CHAT',
  status: 'GENERATING',
  questionText: 'q',
  answerText: '',
  ...over,
});

describe('parseChatEvent', () => {
  it('백엔드 이벤트를 화면 이벤트로 바꾼다', () => {
    expect(parseChatEvent({ event: 'READY', data: '{"meetingId":"m1"}' }, 'm1')).toEqual({
      type: 'READY',
    });
    expect(
      parseChatEvent(
        { event: 'AI_CHUNK', data: '{"interactionId":3,"offset":2,"delta":"cd"}' },
        'm1',
      ),
    ).toEqual({ type: 'AI_CHUNK', interactionId: '3', offset: 2, delta: 'cd' });
    expect(
      parseChatEvent(
        { event: 'AI_DONE', data: '{"interactionId":3,"status":"COMPLETED","sources":[]}' },
        'm1',
      ),
    ).toEqual({ type: 'AI_DONE', interactionId: '3', status: 'COMPLETED' });
    expect(
      parseChatEvent(
        {
          event: 'INTERACTION_CANCELED',
          data: '{"interactionId":3,"status":"CANCELLED","answerText":"ab"}',
        },
        'm1',
      ),
    ).toMatchObject({
      type: 'INTERACTION_CANCELED',
      interaction: { interactionId: '3', status: 'CANCELED' },
    });
  });

  it('모르는 이벤트나 깨진 데이터는 버린다', () => {
    expect(parseChatEvent({ event: 'TRANSCRIPT_FINAL', data: '{}' }, 'm1')).toBeNull();
    expect(parseChatEvent({ event: 'AI_CHUNK', data: '{oops' }, 'm1')).toBeNull();
  });
});

describe('applyChunk', () => {
  it('offset 이 맞으면 이어 붙이고 겹친 부분은 건너뛴다', () => {
    let list = [base({ answerText: 'ab' })];
    list = applyChunk(list, { interactionId: '1', offset: 2, delta: 'cd' }).list;
    expect(list[0]!.answerText).toBe('abcd');
    list = applyChunk(list, { interactionId: '1', offset: 3, delta: 'de' }).list;
    expect(list[0]!.answerText).toBe('abcde');
    const same = applyChunk(list, { interactionId: '1', offset: 0, delta: 'ab' });
    expect(same).toEqual({ list, resync: false });
  });

  it('간격이 생기거나 모르는 문답이면 다시 읽게 한다', () => {
    const list = [base({ answerText: 'ab' })];
    expect(applyChunk(list, { interactionId: '1', offset: 5, delta: 'x' }).resync).toBe(true);
    expect(applyChunk(list, { interactionId: '9', offset: 0, delta: 'x' }).resync).toBe(true);
  });

  it('끝난 답변의 뒤늦은 조각은 무시한다', () => {
    const list = [base({ status: 'COMPLETED', answerText: 'ab' })];
    expect(applyChunk(list, { interactionId: '1', offset: 2, delta: 'c' })).toEqual({
      list,
      resync: false,
    });
  });
});

describe('upsertInteraction · applyFinished', () => {
  it('새 문답은 ID 순서로 넣고, 접수 이벤트가 이미 받은 답변을 지우지 않는다', () => {
    const list = [base({ interactionId: '2', answerText: '진행 중' })];
    const added = upsertInteraction(list, base({ interactionId: '1' }));
    expect(added.map((x) => x.interactionId)).toEqual(['1', '2']);
    const merged = upsertInteraction(added, base({ interactionId: '2', answerText: '' }));
    expect(merged[1]!.answerText).toBe('진행 중');
  });

  it('끝 상태를 반영한다', () => {
    expect(applyFinished([base()], '1', 'FAILED')[0]!.status).toBe('FAILED');
  });
});
