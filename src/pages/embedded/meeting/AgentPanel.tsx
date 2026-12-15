import { isApiError } from '@/shared/api';
import type { MeetingDetail } from '@/shared/model';
import { Button, cx, Dots, StatusDot } from '@/shared/ui';
import styles from './CollectionPanel.module.css';
import { useJoinAgentMutation } from './live/liveQueries';
import type { AgentNotice } from './meetingStatus';

export interface AgentPanelProps {
  meeting: MeetingDetail;
  notice: AgentNotice;
}

/** AI 연결 안내와 회의 관리자의 AI 입장 (A04). 디자인에 없어 수집 안내 카드 모양을 따른다 */
export function AgentPanel({ meeting, notice }: AgentPanelProps) {
  const join = useJoinAgentMutation(meeting.meetingId);
  const errorText = join.error
    ? isApiError(join.error)
      ? join.error.message
      : 'AI 를 입장시키지 못했습니다.'
    : null;

  return (
    <section
      className={cx(styles.panel, notice.tone === 'warning' && styles.warning)}
      aria-label="AI 연결 상태"
      aria-live="polite"
    >
      <div className={styles.head}>
        <StatusDot tone={notice.tone === 'warning' ? 'danger' : 'neutral'} className={styles.dot} />
        <div className={styles.text}>
          <span className={styles.title}>
            {notice.title}
            {notice.busy && <Dots className={styles.busy} />}
          </span>
          {notice.description && <span className={styles.description}>{notice.description}</span>}
        </div>
      </div>
      {notice.joinLabel && (
        <div className={styles.actions}>
          <Button
            variant="primary"
            size="md"
            disabled={join.isPending}
            aria-busy={join.isPending}
            onClick={() => join.mutate()}
          >
            {notice.joinLabel}
          </Button>
        </div>
      )}
      {errorText && (
        <p className={styles.error} role="alert">
          {errorText}
        </p>
      )}
    </section>
  );
}
