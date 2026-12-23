import { describe, expect, it } from 'vitest';
import { createSseParser, type SseMessage } from './parse';

const collect = (chunks: string[]) => {
  const out: SseMessage[] = [];
  const parse = createSseParser((m) => out.push(m));
  chunks.forEach(parse);
  return out;
};

describe('createSseParser', () => {
  it('빈 줄마다 이벤트 이름과 데이터를 내보낸다', () => {
    expect(
      collect(['event:READY\ndata:{"meetingId":"m1"}\n\nevent:AI_CHUNK\ndata: {"delta":"a"}\n\n']),
    ).toEqual([
      { event: 'READY', data: '{"meetingId":"m1"}' },
      { event: 'AI_CHUNK', data: '{"delta":"a"}' },
    ]);
  });

  it('줄 중간이나 \\r\\n 사이에서 끊긴 조각을 이어 붙인다', () => {
    expect(collect(['event:AI_', 'CHUNK\r', '\ndata:{"x"', ':1}\r\n', '\r\n'])).toEqual([
      { event: 'AI_CHUNK', data: '{"x":1}' },
    ]);
  });

  it('주석과 데이터 없는 블록은 무시하고, 이름이 없으면 message 로 둔다', () => {
    expect(collect([':keep-alive\n\nevent:X\n\ndata:a\ndata:b\n\n'])).toEqual([
      { event: 'message', data: 'a\nb' },
    ]);
  });
});
