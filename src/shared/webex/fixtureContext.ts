import { getFixtureScenario } from '@/shared/api/fixtures/scenario';
import type { WebexContext } from './context';
import { WebexContextError } from './WebexContextError';

/** dev 가짜 응답 모드에서 SDK 대신 쓰는 값. 화면 속 이름은 디자인의 가짜 예시를 따른다. */
export async function fixtureWebexContext(): Promise<WebexContext> {
  await new Promise((r) => setTimeout(r, 300));
  if (getFixtureScenario() === 'outside') {
    throw new WebexContextError('Webex 회의 안에서 열어 주세요.');
  }
  return {
    meeting: {
      id: '0f3c1d2e4b5a69788796a5b4c3d2e1f0',
      instanceId: 'fixture-instance-1',
      title: '3차 스프린트 계획 회의',
    },
    user: { id: 'fixture-webex-user', displayName: '김지훈', email: 'jihoon.kim@company.com' },
  };
}
