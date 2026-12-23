import { Link } from 'react-router';
import { paths } from '@/app/paths';
import type { Evidence, Interaction, Participant, TranscriptSegment } from '@/shared/model';
import { cx, Dots, Markdown, MoaMark } from '@/shared/ui';
import { participantName, useInteractionDetail, useTranscripts } from '../live/liveQueries';
import { formatTime } from '../meetingStatus';
import { ANSWER_STATUS_LABEL, EVIDENCE_LABEL, isAnswerInProgress, urlHost } from './chatRules';
import styles from './ChatMessage.module.css';
import { findEvidenceSegment, hasTranscriptEvidence } from './evidenceView';

export interface ChatMessageProps {
  meetingId: string;
  /** 근거 원문 머리 "3차 스프린트 계획 회의 · 14:34" */
  meetingTitle: string;
  interaction: Interaction;
  participants: Map<string, Participant> | undefined;
  myParticipantId: string;
}

/** 문답 한 건: 오른쪽 질문 말풍선 + 왼쪽 MOA 답변 (E-03) */
export function ChatMessage({
  meetingId,
  meetingTitle,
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
      <Answer
        meetingId={meetingId}
        meetingTitle={meetingTitle}
        interaction={i}
        participants={participants}
      />
    </article>
  );
}

interface AnswerProps {
  meetingId: string;
  meetingTitle: string;
  interaction: Interaction;
  participants: Map<string, Participant> | undefined;
}

function Answer({ meetingId, meetingTitle, interaction: i, participants }: AnswerProps) {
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
      {progress && i.answerText && (
        <Markdown className={styles.answerText}>{i.answerText}</Markdown>
      )}
      {i.status === 'COMPLETED' && i.answerText && (
        <>
          <Markdown className={styles.answerText}>{i.answerText}</Markdown>
          <EvidenceList
            meetingId={meetingId}
            meetingTitle={meetingTitle}
            interaction={i}
            participants={participants}
          />
        </>
      )}
      {i.status === 'CANCELED' && (
        <>
          {i.answerText && <Markdown className={styles.answerText}>{i.answerText}</Markdown>}
          <p className={styles.note}>답변을 중단했습니다.</p>
        </>
      )}
      {i.status === 'FAILED' && (
        <p className={cx(styles.note, styles.failed)}>답변하지 못했습니다. 다시 질문해 주세요.</p>
      )}
    </div>
  );
}

/**
 * A15 근거. 같은 회의의 전사 근거는 불러온 전사에서 원문·화자·시각을 찾아 보여 주고 (이슈 #17),
 * 찾지 못하면 명세 Evidence 필드(출처 종류·URL·사용 가능 여부)만 보여 준다.
 */
function EvidenceList({ meetingId, meetingTitle, interaction, participants }: AnswerProps) {
  const detail = useInteractionDetail(meetingId, interaction);
  const evidence = detail.data?.evidence ?? [];
  const transcripts = useTranscripts(meetingId, hasTranscriptEvidence(evidence));
  if (detail.isError) {
    return <p className={styles.note}>근거를 불러오지 못했습니다.</p>;
  }
  if (evidence.length === 0) return null;
  const segments = transcripts.data?.segments;

  return (
    <div className={styles.evidence}>
      <span className={styles.evidenceHead}>근거 {evidence.length}</span>
      <ol className={styles.evidenceList}>
        {evidence.map((e, n) => {
          const segment = findEvidenceSegment(e, segments);
          return (
            <li key={e.evidenceId}>
              {segment ? (
                <Link
                  className={styles.evidenceRow}
                  to={paths.embedded.meetingTranscript(meetingId)}
                >
                  <Num n={n + 1} />
                  <QuoteSource
                    segment={segment}
                    meetingTitle={meetingTitle}
                    participants={participants}
                  />
                </Link>
              ) : (
                <SourceRow evidence={e} n={n + 1} />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Num({ n }: { n: number }) {
  return (
    <span className={styles.num} aria-hidden="true">
      {n}
    </span>
  );
}

/** "3차 스프린트 계획 회의 · 14:34" / 이서연 “발언” (E-05a) */
function QuoteSource({
  segment: s,
  meetingTitle,
  participants,
}: {
  segment: TranscriptSegment;
  meetingTitle: string;
  participants: Map<string, Participant> | undefined;
}) {
  const speaker =
    s.speakerStatus === 'IDENTIFIED' || s.speakerStatus === 'ESTIMATED'
      ? (participantName(participants, s.speakerParticipantId) ?? s.speakerDisplayName ?? '참석자')
      : (s.speakerDisplayName ?? '미확인 화자');
  return (
    <span className={styles.quoteSource}>
      <span className={styles.quoteMeta}>
        {meetingTitle} · {s.startedAt ? formatTime(s.startedAt) : '—'}
      </span>
      <span className={styles.quote}>
        <span className={styles.speaker}>{speaker}{s.speakerStatus === 'ESTIMATED' && ' (추정)'}</span>{' '}
        <q className={styles.quoteText}>{s.text}</q>
      </span>
    </span>
  );
}

/** 원문을 찾지 못한 근거: 출처 종류 · 링크 또는 삭제 안내 */
function SourceRow({ evidence: e, n }: { evidence: Evidence; n: number }) {
  const host = e.sourceUrl ? urlHost(e.sourceUrl) : null;
  const body = (
    <>
      <Num n={n} />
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
  return e.available && e.sourceUrl ? (
    <a className={styles.evidenceRow} href={e.sourceUrl} target="_blank" rel="noreferrer">
      {body}
    </a>
  ) : (
    <span className={styles.evidenceRow}>{body}</span>
  );
}
