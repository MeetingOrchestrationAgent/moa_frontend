import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const THRESHOLD = 48;

/**
 * 채팅·전사 목록: 맨 아래를 보고 있으면 새 내용이 올 때 따라 내려가고, 위로 올려 읽는 중이면 그대로 둔다.
 * `version` 이 바뀔 때마다(새 내용) 확인한다.
 */
export function useStickToBottom<T extends HTMLElement>(version: unknown) {
  const ref = useRef<T>(null);
  const atBottomRef = useRef(true);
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
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    if (atBottomRef.current) scrollToBottom();
  }, [version, scrollToBottom]);

  return { ref, atBottom, scrollToBottom };
}
