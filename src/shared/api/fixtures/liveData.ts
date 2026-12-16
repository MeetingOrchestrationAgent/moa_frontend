import type { Evidence, InteractionDetail, Participant, TranscriptSegment } from '@/shared/model';
import { fixtureMeeting } from './data';
import type { FixtureScenario } from './scenario';

/** 화면 속 사람·발언은 디자인(design/embedded E-03·E-04)의 가짜 예시다. 3001 이 로그인 사용자(김지훈) */
export const fixtureParticipants: Participant[] = [
  {
    participantId: '3001',
    userId: '1001',
    nickname: '김지훈',
    role: 'PARTICIPANT',
    isPresent: true,
  },
  { participantId: '3002', userId: '1002', nickname: '박민준', role: 'HOST', isPresent: true },
  {
    participantId: '3003',
    userId: '1003',
    nickname: '최도윤',
    role: 'PARTICIPANT',
    isPresent: true,
  },
  {
    participantId: '3004',
    userId: '1004',
    nickname: '정하은',
    role: 'PARTICIPANT',
    isPresent: true,
  },
  {
    participantId: '3005',
    userId: '1005',
    nickname: '이서연',
    role: 'PARTICIPANT',
    isPresent: null,
  },
];

const M = fixtureMeeting.meetingId;

type Line = [speaker: string | null, text: string, type?: 'QUESTION'];

/** 처음부터 쌓여 있는 확정 전사 */
const INITIAL_LINES: Line[] = [
  ['3004', 'QA는 승인, 취소 시나리오 테스트 케이스를 다음 주 수요일까지 공유드릴게요.'],
  [null, '혹시 샌드박스 환경 키는 이미 발급받았나요?'],
  ['3003', '네, 어제 발급받아서 개발 환경에 등록해 뒀습니다.'],
  ['3002', '모아, 지난 회의에서 정산 배치 분리 일정 어떻게 정했었지?', 'QUESTION'],
  ['3003', '맞아요. 그 일정은 그대로 가져가겠습니다.'],
  ['3001', '좋습니다. 그럼 결제 완료 페이지는 4차 스프린트로 넘기는 걸로 확정할게요.'],
  ['3005', '웹훅 재시도 정책은 아직 결론이 안 났는데, 내일까지 PG사에 문의해 보겠습니다.'],
  ['3001', '네, 회신 오면 채널에 공유 부탁드려요.'],
];

/** 가짜 이벤트 흐름이 몇 초마다 이어서 말하는 발언 */
export const LIVE_LINES: Line[] = [
  ['3004', '그러면 취소 테스트 범위는 웹훅 정책이 정해진 다음에 다시 잡을게요.'],
  ['3003', '배치 서버 분리 작업은 이번 주 금요일에 중간 점검하겠습니다.'],
  [null, '정산 리포트 화면은 디자인 시안이 언제 나오나요?'],
  ['3002', '시안은 다음 주 화요일까지 공유하기로 했습니다.'],
  ['3005', 'PG사 답변 오면 바로 일정 다시 맞춰 보죠.'],
  ['3001', '좋아요. 오늘 정한 내용은 회의 끝나고 요약으로 공유하겠습니다.'],
];

export function makeSegment(
  seq: number,
  [speaker, text, type]: Line,
  startedAt: number,
  durationMs = 4000,
): TranscriptSegment {
  return {
    segmentId: String(5000 + seq),
    meetingId: M,
    seq,
    speakerParticipantId: speaker,
    speakerStatus: speaker ? 'IDENTIFIED' : 'UNKNOWN',
    transcriptType: type ?? 'SPEECH',
    transcriptStatus: 'FINAL',
    text,
    startedAt: new Date(startedAt).toISOString(),
    endedAt: new Date(startedAt + durationMs).toISOString(),
  };
}

/** 수집이 시작되지 않은 시나리오는 전사·문답이 비어 있다 */
function collected(scenario: FixtureScenario) {
  return ![
    'host',
    'agent-lobby',
    'agent-failed',
    'agent-disconnected',
    'consent-pending',
    'unregistered',
    'no-projects',
  ].includes(scenario);
}

