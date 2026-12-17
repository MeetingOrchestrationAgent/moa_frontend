import { isApiError } from '@/shared/api';
import { displayName, type JoinRequest } from '@/shared/model';
import { Avatar, Button, StateView } from '@/shared/ui';
import { type JoinDecision, useResolveJoinRequest } from '../notifications/notificationQueries';
import { formatNotificationTime } from '../notifications/notificationRules';
import styles from './Project.module.css';
import { useProjectJoinRequests } from './projectQueries';
import { errorText } from './projectRules';

/**
 * 멤버 화면의 처리 대기 참여 요청 (이슈 #34). 소유자·관리자만 보인다.
 * 알림 화면과 같은 수락·거절 요청을 쓰고, 처리하면 두 화면이 함께 다시 조회한다.
 * 불러오는 중이거나 대기 요청이 없으면 영역을 숨긴다.
 */
export function JoinRequestsSection({ projectId }: { projectId: string }) {
  const list = useProjectJoinRequests(projectId, true);
  const resolve = useResolveJoinRequest();

  // 권한이 바뀌어 403 이면 영역을 숨긴다
  if (list.isError && isApiError(list.error) && list.error.status === 403) return null;
  const requests = list.data ?? [];
  const busyId = resolve.isPending ? resolve.variables.request.joinRequestId : null;
  const result = resolveMessage(resolve);
  if (list.isPending || (list.isSuccess && requests.length === 0 && !result)) return null;

  const decide = (request: JoinRequest, decision: JoinDecision) =>
    resolve.mutate({ request, decision });

  return (
    <section className={styles.block} aria-labelledby="join-requests-title">
      <div className={styles.sectionTitle}>
        <h2 id="join-requests-title" className={styles.h2}>
          참여 요청
        </h2>
        {requests.length > 0 && <span className={styles.count}>{requests.length}</span>}
      </div>
      {result && (
        <p
          className={result.error ? styles.joinError : styles.joinDone}
          role={result.error ? 'alert' : 'status'}
        >
          {result.text}
        </p>
      )}
      {list.isError ? (
        <StateView
          kind="error"
          compact
          title="참여 요청을 불러오지 못했습니다"
          error={list.error}
          actions={
            <Button variant="secondary" size="md" onClick={() => void list.refetch()}>
              다시 시도
            </Button>
          }
        />
      ) : (
        <ul className={styles.rows}>
          {requests.map((r) => {
            const name = displayName(r.requester);
            const busy = busyId === r.joinRequestId;
            const meta = [r.requester.email, formatNotificationTime(r.requestedAt)].filter(Boolean);
            return (
              <li key={r.joinRequestId} className={styles.joinRow}>
                <Avatar name={name} size={32} decorative />
                <span className={styles.joinText}>
                  <span className={styles.memberName}>{name}</span>
                  <span className={styles.rowMeta}>{meta.join(' · ')}</span>
                </span>
                <span className={styles.joinActions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!!busyId}
                    aria-label={`${name} 님 요청 거절`}
                    onClick={() => decide(r, 'REJECTED')}
                  >
                    거절
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!!busyId}
                    aria-busy={busy}
                    aria-label={`${name} 님 요청 수락`}
                    onClick={() => decide(r, 'ACCEPTED')}
                  >
                    수락
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** 마지막 수락·거절 결과 문장 */
function resolveMessage(
  resolve: ReturnType<typeof useResolveJoinRequest>,
): { text: string; error: boolean } | null {
  if (resolve.isError) return { text: errorText(resolve.error), error: true };
  if (resolve.isSuccess) {
    const name = displayName(resolve.data.requester);
    return resolve.data.status === 'ACCEPTED'
      ? { text: `${name} 님을 멤버로 추가했습니다.`, error: false }
      : { text: `${name} 님의 참여 요청을 거절했습니다.`, error: false };
  }
  return null;
}
