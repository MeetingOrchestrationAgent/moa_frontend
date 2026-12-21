/** text/event-stream 한 건. event 가 없으면 'message' */
export interface SseMessage {
  event: string;
  data: string;
  id?: string;
}

/**
 * text/event-stream 파서. 네트워크 조각을 순서대로 넣으면 빈 줄을 만날 때마다 메시지를 내보낸다.
 * 조각이 줄 중간에서 끊겨도 된다. 주석(':' 로 시작)은 무시한다 (Spring 의 keep-alive 등).
 */
export function createSseParser(onMessage: (message: SseMessage) => void) {
  let buffer = '';
  let event = '';
  let data: string[] = [];
  let id: string | undefined;

  const dispatch = () => {
    if (data.length > 0) {
      onMessage({ event: event || 'message', data: data.join('\n'), ...(id ? { id } : {}) });
    }
    event = '';
    data = [];
  };

  const line = (text: string) => {
    if (text === '') return dispatch();
    if (text.startsWith(':')) return;
    const colon = text.indexOf(':');
    const field = colon === -1 ? text : text.slice(0, colon);
    let value = colon === -1 ? '' : text.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
    else if (field === 'id') id = value;
  };

  return (chunk: string) => {
    buffer += chunk;
    // \r\n 이 두 조각으로 나뉘어 올 수 있어 마지막 \r 은 다음 조각까지 기다린다
    const re = /\r\n|\r(?!$)|\n/g;
    let start = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(buffer))) {
      line(buffer.slice(start, m.index));
      start = m.index + m[0].length;
    }
    buffer = buffer.slice(start);
  };
}
