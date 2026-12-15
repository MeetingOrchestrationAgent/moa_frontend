/**
 * 종료된 회의 가짜 데이터 (B-14). 발언·문답·요약은 디자인(design/embedded E-05·E-05a)의 가짜 예시다.
 * 회의는 2026-11-26 14:00–15:10 (KST) 이고, 문답은 회의가 끝난 뒤 김지훈(3001)이 채팅으로 물었다.
 */
import type { InteractionDetail, SummaryResponse, TranscriptSegment } from '@/shared/model';
import { fixtureMeeting } from './data';
import { isEndedScenario, type FixtureScenario } from './scenario';

const M = fixtureMeeting.meetingId;

/** [화자, 발언, 시작 시각(UTC)] */
const ENDED_LINES: [string | null, string, string][] = [
  [
    '3002',
    '오늘은 3차 스프린트 범위부터 정하겠습니다. 기간은 12월 10일까지로 잡을게요.',
    '05:30:05',
  ],
  ['3003', '정산 배치 서버 분리는 12월 11일 일정 그대로 가져가겠습니다.', '05:30:48'],
  ['3004', 'QA는 승인, 취소 시나리오 테스트 케이스를 다음 주 수요일까지 공유드릴게요.', '05:31:30'],
  [null, '혹시 샌드박스 환경 키는 이미 발급받았나요?', '05:32:10'],
  ['3003', '네, 어제 발급받아서 개발 환경에 등록해 뒀습니다.', '05:32:31'],
  ['3001', '좋습니다. 그럼 결제 완료 페이지는 4차 스프린트로 넘기는 걸로 확정할게요.', '05:33:12'],
  [
    '3005',
    '웹훅 재시도 정책은 아직 결론이 안 났는데, 내일까지 PG사에 문의해 보겠습니다.',
    '05:34:05',
  ],
  ['3004', '그러면 취소 테스트 범위는 웹훅 정책이 정해진 다음에 정하죠.', '05:35:20'],
  ['3002', '결제 수단 선택 화면은 제가 맡겠습니다. 마감일은 다음 회의에서 정하죠.', '05:36:02'],
  ['3001', '네, 회신 오면 채널에 공유 부탁드려요.', '05:36:40'],
];

export function endedTranscripts(): TranscriptSegment[] {
  return ENDED_LINES.map(([speaker, text, at], i) => {
    const start = Date.parse(`2026-11-26T${at}Z`);
    return {
      segmentId: String(5001 + i),
      meetingId: M,
      seq: i + 1,
      speakerParticipantId: speaker,
      speakerStatus: speaker ? 'IDENTIFIED' : 'UNKNOWN',
      transcriptType: 'SPEECH',
      transcriptStatus: 'FINAL',
      text,
      startedAt: new Date(start).toISOString(),
      endedAt: new Date(start + 4000).toISOString(),
    };
  });
}

export function endedInteractions(scenario: FixtureScenario): InteractionDetail[] {
  // 보관 기간이 지나 원문이 지워지면 근거는 available=false 로 남는다 (명세 A18–A19 비고)
  const available = scenario !== 'transcript-deleted';
  const transcript = (evidenceId: string, sourceId: string) => ({
    evidenceId,
    sourceType: 'TRANSCRIPT' as const,
    sourceId,
    sourceUrl: null,
    available,
  });
  const base = {
    meetingId: M,
    askedByParticipantId: '3001',
    channel: 'CHAT' as const,
    invocationType: 'CHAT' as const,
    status: 'COMPLETED' as const,
    failReason: null,
  };
  return [
    {
      ...base,
      interactionId: '701',
      questionText: '오늘 회의에서 결론 안 난 것만 정리해줘',
      answerText:
        '두 가지가 미해결로 남았습니다. 웹훅 재시도 정책은 PG사 회신을 받은 뒤 정하기로 했고, 이서연 님이 내일까지 문의합니다. 취소 테스트 범위는 웹훅 정책이 정해진 다음에 결정합니다.',
      questionStartedAt: '2026-11-26T06:24:10Z',
      questionEndedAt: '2026-11-26T06:24:10Z',
      responseStartedAt: '2026-11-26T06:24:14Z',
      responseEndedAt: '2026-11-26T06:24:16Z',
      evidence: [transcript('9201', '5007'), transcript('9202', '5008')],
    },
    {
      ...base,
      interactionId: '702',
      questionText: '결제 완료 페이지는 언제 하기로 했지?',
      answerText: '4차 스프린트로 넘기기로 확정했습니다.',
      questionStartedAt: '2026-11-26T06:26:02Z',
      questionEndedAt: '2026-11-26T06:26:02Z',
      responseStartedAt: '2026-11-26T06:26:05Z',
      responseEndedAt: '2026-11-26T06:26:06Z',
      evidence: [transcript('9203', '5006')],
    },
  ];
}

