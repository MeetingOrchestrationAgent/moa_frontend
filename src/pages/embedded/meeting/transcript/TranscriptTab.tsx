import { useDeferredValue, useState } from 'react';
import { isApiError } from '@/shared/api';
import type { Participant, TranscriptSegment } from '@/shared/model';
import { Button, cx, PersonChip, SearchIcon, StateView } from '@/shared/ui';
import type { TranscriptPartialPayload } from '@/shared/ws';
import { participantName, useParticipants, useTranscripts } from '../live/liveQueries';
import { isMeetingLive, useMeetingOutlet } from '../meetingContext';
import { formatClock } from '../meetingStatus';
import { TabPane } from '../TabPane';
import { useStickToBottom } from '../useStickToBottom';
import styles from './TranscriptTab.module.css';
import { gapLabel, searchSegments, splitByQuery } from './transcriptView';

/** E-04 실시간 전사 기록 (B-12). 종료된 회의의 '전체 전사 기록'(B-14)은 확정 전사만 위에서부터 보여 준다 */
export function TranscriptTab() {
  const { meeting } = useMeetingOutlet();
  const transcripts = useTranscripts(meeting.meetingId);
  const participants = useParticipants(meeting.meetingId);
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const searching = deferred.trim() !== '';

  const segments = transcripts.data?.segments ?? [];
  const partials = searching ? [] : (transcripts.data?.partials ?? []);
  const shown = searchSegments(segments, deferred);
  const lastPartial = partials.at(-1);
  const live = isMeetingLive(meeting);
  // 종료된 회의의 전체 전사 기록은 처음부터 위에서 읽는다
  const { ref, atBottom, scrollToBottom } = useStickToBottom<HTMLDivElement>(
    searching ? 'search' : `${segments.length}:${partials.length}:${lastPartial?.text.length ?? 0}`,
    live,
  );

  const searchBox = (
    <div className={styles.search}>
      <label htmlFor={`transcript-search-${meeting.meetingId}`} className={styles.srOnly}>
        전사 내용 검색
      </label>
      <SearchIcon size={14} className={styles.searchIcon} />
      <input
        id={`transcript-search-${meeting.meetingId}`}
        type="search"
        className={styles.searchInput}
        placeholder="전사 내용 검색"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        disabled={!transcripts.isSuccess || segments.length === 0}
      />
      {searching && (
        <span className={styles.count} role="status">
          {shown.length}건
        </span>
      )}
    </div>
  );

  let content;
  if (transcripts.isPending) {
    content = <StateView kind="loading" description="전사 기록을 불러오는 중입니다" />;
  } else if (transcripts.isError) {
    const deleted =
      isApiError(transcripts.error) && transcripts.error.code === 'TRANSCRIPT_DELETED';
    content = deleted ? (
      <StateView
        kind="info"
        title="전사 원문이 삭제되었습니다"
        description="보관 기간이 지나 원문을 볼 수 없습니다."
      />
    ) : (
      <StateView
        kind="error"
        title="전사 기록을 불러오지 못했습니다"
        error={transcripts.error}
        actions={
          <Button variant="secondary" size="md" onClick={() => void transcripts.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (segments.length === 0 && partials.length === 0) {
    content = (
      <StateView
        kind="empty"
        title="아직 전사 기록이 없습니다"
        description={
          !live
            ? '이 회의에서 수집된 발언이 없습니다.'
            : meeting.collectionStatus === 'COLLECTING'
              ? '발언이 시작되면 여기에 표시됩니다.'
              : '음성 수집이 시작되면 발언이 여기에 표시됩니다.'
        }
      />
    );
  } else if (searching && shown.length === 0) {
    content = (
      <StateView
        kind="empty"
        compact
        title="검색 결과가 없습니다"
        description={`“${deferred.trim()}”`}
      />
    );
  } else {
    content = (
      <>
        {shown.map((s) => (
          <SegmentRow
            key={s.seq}
            segment={s}
            participants={participants.data}
            query={searching ? deferred : ''}
          />
        ))}
        {partials.map((p) => (
          <PartialRow key={p.utteranceId} partial={p} participants={participants.data} />
        ))}
      </>
    );
  }

  return (
    <TabPane
      top={searchBox}
      scrollRef={ref}
      label="전사 기록"
      bottomAligned={live && !searching}
      listClassName={styles.list}
      showJump={live && !atBottom && !searching && segments.length > 0}
      onJump={scrollToBottom}
      jumpLabel="최신 발언 보기"
    >
      <div role="log" aria-live={live && !searching ? 'polite' : 'off'} className={styles.log}>
        {content}
      </div>
    </TabPane>
  );
}

function Speaker({
  participantId,
  participants,
  displayName,
}: {
  participantId: string | null | undefined;
  participants: Map<string, Participant> | undefined;
  displayName?: string | null;
}) {
  const name = participantName(participants, participantId) ?? displayName;
  return participantId || name ? <PersonChip name={name ?? '참석자'} /> : <PersonChip kind="unknown" />;
}

function SegmentRow({
  segment: s,
  participants,
  query,
}: {
  segment: TranscriptSegment;
  participants: Map<string, Participant> | undefined;
  query: string;
}) {
  if (s.transcriptType === 'GAP') {
    return (
      <p className={styles.gap}>
        <span>
          {gapLabel(s)} · {formatClock(s.startedAt)} – {formatClock(s.endedAt)}
        </span>
      </p>
    );
  }
  return (
    <div className={styles.row}>
      <span className={styles.head}>
        <Speaker
          participantId={s.speakerParticipantId}
          participants={participants}
          displayName={s.speakerDisplayName}
        />
        {s.speakerStatus === 'ESTIMATED' && <span className={styles.tag}>추정</span>}
        <time className={styles.time} dateTime={s.startedAt ?? undefined}>
          {formatClock(s.startedAt)}
        </time>
        {s.transcriptType === 'QUESTION' && <span className={styles.tag}>AI 호출</span>}
      </span>
      <span className={styles.text}>
        {splitByQuery(s.text ?? '', query).map((part, i) =>
          part.hit ? (
            <mark key={i} className={styles.mark}>
              {part.text}
            </mark>
          ) : (
            part.text
          ),
        )}
      </span>
    </div>
  );
}

/** 아직 확정되지 않은 발언: 회색 글자 + 커서 (E-04 마지막 줄) */
function PartialRow({
  partial: p,
  participants,
}: {
  partial: TranscriptPartialPayload;
  participants: Map<string, Participant> | undefined;
}) {
  return (
    <div className={styles.row} aria-busy="true">
      <span className={styles.head}>
        <Speaker participantId={p.speakerParticipantId} participants={participants} />
        <time className={styles.time} dateTime={p.startedAt}>
          {formatClock(p.startedAt)}
        </time>
      </span>
      <span className={cx(styles.text, styles.partial)}>
        {p.text}
        <span className={styles.caret} aria-hidden="true" />
      </span>
    </div>
  );
}
