import { useMatches } from 'react-router';
import { StateView } from '@/shared/ui';
import { isPlaceholderHandle } from '../placeholder';

/** 회의 탭 화면 자리. 회의 머리·수집 안내는 MeetingLayout 이 그린다 */
export function MeetingTabPlaceholder() {
  const handle = useMatches()
    .map((m) => m.handle)
    .reverse()
    .find(isPlaceholderHandle);
  return (
    <StateView
      kind="empty"
      title={handle ? `${handle.code} ${handle.title}` : '준비 중인 화면'}
      description={handle ? `WBS ${handle.task} 에서 구현합니다.` : undefined}
    />
  );
}