/** 이슈 #17 에서 정한 요약 글 양식. 요약 프롬프트(J05)가 이 양식을 지키도록 백엔드에 요청한다 */
export const SUMMARY_TEXT = `## 핵심 요약
3차 스프린트를 12월 10일까지로 정하고 결제 승인·취소 API와 결제 수단 선택 화면을 우선 구현합니다. 결제 완료 페이지는 4차로 넘겼고, 정산 배치 분리 일정은 유지합니다.

## 결정사항
- 3차 스프린트 기간은 12월 10일까지
- 결제 승인·취소 API를 이번 스프린트에 완료
- 결제 완료 페이지는 4차 스프린트로 이관
- 정산 배치 서버 분리 일정(12월 11일) 유지

## 미해결 사항
- 웹훅 재시도 정책 — PG사 회신 후 결정
- 취소 테스트 범위 — 웹훅 정책 확정 후 결정

## 후속 작업
- PG사에 웹훅 재시도 정책 문의 후 회신 공유 | 이서연 | 2026-11-27
- 승인·취소 시나리오 테스트 케이스 공유 | 정하은 | 2026-12-02
- 정산 배치 서버 분리 | 최도윤 | 2026-12-11
- 결제 수단 선택 화면 구현 | 박민준 | 미정
`;

/** 양식을 지키지 않은 요약 글. 화면은 글 전체를 그대로 보여 준다 */
export const UNFORMATTED_SUMMARY_TEXT =
  '3차 스프린트 기간을 12월 10일까지로 정했습니다. 결제 승인·취소 API와 결제 수단 선택 화면을 우선 구현하고, 결제 완료 페이지는 4차 스프린트로 넘기기로 했습니다.\n\n웹훅 재시도 정책은 PG사 회신을 받은 뒤 결정합니다. 이서연 님이 내일까지 문의하고, 정하은 님은 다음 주 수요일까지 승인·취소 테스트 케이스를 공유합니다.';

export function readySummary(text: string): SummaryResponse {
  return {
    status: 'READY',
    summary: { summaryId: '7001', meetingId: M, summary: text, createdAt: '2026-11-26T06:12:30Z' },
    errorCode: null,
  };
}

/** 시나리오별 A17 첫 상태 */
export function initialSummary(scenario: FixtureScenario): SummaryResponse {
  if (!isEndedScenario(scenario))
    return { status: 'NOT_REQUESTED', summary: null, errorCode: null };
  switch (scenario) {
    case 'summary-pending':
      return { status: 'PENDING', summary: null, errorCode: null };
    case 'summary-failed':
      return { status: 'FAILED', summary: null, errorCode: 'SUMMARY_GENERATION_FAILED' };
    case 'summary-not-requested':
      return { status: 'NOT_REQUESTED', summary: null, errorCode: null };
    case 'summary-unformatted':
      return readySummary(UNFORMATTED_SUMMARY_TEXT);
    default:
      return readySummary(SUMMARY_TEXT);
  }
}
