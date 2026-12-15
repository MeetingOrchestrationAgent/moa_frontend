import type { Id } from '@/shared/api';
import type { SummaryStatus } from './status';

/**
 * [API 명세서] v1 「4. AI 질의응답 · 전사 · 요약」
 * Summary = summaryId, meetingId, summary, createdAt
 * summary 는 글 한 덩어리다. 화면은 이슈 #17 에서 정한 양식(## 제목, - 항목)으로 나눠 보여 준다.
 */
export interface Summary {
  summaryId: Id;
  meetingId: string;
  summary: string;
  createdAt: string;
}

/** A17. 완료(READY)면 summary, 실패(FAILED)면 errorCode */
export interface SummaryResponse {
  status: SummaryStatus;
  summary?: Summary | null;
  errorCode?: string | null;
}
