import type { AgreementsRequest } from '@/shared/api/endpoints';

export type TermKey = keyof AgreementsRequest;

export interface Term {
  key: TermKey;
  required: boolean;
  title: string;
  description?: string;
}

/**
 * E-01a 약관 항목. 문구는 디자인을 따른다.
 * TODO(A-12): 약관 원문과 문구는 웹 회원가입(A-12, 고지윤)과 함께 정한다.
 */
export const TERMS: readonly Term[] = [
  { key: 'serviceTerms', required: true, title: '서비스 이용약관 동의' },
  {
    key: 'privacy',
    required: true,
    title: '개인정보 수집 · 이용 동의',
    description: 'Webex 계정의 이름, 이메일을 회원 식별에 사용합니다.',
  },
  {
    key: 'voiceCollection',
    required: true,
    title: '회의 음성 수집 및 전사 동의',
    description: '연결된 회의의 음성을 텍스트로 변환해 프로젝트에 저장합니다.',
  },
  { key: 'marketing', required: false, title: '서비스 소식 수신 동의' },
];

export type Agreements = Record<TermKey, boolean>;

export const noneAgreed: Agreements = {
  serviceTerms: false,
  privacy: false,
  voiceCollection: false,
  marketing: false,
};

export function allAgreed(a: Agreements, terms: readonly Term[] = TERMS) {
  return terms.every((t) => a[t.key]);
}

export function requiredAgreed(a: Agreements, terms: readonly Term[] = TERMS) {
  return terms.every((t) => !t.required || a[t.key]);
}

/** 전체 동의: 하나라도 빠졌으면 모두 켜고, 모두 켜져 있으면 모두 끈다 */
export function toggleAll(a: Agreements, terms: readonly Term[] = TERMS): Agreements {
  const next = !allAgreed(a, terms);
  return Object.fromEntries(terms.map((t) => [t.key, next])) as Agreements;
}
