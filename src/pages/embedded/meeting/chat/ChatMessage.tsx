import type { Interaction, Participant } from '@/shared/model';
import { cx, Dots, MoaMark } from '@/shared/ui';
import { participantName, useInteractionDetail } from '../live/liveQueries';
import { formatTime } from '../meetingStatus';
import { ANSWER_STATUS_LABEL, EVIDENCE_LABEL, isAnswerInProgress, urlHost } from './chatRules';
import styles from './ChatMessage.module.css';

export interface ChatMessageProps {
  meetingId: string;
  interaction: Interaction;
  participants: Map<string, Participant> | undefined;
  myParticipantId: string;
}

/** 문답 한 건: 오른쪽 질문 말풍선 + 왼쪽 MOA 답변 (E-03) */
export function ChatMessage({
  meetingId,
  interaction: i,
  participants,
  myParticipantId,
}: ChatMessageProps) {
  const asker =
    i.askedByParticipantId == null
      ? '미확인 화자'
      : (participantName(participants, i.askedByParticipantId) ??
        (i.askedByParticipantId === myParticipantId ? '나' : '참석자'));
  const questionMeta = [
    asker,
    i.channel === 'VOICE' ? (i.invocationType === 'WAKEWORD' ? '호출어' : '음성 호출') : null,
    i.questionStartedAt ? formatTime(i.questionStartedAt) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article className={styles.item} aria-label={`${asker}의 질문`}>
      <div className={styles.question}>
        <span className={styles.meta}>{questionMeta}</span>
        {i.questionText ? (
          <p className={styles.bubble}>{i.questionText}</p>
        ) : (
          <p className={cx(styles.bubble, styles.pendingBubble)}>
            {isAnswerInProgress(i.status)
              ? '말씀하시는 질문을 듣고 있습니다'
              : i.status === 'CANCELED'
                ? '질문을 받기 전에 중단했습니다'
                : '질문을 알아듣지 못했습니다'}
          </p>
        )}
      </div>
      <Answer meetingId={meetingId} interaction={i} />
    </article>
  );
}

function Answer({ meetingId, interaction: i }: { meetingId: string; interaction: Interaction }) {
  const progress = ANSWER_STATUS_LABEL[i.status];
  const when = i.responseEndedAt ?? i.responseStartedAt;
  const meta = progress ?? (when ? formatTime(when) : null);

  return (
    <div className={styles.answer} aria-live={progress ? 'polite' : undefined}>
      <span className={styles.answerMeta}>
        <MoaMark variant="sm" />
        MOA{meta && ` · ${meta}`}
        {progress && <Dots />}
      </span>
      {i.status === 'COMPLETED' && i.answerText && (
        <>
          <p className={styles.answerText}>{i.answerText}</p>
          <EvidenceList meetingId={meetingId} interaction={i} />
        </>
      )}
      {i.status === 'CANCELED' && (
        <>
          {i.answerText && <p className={styles.answerText}>{i.answerText}</p>}
          <p className={styles.note}>답변을 중단했습니다.</p>
        </>
      )}
      {i.status === 'FAILED' && (
        <p className={cx(styles.note, styles.failed)}>답변하지 못했습니다. 다시 질문해 주세요.</p>
      )}
    </div>
  );
}

/** A15 근거. 명세 Evidence 필드(출처 종류·URL·사용 가능 여부)만 보여 준다 */
function EvidenceList({ meetingId, interaction }: { meetingId: string; interaction: Interaction }) {
  const detail = useInteractionDetail(meetingId, interaction);
  if (detail.isError) {
    return <p className={styles.note}>근거를 불러오지 못했습니다.</p>;
  }
  const evidence = detail.data?.evidence ?? [];
  if (evidence.length === 0) return null;

  return (
    <div className={styles.evidence}>
      <span className={styles.evidenceHead}>근거 {evidence.length}</span>
      <ol className={styles.evidenceList}>
        {evidence.map((e, n) => {
          const host = e.sourceUrl ? urlHost(e.sourceUrl) : null;
          const body = (
            <>
              <span className={styles.num} aria-hidden="true">
                {n + 1}
              </span>
              <span className={styles.source}>
                <span className={styles.sourceType}>{EVIDENCE_LABEL[e.sourceType]}</span>
                {!e.available ? (
                  <span className={styles.unavailable}>원문이 삭제되었습니다</span>
                ) : (
                  host && <span className={styles.sourceUrl}>{host}</span>
                )}
              </span>
            </>
          );
          return (
            <li key={e.evidenceId}>
              {e.available && e.sourceUrl ? (
                <a
                  className={styles.evidenceRow}
                  href={e.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {body}
                </a>
              ) : (
                <span className={styles.evidenceRow}>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
