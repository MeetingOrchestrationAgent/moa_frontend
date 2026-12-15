import { paths } from '@/app/paths';
import type { MeetingDetail, Participant, Summary } from '@/shared/model';
import { Button, PersonChip, StateView } from '@/shared/ui';
import { useParticipants } from '../live/liveQueries';
import { isMeetingLive, useMeetingOutlet } from '../meetingContext';
import { TabPane } from '../TabPane';
import styles from './SummaryTab.module.css';
import { formatDue, parseSummary, type SummarySection } from './summaryFormat';
import { useSummary } from './summaryQueries';

/** E-05 회의 요약 (B-14). 참가자 + A17 요약 */
export function SummaryTab() {
  const { meeting } = useMeetingOutlet();
  const live = isMeetingLive(meeting);
  return (
    <TabPane label="회의 요약" listClassName={styles.body}>
      <Participants meetingId={meeting.meetingId} />
      {live ? (
        <StateView
          kind="info"
          compact
          title="회의가 끝나면 요약을 볼 수 있습니다"
          description="회의 중에는 AI 채팅과 전사 기록을 확인하세요."
          actions={
            <Button
              variant="secondary"
              size="md"
              to={paths.embedded.meetingChat(meeting.meetingId)}
            >
              AI 채팅으로
            </Button>
          }
        />
      ) : (
        <SummaryContent meeting={meeting} />
      )}
    </TabPane>
  );
}

/** 회의 관리자를 앞에 둔다. MOA 는 마지막 */
function sortParticipants(list: Iterable<Participant>) {
  return [...list].sort((a, b) => Number(b.role === 'HOST') - Number(a.role === 'HOST'));
}

function Participants({ meetingId }: { meetingId: string }) {
  const participants = useParticipants(meetingId);
  if (participants.isPending || participants.isError) return null;
  const list = sortParticipants(participants.data.values());
  return (
    <dl className={styles.people}>
      <dt>참가자</dt>
      <dd>
        <ul className={styles.chips}>
          {list.map((p) => (
            <li key={p.participantId}>
              <PersonChip
                name={p.nickname ?? '참석자'}
                note={p.role === 'HOST' ? '호스트' : undefined}
              />
            </li>
          ))}
          <li>
            <PersonChip kind="moa" />
          </li>
        </ul>
      </dd>
    </dl>
  );
}

function SummaryContent({ meeting }: { meeting: MeetingDetail }) {
  const summary = useSummary(meeting.meetingId);

  if (summary.isPending) {
    return <StateView kind="loading" compact description="요약을 불러오는 중입니다" />;
  }
  if (summary.isError) {
    return (
      <StateView
        kind="error"
        compact
        title="요약을 불러오지 못했습니다"
        error={summary.error}
        actions={
          <Button variant="secondary" size="md" onClick={() => void summary.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  }

  const { status, summary: data, errorCode } = summary.data;
  if (status === 'READY' && data) return <SummaryBody summary={data} />;
  if (status === 'PENDING') {
    return (
      <StateView
        kind="loading"
        compact
        title="요약을 만드는 중입니다"
        description="회의 길이에 따라 몇 분 걸릴 수 있습니다. 완료되면 바로 표시됩니다."
      />
    );
  }
  if (status === 'FAILED') {
    return (
      <StateView
        kind="error"
        compact
        title="요약을 만들지 못했습니다"
        description={
          <>
            전사 기록과 AI 채팅은 그대로 볼 수 있습니다.
            {errorCode && <span className={styles.code}>오류 코드 {errorCode}</span>}
          </>
        }
        actions={
          <Button variant="secondary" size="md" onClick={() => void summary.refetch()}>
            다시 확인
          </Button>
        }
      />
    );
  }
  return (
    <StateView
      kind="empty"
      compact
      title="아직 요약이 없습니다"
      description={
        meeting.meetingStatus === 'ENDING'
          ? '회의 종료를 처리하고 있습니다. 끝나면 요약을 만듭니다.'
          : '이 회의는 요약을 만들지 않았습니다. 전사 기록과 AI 채팅은 볼 수 있습니다.'
      }
    />
  );
}

function SummaryBody({ summary }: { summary: Summary }) {
  const sections = parseSummary(summary.summary);
  if (!sections) {
    // 양식을 지키지 않은 요약은 글 전체를 그대로 보여 준다
    return (
      <section className={styles.section} aria-label="요약">
        <h2 className={styles.heading}>요약</h2>
        {summary.summary
          .split(/\n\s*\n/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <p key={i} className={styles.paragraph}>
              {p.trim()}
            </p>
          ))}
      </section>
    );
  }
  return (
    <>
      {sections.map((s, i) => (
        <SectionView key={i} section={s} />
      ))}
    </>
  );
}

function SectionView({ section: s }: { section: SummarySection }) {
  const empty = s.paragraphs.length === 0 && s.items.length === 0 && s.actionItems.length === 0;
  const List = s.kind === 'decisions' ? 'ol' : 'ul';
  return (
    <section className={styles.section} aria-label={s.title || '요약'}>
      {s.title && <h2 className={styles.heading}>{s.title}</h2>}
      {s.paragraphs.map((p, i) => (
        <p key={i} className={styles.paragraph}>
          {p}
        </p>
      ))}
      {s.items.length > 0 && (
        <List className={styles.list}>
          {s.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </List>
      )}
      {s.actionItems.length > 0 && (
        <ul className={styles.actions}>
          {s.actionItems.map((a, i) => (
            <li key={i} className={styles.action}>
              <span>{a.content}</span>
              <span className={styles.actionMeta}>
                {a.assignee ?? <span className={styles.undecided}>담당자 미정</span>}
                {' · '}
                {a.due ? formatDue(a.due) : <span className={styles.undecided}>마감일 미정</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {empty && <p className={styles.none}>없음</p>}
    </section>
  );
}
