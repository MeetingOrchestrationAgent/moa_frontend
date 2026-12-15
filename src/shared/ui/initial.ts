/** 이름 첫 글자. 디자인은 성(첫 글자) 하나만 보여 준다. */
export function initialOf(name: string | null | undefined): string {
  const s = name?.trim();
  return s ? Array.from(s)[0]!.toUpperCase() : '?';
}
