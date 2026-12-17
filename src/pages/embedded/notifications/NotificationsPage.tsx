import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { paths } from '@/app/paths';
import type { AppNotification } from '@/shared/model';
import { Avatar, Button, PageHeader, Screen, StateView } from '@/shared/ui';
import { errorText } from '../project/projectRules';
import {
  useMarkAllRead,
  useNotifications,
  useResolveJoinRequest,
  type JoinDecision,
} from './notificationQueries';
import {
  avatarName,
  formatNotificationTime,
  notificationLink,
  notificationText,
  requesterName,
  splitNotifications,
  type TextPart,
} from './notificationRules';
import styles from './NotificationsPage.module.css';
import { HeaderUserSlot } from '../HeaderUserSlot';

/**
 * E-07 알림 (B-16). 처리 대기(참여 요청 수락·거절)와 이전 알림.
 * 실시간 이벤트가 없어 화면이 열려 있는 동안 주기적으로 다시 조회한다. 화면을 열면 모두 읽음으로 한다.
 */
export function NotificationsPage() {
  const list = useNotifications({ poll: true });
  const { mutate: markAllRead } = useMarkAllRead();
  const resolve = useResolveJoinRequest();
  // 이 화면을 연 뒤에 읽음 처리된 알림도 이번 방문 동안은 새 알림으로 표시한다
  const [openedAt] = useState(() => Date.now());

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  useEffect(() => {
    if (list.isSuccess) markAllRead();
  }, [list.isSuccess, markAllRead]);

  const header = (
    <PageHeader
      end={<HeaderUserSlot />}
      back={{ to: paths.embedded.projects, label: '프로젝트' }}
    />
  );

  if (list.isPending) {
    return (
      <Screen header={header}>
        <StateView kind="loading" description="알림을 불러오는 중입니다" />
      </Screen>
    );
  }
  if (list.isError) {
    return (
      <Screen header={header}>
        <StateView
          kind="error"
          title="알림을 불러오지 못했습니다"
          error={list.error}
          actions={
            <Button variant="secondary" onClick={() => void list.refetch()}>
              다시 시도
            </Button>
          }
        />
      </Screen>
    );
  }

  const { pending, past } = splitNotifications(items);
  const decide = (n: AppNotification, decision: JoinDecision) =>
    n.joinRequest && resolve.mutate({ request: n.joinRequest, decision });
  const busyId = resolve.isPending ? resolve.variables.request.joinRequestId : null;
  const failedId = resolve.isError ? resolve.variables.request.joinRequestId : null;

  return (
    <Screen header={header} bodyClassName={styles.body}>
      <h1 className={styles.h1}>알림</h1>
      {items.length === 0 ? (
        <StateView
          kind="empty"
          title="알림이 없습니다"
          description="참여 요청과 회의 요약 소식이 여기에 표시됩니다."
        />
      ) : (
        <>
          {pending.length > 0 && (
            <section className={styles.section} aria-labelledby="pending-title">
              <h2 id="pending-title" className={styles.h2}>
                처리 대기 {pending.length}
              </h2>
              {pending.map((n) => (
                <PendingCard
                  key={n.notificationId}
                  n={n}
                  busy={busyId === n.joinRequest?.joinRequestId}
                  error={
                    failedId === n.joinRequest?.joinRequestId ? errorText(resolve.error) : null
                  }
                  onDecide={(d) => decide(n, d)}
                />
              ))}
            </section>
          )}
          {past.length > 0 && (
            <section className={styles.section} aria-labelledby="past-title">
              <h2 id="past-title" className={styles.h2}>
                이전 알림
              </h2>
              <ul className={styles.past}>
                {past.map((n) => (
                  <PastRow key={n.notificationId} n={n} unread={isNew(n, openedAt)} />
                ))}
              </ul>
            </section>
          )}
          {list.hasNextPage && (
            <Button
              variant="secondary"
              size="md"
              className={styles.more}
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              더 보기
            </Button>
          )}
        </>
      )}
    </Screen>
  );
}

const isNew = (n: AppNotification, openedAt: number) =>
  !n.readAt || Date.parse(n.readAt) >= openedAt;

function Text({ parts }: { parts: TextPart[] }) {
  return (
    <span>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <span key={i} className={styles.strong}>
            {p.strong}
          </span>
        ),
      )}
    </span>
  );
}

function PendingCard({
  n,
  busy,
  error,
  onDecide,
}: {
  n: AppNotification;
  busy: boolean;
  error: string | null;
  onDecide: (d: JoinDecision) => void;
}) {
  const who = requesterName(n);
  const meta = [
    n.joinRequest?.requester.email,
    n.meeting && `${n.meeting.title} 중`,
    formatNotificationTime(n.createdAt),
  ].filter(Boolean);
  return (
    <article className={styles.pendingCard} aria-label={`${who} 님의 참여 요청`}>
      <div className={styles.who}>
        <Avatar name={who} size={32} decorative />
        <span className={styles.text}>
          <Text parts={notificationText(n)} />
          <span className={styles.meta}>{meta.join(' · ')}</span>
        </span>
      </div>
      <div className={styles.decide}>
        <Button variant="secondary" disabled={busy} onClick={() => onDecide('REJECTED')}>
          거절
        </Button>
        <Button
          variant="primary"
          disabled={busy}
          aria-busy={busy}
          onClick={() => onDecide('ACCEPTED')}
        >
          수락
        </Button>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : (
        <span className={styles.hint}>
          수락하면 {who} 님이 멤버로 추가되고 요청한 회의로 바로 이동합니다.
        </span>
      )}
    </article>
  );
}

function PastRow({ n, unread }: { n: AppNotification; unread: boolean }) {
  const link = notificationLink(n);
  return (
    <li className={styles.row}>
      <Avatar name={avatarName(n)} size={28} decorative />
      <span className={styles.text}>
        <span className={unread ? `${styles.rowText} ${styles.unread}` : styles.rowText}>
          <Text parts={notificationText(n)} />
          {unread && <span className={styles.srOnly}> (새 알림)</span>}
        </span>
        <span className={styles.meta}>
          {n.project.name} · {formatNotificationTime(n.createdAt)}
        </span>
        {link && (
          <Link to={link.to} className={styles.link}>
            {link.label}
          </Link>
        )}
      </span>
    </li>
  );
}
