import { describe, expect, it } from 'vitest';
import type { JoinRequest, JoinTarget } from '@/shared/model';
import { joinStep, meetingPathAfterJoin } from './joinRules';

const request = (status: JoinRequest['status']): JoinRequest => ({
  joinRequestId: 'jr-1',
  projectId: '2001',
  meetingId: 'm-1',
  requester: { userId: '1001', name: '김지훈' },
  status,
  requestedAt: '2026-12-16T05:41:00Z',
});

const target = (myRequest: JoinRequest | null, meetingStatus = 'IN_PROGRESS' as const): JoinTarget => ({
  project: { projectId: '2001', name: '결제 시스템 리뉴얼' },
  owner: { userId: '1002', nickname: '박민준' },
  meeting: { meetingId: 'm-1', title: '3차 스프린트 계획 회의', meetingStatus },
  myRequest,
});

describe('joinStep', () => {
  it('요청 전이나 취소한 뒤에는 요청 화면', () => {
    expect(joinStep(target(null))).toEqual({ kind: 'form', rejected: false });
    expect(joinStep(target(request('CANCELED')))).toEqual({ kind: 'form', rejected: false });
  });

  it('거절됐으면 요청 화면에 거절 안내', () => {
    expect(joinStep(target(request('REJECTED')))).toEqual({ kind: 'form', rejected: true });
  });

  it('대기 중이면 요청 완료 화면', () => {
    expect(joinStep(target(request('PENDING')))).toMatchObject({ kind: 'pending' });
  });

  it('수락되면 회의로 간다', () => {
    expect(joinStep(target(request('ACCEPTED')))).toEqual({
      kind: 'accepted',
      to: '/embedded/webex/meetings/m-1/chat',
    });
  });
});

describe('meetingPathAfterJoin', () => {
  it('종료된 회의는 요약으로', () => {
    expect(meetingPathAfterJoin({ meetingId: 'm-1', title: 't', meetingStatus: 'COMPLETED' })).toBe(
      '/embedded/webex/meetings/m-1/summary',
    );
  });
});
