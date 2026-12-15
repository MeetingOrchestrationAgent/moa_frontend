import type { MeetingDetail } from '@/shared/model';
import { fixtureMeetingDetail } from './data';
import type { FixtureScenario } from './scenario';

/**
 * 가짜 회의 상태. 동의(A05)·수집 제어(A06) 요청이 바꾼 값을 탭이 열려 있는 동안 기억한다.
 * 시나리오를 바꾸면 처음 상태로 돌아간다.
 */
let current: { scenario: FixtureScenario; detail: MeetingDetail } | null = null;

export function readFixtureMeeting(scenario: FixtureScenario): MeetingDetail {
  if (!current || current.scenario !== scenario) {
    current = { scenario, detail: fixtureMeetingDetail(scenario) };
  }
  return current.detail;
}

export function updateFixtureMeeting(
  scenario: FixtureScenario,
  patch: Partial<MeetingDetail>,
): MeetingDetail {
  const next = { ...readFixtureMeeting(scenario), ...patch };
  current = { scenario, detail: next };
  return next;
}
