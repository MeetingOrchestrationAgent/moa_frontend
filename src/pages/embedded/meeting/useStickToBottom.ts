import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const THRESHOLD = 48;

/**
 * 채팅·전사 목록: 맨 아래를 보고 있으면 새 내용이 올 때 따라 내려가고, 위로 올려 읽는 중이면 그대로 둔다.
 * `version` 이 바뀔 때마다(새 내용) 확인한다. `follow` 가 false 면(종료된 회의 전사) 처음부터 위에서 읽는다.
 */
export function useStickToBottom<T extends HTMLElement>(version: unknown, follow = true) {
  const ref = useRef<T>(null);
  const atBottomRef = useRef(follow);
  const [atBottom, setAtBottom] = useState(true);

  const scrollToBottom = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    atBottomRef.current = true;
    setAtBottom(true);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const bottom = el.scrollHeight - el.scrollTop - el.clientHeight <= THRESHOLD;
      atBottomRef.current = bottom;
      setAtBottom(bottom);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    // 답변 글·근거처럼 뒤늦게 채워지는 내용으로 높이가 바뀌어도 맨 아래를 보고 있었으면 따라간다
    const content = el.firstElementChild;
    const observer =
      follow && content && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (atBottomRef.current) el.scrollTop = el.scrollHeight;
          })
        : null;
    if (content) observer?.observe(content);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [follow]);

  useLayoutEffect(() => {
    if (follow && atBottomRef.current) scrollToBottom();
  }, [version, follow, scrollToBottom]);

  return { ref, atBottom, scrollToBottom };
}
