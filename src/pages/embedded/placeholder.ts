/** 아직 구현하지 않은 임베디드 화면의 라우트 handle */
export interface PlaceholderHandle {
  /** 디자인 화면 코드 (E-xx) */
  code: string;
  title: string;
  /** 구현할 WBS 작업 */
  task: string;
  /** app: 로고 헤더, back: 뒤로가기 헤더 */
  header: 'app' | 'back';
}

export function isPlaceholderHandle(v: unknown): v is PlaceholderHandle {
  return typeof v === 'object' && v !== null && 'code' in v && 'task' in v;
}
