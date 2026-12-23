import { describe, expect, it } from 'vitest';
import { toInteraction, toInteractionDetail, toInteractionStatus } from './interactions';

describe('문답 응답 변환 (백엔드 → 화면 모델)', () => {
  it('백엔드 상태 값을 명세 상태로 바꾼다', () => {
    expect(toInteractionStatus('COLLECTING')).toBe('LISTENING');
    expect(toInteractionStatus('PROCESSING')).toBe('GENERATING');
    expect(toInteractionStatus('CANCELLED')).toBe('CANCELED');
    expect(toInteractionStatus('COMPLETED')).toBe('COMPLETED');
    expect(toInteractionStatus('CANCELED')).toBe('CANCELED');
    expect(toInteractionStatus('???')).toBe('FAILED');
  });

  it('숫자 ID 와 askerParticipantId 를 바꾸고 없는 채널 값은 CHAT 으로 채운다', () => {
    expect(
      toInteraction(
        {
          interactionId: 12,
          askerParticipantId: 3001,
          questionText: 'q',
          answerText: '',
          status: 'PROCESSING',
        },
        'm1',
      ),
    ).toMatchObject({
      interactionId: '12',
      meetingId: 'm1',
      askedByParticipantId: '3001',
      channel: 'CHAT',
      invocationType: 'CHAT',
      status: 'GENERATING',
      questionText: 'q',
    });
  });

  it('명세 모양 응답(가짜 데이터)은 그대로 둔다', () => {
    const spec = {
      interactionId: '5',
      meetingId: 'm2',
      askedByParticipantId: null,
      channel: 'VOICE',
      invocationType: 'WAKEWORD',
      status: 'SPEAKING',
    };
    expect(toInteraction(spec, 'm1')).toMatchObject(spec);
  });

  it('{ interaction, evidence } 로 감싼 상세를 펼치고 근거 id 를 evidenceId 로 바꾼다', () => {
    const d = toInteractionDetail(
      {
        interaction: { interactionId: 7, status: 'COMPLETED', answerText: 'a' },
        evidence: [
          {
            id: 1,
            interactionId: 7,
            sourceType: 'EXTERNAL',
            sourceId: null,
            sourceUrl: 'https://x.dev',
          },
        ],
      },
      'm1',
    );
    expect(d.interactionId).toBe('7');
    expect(d.evidence).toEqual([
      expect.objectContaining({
        evidenceId: '1',
        sourceType: 'EXTERNAL',
        sourceUrl: 'https://x.dev',
        available: true,
      }),
    ]);
  });
});
