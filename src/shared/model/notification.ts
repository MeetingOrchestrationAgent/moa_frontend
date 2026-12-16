import type { Id } from '@/shared/api';
import type { JoinRequest } from './joinRequest';

/*
 * 알림 (B-16, 이슈 #21).
 * TODO(명세): 알림 API 는 명세에 없다. 이슈 #21 에서 제안한 구조이고 명세 추가가 필요하다.
 * 디자인의 "초대를 보냈습니다"는 이메일 초대 API 가 생길 때 종류를 추가한다.
 */

export const NOTIFICATION_TYPES = [
  /** 소유자에게: 누군가 참여를 요청했다 (처리하면 joinRequest.status 가 바뀐다) */
  'JOIN_REQUESTED',
  /** 요청자에게: 내 참여 요청이 수락·거절되었다 */
  'JOIN_REQUEST_RESOLVED',
  /** 회의 참가자에게: 회의 요약이 준비되었다 */
  'SUMMARY_READY',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** 브라우저 전역 Notification 과 이름이 겹치지 않게 AppNotification 으로 둔다 */
export interface AppNotification {
  notificationId: Id;
  type: NotificationType;
  /** UTC ISO 8601 */
  createdAt: string;
  readAt?: string | null;
  project: { projectId: Id; name: string };
  meeting?: { meetingId: Id; title: string } | null;
  /** JOIN_REQUESTED, JOIN_REQUEST_RESOLVED 에만 */
  joinRequest?: JoinRequest | null;
}