export function initialTranscripts(scenario: FixtureScenario, now: number): TranscriptSegment[] {
  if (!collected(scenario)) return [];
  const start = now - 6 * 60_000;
  const gap: TranscriptSegment = {
    segmentId: '4999',
    meetingId: M,
    seq: 1,
    speakerParticipantId: null,
    speakerStatus: 'NOT_APPLICABLE',
    transcriptType: 'GAP',
    transcriptStatus: 'PAUSED',
    text: null,
    startedAt: new Date(start - 3 * 60_000).toISOString(),
    endedAt: new Date(start - 60_000).toISOString(),
  };
  return [gap, ...INITIAL_LINES.map((l, i) => makeSegment(i + 2, l, start + i * 40_000))];
}

const transcriptEvidence = (id: string, sourceId: string, available = true): Evidence => ({
  evidenceId: id,
  sourceType: 'TRANSCRIPT',
  sourceId,
  sourceUrl: null,
  available,
});

export const CHAT_ANSWER =
  '11월 12일 PG사 연동 방식 검토 회의에서 서버 간 API 직접 연동(B안)으로 결정했습니다. 웹훅 방식은 재시도 정책 확인이 필요해 보류되었고, 이서연 님이 PG사에 문의하기로 했습니다.';
export const CHAT_EVIDENCE: Evidence[] = [
  transcriptEvidence('9101', '4210'),
  {
    evidenceId: '9102',
    sourceType: 'EXTERNAL',
    sourceId: null,
    sourceUrl: 'https://developers.example.com/pg/webhook-retry',
    available: true,
  },
  transcriptEvidence('9103', '4188', false),
];
export const VOICE_QUESTION = '이번 스프린트에서 결제 완료 페이지는 어떻게 하기로 했지?';
export const VOICE_ANSWER =
  '조금 전 김지훈 님이 결제 완료 페이지는 4차 스프린트로 넘기기로 확정했습니다. 이번 스프린트는 정산 배치 분리와 PG사 연동에 집중합니다.';

export function initialInteractions(scenario: FixtureScenario, now: number): InteractionDetail[] {
  if (!collected(scenario)) return [];
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();
  const answering = scenario === 'answering';
  return [
    {
      interactionId: '501',
      meetingId: M,
      askedByParticipantId: '3002',
      channel: 'VOICE',
      invocationType: 'BUTTON',
      questionText: '지난 회의에서 정산 배치 분리 일정 어떻게 정했었지?',
      answerText:
        '11월 5일 정산 배치 분리 설계 회의에서 12월 11일까지 배치 서버 분리를 완료하기로 했습니다. 담당은 최도윤 님이며, 12월 15일 배포 동결 전에 마무리하는 것이 조건이었습니다.',
      status: 'COMPLETED',
      questionStartedAt: at(4 * 60_000),
      questionEndedAt: at(4 * 60_000 - 4000),
      responseStartedAt: at(4 * 60_000 - 6000),
      responseEndedAt: at(4 * 60_000 - 9000),
      failReason: null,
      evidence: [transcriptEvidence('9001', '4120'), transcriptEvidence('9002', '4122')],
    },
    {
      interactionId: '502',
      meetingId: M,
      askedByParticipantId: '3001',
      channel: 'CHAT',
      invocationType: 'CHAT',
      questionText: 'PG사 연동 방식은 어떤 안으로 결정됐었어?',
      answerText: answering ? null : CHAT_ANSWER,
      status: answering ? 'GENERATING' : 'COMPLETED',
      questionStartedAt: at(30_000),
      questionEndedAt: at(30_000),
      responseStartedAt: answering ? null : at(27_000),
      responseEndedAt: answering ? null : at(25_000),
      failReason: null,
      evidence: answering ? [] : CHAT_EVIDENCE,
    },
  ];
}
