import { describe, expect, it } from 'vitest';
import {
  AUTO_ACCEPT_MS,
  cancelMyJoinRequest,
  fixtureNotifications,
  isMemberNow,
  markAllRead,
  pendingProjectJoinRequests,
  readJoinTarget,
  resolveJoinRequest,
  sendJoinRequest,
  unreadCount,
} from './joinStore';
import { projectState } from './projectStore';

describe('가짜 참여 요청 흐름', () => {
  it('forbidden: 요청하면 대기, 시간이 지나면 수락되어 멤버가 된다', () => {
    expect(isMemberNow('forbidden')).toBe(false);
    expect(readJoinTarget('forbidden').myRequest).toBeNull();
    const sent = sendJoinRequest('forbidden');
    expect(sent).toMatchObject({ status: 'PENDING' });
    expect(sendJoinRequest('forbidden')).toBe('exists');
    expect(readJoinTarget('forbidden').myRequest?.status).toBe('PENDING');
    const later = Date.now() + AUTO_ACCEPT_MS + 1;
    expect(readJoinTarget('forbidden', later).myRequest?.status).toBe('ACCEPTED');
    expect(isMemberNow('forbidden')).toBe(true);
    expect(fixtureNotifications('forbidden')[0]?.type).toBe('JOIN_REQUEST_RESOLVED');
  });

  it('join-pending: 취소하면 다시 요청할 수 있다', () => {
    const r = readJoinTarget('join-pending').myRequest!;
    expect(cancelMyJoinRequest('join-pending', r.joinRequestId)).toBe('ok');
    expect(readJoinTarget('join-pending').myRequest?.status).toBe('CANCELED');
    expect(cancelMyJoinRequest('join-pending', r.joinRequestId)).toBe('resolved');
  });

  it('소유자가 수락하면 멤버가 추가되고, 다시 처리하면 이미 처리됨', () => {
    const before = projectState('member').members.get('2001')!.length;
    const pending = fixtureNotifications('member').find(
      (n) => n.joinRequest?.status === 'PENDING',
    )!;
    const id = pending.joinRequest!.joinRequestId;
    expect(resolveJoinRequest('member', id, 'ACCEPTED')).toMatchObject({ status: 'ACCEPTED' });
    expect(projectState('member').members.get('2001')).toHaveLength(before + 1);
    expect(resolveJoinRequest('member', id, 'REJECTED')).toBe('resolved');
  });

  it('멤버(MEMBER)는 참여 요청 알림을 받지 않고, 읽음 처리하면 미확인이 0', () => {
    expect(fixtureNotifications('project-member').every((n) => n.type === 'SUMMARY_READY')).toBe(
      true,
    );
    expect(unreadCount('host')).toBeGreaterThan(0);
    markAllRead('host');
    expect(unreadCount('host')).toBe(0);
  });

  it('프로젝트 대기 요청 목록: 처리하면 빠지고, 알림에도 반영된다 (이슈 #34)', () => {
    const list = pendingProjectJoinRequests('member', '2001');
    expect(Array.isArray(list) && list.map((r) => r.status)).toEqual(['PENDING']);
    const id = (list as { joinRequestId: string }[])[0]!.joinRequestId;
    expect(pendingProjectJoinRequests('member', '2002')).toEqual([]);
    resolveJoinRequest('member', id, 'REJECTED');
    expect(pendingProjectJoinRequests('member', '2001')).toEqual([]);
    const n = fixtureNotifications('member').find((x) => x.joinRequest?.joinRequestId === id);
    expect(n?.joinRequest?.status).toBe('REJECTED');
    expect(pendingProjectJoinRequests('project-member', '2001')).toBe('forbidden');
  });
});
