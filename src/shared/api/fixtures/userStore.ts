import { needsSignup, type User } from '@/shared/model';
import { FIXTURE_LOGIN_TICKET, fixtureUser } from './data';
import { getFixtureScenario, type FixtureScenario } from './scenario';

/**
 * 가짜 로그인 사용자. new-user 시나리오는 약관 동의 전으로 시작한다.
 * 동의한 시각은 탭이 열려 있는 동안 기억한다 (새로 고침해도 서버처럼 남는다). 시나리오를 바꾸면 지운다.
 */
const KEY = 'moa.fixture.termsAgreedAt';

function read(scenario: FixtureScenario): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { scenario: string; at: string }) : null;
    return saved?.scenario === scenario ? saved.at : null;
  } catch {
    return null;
  }
}

export function readFixtureUser(scenario: FixtureScenario): User {
  if (scenario !== 'new-user') {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* 무시 */
    }
    return fixtureUser;
  }
  return { ...fixtureUser, termsAgreedAt: read(scenario) };
}

export function agreeFixtureTerms(scenario: FixtureScenario): User {
  const at = new Date().toISOString();
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ scenario, at }));
  } catch {
    /* 저장하지 못하면 새로 고침 뒤 다시 동의 화면이 나온다 */
  }
  return { ...readFixtureUser(scenario), termsAgreedAt: at };
}

/** dev 가짜 로그인 콜백. 약관 동의 전 사용자면 SIGNUP, 아니면 LOGIN 으로 돌아온다 */
export function fixtureCallbackHash(): string {
  const status = needsSignup(readFixtureUser(getFixtureScenario())) ? 'SIGNUP' : 'LOGIN';
  return `#status=${status}&ticket=${FIXTURE_LOGIN_TICKET}`;
}
