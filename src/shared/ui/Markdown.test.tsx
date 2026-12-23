import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from './Markdown';

const html = (md: string) => renderToStaticMarkup(<Markdown>{md}</Markdown>);

describe('Markdown', () => {
  it('제목·굵게·목록·코드를 태그로 바꾸고 기호는 보이지 않는다', () => {
    const out = html(
      '### 실행 방법\n\n**Gradle** 로 실행합니다.\n\n- 하나\n- 둘\n\n```powershell\n.\\\\gradlew.bat bootRun\n```',
    );
    expect(out).toContain('<h3>실행 방법</h3>');
    expect(out).toContain('<strong>Gradle</strong>');
    expect(out).toContain('<li>하나</li>');
    expect(out).toContain('<pre><code class="language-powershell">');
    expect(out).not.toContain('###');
    expect(out).not.toContain('**');
  });

  it('표(GFM)는 가로 스크롤 상자 안에 넣는다', () => {
    const out = html('| 이름 | 값 |\n|---|---|\n| a | 1 |');
    expect(out).toMatch(/<div class="[^"]*tableWrap[^"]*"><table>/);
    expect(out).toContain('<td>a</td>');
  });

  it('링크는 새 창으로 연다', () => {
    expect(html('[spring.io](https://spring.io/quickstart)')).toContain(
      '<a href="https://spring.io/quickstart" target="_blank" rel="noopener noreferrer">spring.io</a>',
    );
  });

  it('HTML 은 실행하지 않고 위험한 주소는 지운다', () => {
    const out = html(
      '<script>alert(1)</script><img src=x onerror="alert(1)">\n\n[눌러](javascript:alert(1))',
    );
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('javascript:');
  });
});
