/**
 * 가짜 데이터 모드에서도 실제 백엔드로 보낼 경로 (dev 전용 VITE_API_LIVE_PATHS).
 * 쉼표로 나눈 경로 패턴이고 * 는 '/' 를 뺀 아무 글자, 끝의 ** 는 그 아래 전부다.
 * 예시는 .env.example 의 VITE_API_LIVE_PATHS 를 본다.
 */
export function compileLivePaths(spec: string | undefined): RegExp[] {
  return (spec ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((glob) => {
      const deep = glob.endsWith('/**');
      const base = deep ? glob.slice(0, -3) : glob;
      const body = base
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]*');
      return new RegExp(`^${body}${deep ? '(?:/.*)?' : ''}$`);
    });
}

export function isLivePath(path: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((re) => re.test(path));
}
