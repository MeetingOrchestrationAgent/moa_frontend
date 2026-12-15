import { useMatches } from 'react-router';
import { StateView } from '@/shared/ui';
import { isPlaceholderHandle } from '../placeholder';
import { TabPane } from './TabPane';

export interface MeetingTabPlaceholderProps {
  code?: string;
  title?: string;
  task?: string;
}

/** 회의 탭 화면 자리. 회의 머리·안내는 MeetingLayout 이 그린다 */
export function MeetingTabPlaceholder(props: MeetingTabPlaceholderProps) {
  const handle = useMatches()
    .map((m) => m.handle)
    .reverse()
    .find(isPlaceholderHandle);
  const code = props.code ?? handle?.code;
  const title = props.title ?? handle?.title;
  const task = props.task ?? handle?.task;
  return (
    <TabPane>
      <StateView
        kind="empty"
        title={code ? `${code} ${title}` : '준비 중인 화면'}
        description={task ? `WBS ${task} 에서 구현합니다.` : undefined}
      />
    </TabPane>
  );
}
