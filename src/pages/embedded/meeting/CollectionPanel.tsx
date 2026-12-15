import { isApiError } from '@/shared/api';
import type { MeetingDetail } from '@/shared/model';
import { Button, cx, StatusDot } from '@/shared/ui';
import styles from './CollectionPanel.module.css';
import { useCollectionMutation } from './meetingQueries';
import { collectionNotice } from './meetingStatus';

export interface CollectionPanelProps {
  meeting: MeetingDetail;
  onReconsent: () => void;
}

/** 수집 대기 이유와 회의 관리자(HOST)의 수집 시작·일시중지·재개 (A06) */
export function CollectionPanel({ meeting, onReconsent }: CollectionPanelProps) {
  const notice = collectionNotice(meeting);
  const control = useCollectionMutation(meeting.meetingId);
  if (!notice) return null;

  const c = notice.control;
  const reasonId = `collection-reason-${meeting.meetingId}`;
  const errorText = control.error
    ? isApiError(control.error)
      ? control.error.message
      : '요청을 처리하지 못했습니다.'
    : null;

  return (
    <section
      className={cx(styles.panel, notice.tone === 'warning' && styles.warning)}
      aria-label="음성 수집 상태"
      aria-live="polite"
    >
      <div className={styles.head}>
        <StatusDot tone={notice.tone === 'warning' ? 'danger' : 'neutral'} className={styles.dot} />
        <div className={styles.text}>
          <span className={styles.title}>{notice.title}</span>
          {notice.description && <span className={styles.description}>{notice.description}</span>}
          {c?.disabledReason && (
            <span id={reasonId} className={styles.reason}>
              {c.disabledReason}
            </span>
          )}
        </div>
      </div>
      {(notice.reconsent || c) && (
        <div className={styles.actions}>
          {notice.reconsent && (
            <Button variant="primary" size="md" onClick={onReconsent}>
              다시 동의하기
            </Button>
          )}
          {c && (
            <Button
              variant={c.action === 'PAUSE' ? 'secondary' : 'primary'}
              size="md"
              disabled={!!c.disabledReason || control.isPending}
              aria-describedby={c.disabledReason ? reasonId : undefined}
              aria-busy={control.isPending}
              onClick={() => control.mutate(c.action)}
            >
              {c.label}
            </Button>
          )}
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
