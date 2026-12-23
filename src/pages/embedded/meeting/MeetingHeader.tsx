import { paths } from '@/app/paths';
import type { MeetingDetail } from '@/shared/model';
import { cx, MoreMenu, StatusDot, Tabs, type MenuItem, type TabItem } from '@/shared/ui';
import styles from './MeetingHeader.module.css';
import { formatElapsed, meetingStatusLine } from './meetingStatus';
import { useNow } from './useNow';
import { EmbeddedHeader } from '../EmbeddedHeader';
import { projectContext } from '../project/projectRules';

export interface MeetingHeaderProps {
  meeting: MeetingDetail;
  projectName: string | null;
  menuItems: MenuItem[];
}

/** E-03·E-04·E-05 회의 머리: 뒤로가기(프로젝트) · 제목 · 상태 줄 · 탭 */
export function MeetingHeader({ meeting, projectName, menuItems }: MeetingHeaderProps) {
  const ended = meeting.meetingStatus === 'COMPLETED' || meeting.meetingStatus === 'ENDING';
  const id = meeting.meetingId;
  const tabs: TabItem[] = ended
    ? [
        { to: paths.embedded.meetingSummary(id), label: '요약' },
        { to: paths.embedded.meetingChat(id), label: 'AI 채팅' },
        { to: paths.embedded.meetingTranscript(id), label: '전체 전사 기록' },
      ]
    : [
        { to: paths.embedded.meetingChat(id), label: 'AI 채팅' },
        { to: paths.embedded.meetingTranscript(id), label: '전사 기록' },
      ];

  return (
    <EmbeddedHeader
      back={{ to: paths.embedded.project(meeting.projectId), label: projectName ?? '프로젝트' }}
      actions={<MoreMenu items={menuItems} />}
      context={projectName ? projectContext(projectName) : undefined}
      title={meeting.title}
      subtitle={<StatusLineView meeting={meeting} />}
      tabs={<Tabs label="회의 화면" items={tabs} />}
    />
  );
}

function StatusLineView({ meeting }: { meeting: MeetingDetail }) {
  const line = meetingStatusLine(meeting);
  const collecting = line.kind === 'live' && !!line.collection?.collecting;
  const now = useNow(collecting);

  if (line.kind === 'ended') return <span>{line.text}</span>;

  return (
    <>
      <span className={cx(styles.agent, line.agent.tone === 'danger' && styles.danger)}>
        <StatusDot tone={line.agent.tone} large />
        {line.agent.label}
      </span>
      {line.collection && (
        <>
          <span className={styles.sep} aria-hidden="true">
            ·
          </span>
          <span className={styles.collection}>
            {collecting && (
              <span className={cx(styles.bars, styles.live)} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
            )}
            {line.collection.label}
            {collecting && (
              <span className={styles.time} aria-label="회의 경과 시간">
                {formatElapsed(meeting.startedAt, now)}
              </span>
            )}
          </span>
        </>
      )}
    </>
  );
}
