import { describe, expect, it } from 'vitest';
import {
  canDeleteProject,
  canRemoveMembers,
  canRename,
  meetingTarget,
  memberSummary,
  projectNameError,
  removeBlockReason,
  sortMeetings,
  sortMembers,
  defaultMeetingTitle,
  MEETING_TITLE_MAX,
  meetingTitleError,
  webexMeetingIds,
} from './projectRules';

describe('권한 (명세)', () => {
  it('이름 변경은 소유자·관리자, 삭제와 멤버 삭제는 소유자만', () => {
    expect([canRename('OWNER'), canRename('ADMIN'), canRename('MEMBER')]).toEqual([
      true,
      true,
      false,
    ]);
    expect([canDeleteProject('OWNER'), canDeleteProject('ADMIN')]).toEqual([true, false]);
    expect([canRemoveMembers('OWNER'), canRemoveMembers('ADMIN')]).toEqual([true, false]);
  });

  it('소유자는 삭제할 수 없다', () => {
    expect(removeBlockReason({ role: 'OWNER' })).toBe('소유자는 삭제할 수 없습니다');
    expect(removeBlockReason({ role: 'ADMIN' })).toBeNull();
  });
});

describe('멤버 표시', () => {
  it('소유자 → 관리자 → 멤버, 같은 역할은 순서를 지킨다', () => {
    const list = sortMembers([
      { id: 'a', role: 'MEMBER' as const },
      { id: 'b', role: 'OWNER' as const },
      { id: 'c', role: 'MEMBER' as const },
      { id: 'd', role: 'ADMIN' as const },
    ]);
    expect(list.map((m) => m.id)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('세 명까지 이름, 그 뒤는 외 N명', () => {
    expect(memberSummary(['김지훈', '이서연'])).toBe('김지훈, 이서연');
    expect(memberSummary(['김지훈', '이서연', '박민준', '정하은', '최도윤'])).toBe(
      '김지훈, 이서연, 박민준 외 2명',
    );
  });
});

describe('회의 목록', () => {
  it('시작 전 회의가 먼저, 그 뒤는 최근 순', () => {
    const list = sortMeetings([
      { meetingId: 'old', startedAt: '2026-10-29T05:00:00Z' },
      { meetingId: 'next', startedAt: null },
      { meetingId: 'now', startedAt: '2026-11-26T05:00:00Z' },
    ]);
    expect(list.map((m) => m.meetingId)).toEqual(['next', 'now', 'old']);
  });

  it('끝난 회의는 요약, 그 밖에는 AI 채팅으로 간다', () => {
    expect(meetingTarget({ meetingId: 'm1', meetingStatus: 'COMPLETED' })).toMatch(/m1\/summary$/);
    expect(meetingTarget({ meetingId: 'm1', meetingStatus: 'IN_PROGRESS' })).toMatch(/m1\/chat$/);
    expect(meetingTarget({ meetingId: 'm1', meetingStatus: 'REGISTERED' })).toMatch(/m1\/chat$/);
  });
});

describe('프로젝트 이름', () => {
  it('비었거나 40자를 넘으면 안 된다 (앞뒤 공백 제외)', () => {
    expect(projectNameError('  ')).toBe('프로젝트 이름을 입력해 주세요.');
    expect(projectNameError('가'.repeat(41))).toMatch(/40자/);
    expect(projectNameError(` ${'가'.repeat(40)} `)).toBeNull();
  });
});

describe('회의 이름', () => {
  it('기본 이름은 "{프로젝트 이름}의 {n}번째 회의"', () => {
    expect(defaultMeetingTitle('결제 시스템 리뉴얼', 0)).toBe('결제 시스템 리뉴얼의 1번째 회의');
    expect(defaultMeetingTitle('  결제  ', 4)).toBe('결제의 5번째 회의');
  });

  it('기본 이름이 길면 최대 길이로 자른다', () => {
    expect(defaultMeetingTitle('가'.repeat(120), 0)).toHaveLength(MEETING_TITLE_MAX);
  });

  it('빈 이름과 100자 초과를 막는다', () => {
    expect(meetingTitleError('   ')).toBe('회의 이름을 입력해 주세요.');
    expect(meetingTitleError('가'.repeat(MEETING_TITLE_MAX))).toBeNull();
    expect(meetingTitleError('가'.repeat(MEETING_TITLE_MAX + 1))).toContain('100자');
  });
});

describe('회의 등록 Webex ID (이슈 #48)', () => {
  it('회의 구분은 instanceId, Webex 조회용으로 예약 회의 ID 를 함께 보낸다', () => {
    expect(
      webexMeetingIds({
        id: '4fed49727bd946e18d3d3a991cf3cf6b',
        instanceId: '6a13a5b2-d596-5524-b535-e2cd053485d1',
      }),
    ).toEqual({
      webexMeetingId: '6a13a5b2-d596-5524-b535-e2cd053485d1',
      webexScheduledMeetingId: '4fed49727bd946e18d3d3a991cf3cf6b',
    });
  });

  it('instanceId 가 없으면 예약 회의 ID 로 구분한다', () => {
    expect(webexMeetingIds({ id: '4fed49727bd946e18d3d3a991cf3cf6b', instanceId: null })).toEqual({
      webexMeetingId: '4fed49727bd946e18d3d3a991cf3cf6b',
      webexScheduledMeetingId: '4fed49727bd946e18d3d3a991cf3cf6b',
    });
  });
});
