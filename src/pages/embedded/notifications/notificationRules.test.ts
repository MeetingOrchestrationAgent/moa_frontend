import { describe, expect, it } from 'vitest';
import type { AppNotification, JoinRequest } from '@/shared/model';
import {
  canResolveJoinRequests,
  formatNotificationTime,
  notificationLink,
  notificationText,
  pendingJoinCount,
  splitNotifications,
} from './notificationRules';

const project = { projectId: '2001', name: '결제 시스템 리뉴얼' };
const meeting = { meetingId: 'm-1', title: '2차 스프린트 회고' };

const joinRequest = (status: JoinRequest['status']): JoinRequest => ({
  joinRequestId: `jr-${status}`,
  projectId: '2001',
  meetingId: 'm-1',
  requester: { userId: '1006', name: '이도현', email: 'dohyun.lee@company.com' },
  status,
  requestedAt: '2026-12-16T05:41:00Z',
});

const n = (
  type: AppNotification['type'],
  status?: JoinRequest['status'],
  over: Partial<AppNotification> = {},
): AppNotification => ({
  notificationId: `${type}-${status ?? ''}`,
  type,
  createdAt: '2026-12-16T05:41:00Z',
  project,
  meeting,
  joinRequest: status ? joinRequest(status) : null,
  ...over,
});

const plain = (parts: ReturnType<typeof notificationText>) =>
  parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('');

describe('splitNotifications', () => {
  it('대기 중인 참여 요청만 처리 대기로 뺀다', () => {
    const list = [
      n('JOIN_REQUESTED', 'PENDING'),
      n('JOIN_REQUESTED', 'ACCEPTED'),
      n('SUMMARY_READY'),
    ];
    const { pending, past } = splitNotifications(list);
    expect(pending).toHaveLength(1);
    expect(past.map((x) => x.type)).toEqual(['JOIN_REQUESTED', 'SUMMARY_READY']);
    expect(pendingJoinCount(list, '2001')).toBe(1);
    expect(pendingJoinCount(list, '2002')).toBe(0);
  });
});

describe('notificationText', () => {
  it('참여 요청 상태마다 문장이 다르다', () => {
    expect(plain(notificationText(n('JOIN_REQUESTED', 'PENDING')))).toBe(
      '이도현 님이 결제 시스템 리뉴얼 참여를 요청했습니다.',
    );
    expect(plain(notificationText(n('JOIN_REQUESTED', 'ACCEPTED')))).toBe(
      '이도현 님의 참여 요청을 수락했습니다.',
    );
    expect(plain(notificationText(n('JOIN_REQUESTED', 'REJECTED')))).toBe(
      '이도현 님의 참여 요청을 거절했습니다.',
    );
    expect(plain(notificationText(n('JOIN_REQUEST_RESOLVED', 'REJECTED')))).toBe(
      '결제 시스템 리뉴얼 참여 요청이 거절되었습니다.',
    );
    expect(plain(notificationText(n('SUMMARY_READY')))).toBe(
      '2차 스프린트 회고 요약이 준비되었습니다.',
    );
  });

  it('요약은 요약 화면, 수락된 요청은 회의로 링크한다', () => {
    expect(notificationLink(n('SUMMARY_READY'))).toEqual({
      to: '/embedded/webex/meetings/m-1/summary',
      label: '요약 보기',
    });
    expect(notificationLink(n('JOIN_REQUEST_RESOLVED', 'ACCEPTED'))?.label).toBe('회의로 가기');
    expect(notificationLink(n('JOIN_REQUEST_RESOLVED', 'REJECTED'))).toBeNull();
  });
});

describe('formatNotificationTime', () => {
  it('오늘이면 시각만, 아니면 날짜와 시각', () => {
    const now = new Date(2026, 11, 16, 15, 0);
    expect(formatNotificationTime(new Date(2026, 11, 16, 14, 41).toISOString(), now)).toBe('14:41');
    expect(formatNotificationTime(new Date(2026, 10, 19, 16, 12).toISOString(), now)).toBe(
      '11월 19일 16:12',
    );
  });
});

describe('canResolveJoinRequests', () => {
  it('소유자와 관리자만 (멤버 추가 P07 과 같은 권한)', () => {
    expect(canResolveJoinRequests('OWNER')).toBe(true);
    expect(canResolveJoinRequests('ADMIN')).toBe(true);
    expect(canResolveJoinRequests('MEMBER')).toBe(false);
  });
});
