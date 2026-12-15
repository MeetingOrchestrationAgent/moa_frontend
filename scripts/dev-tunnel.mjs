// Vite dev 서버 + cloudflared 임시 HTTPS 터널을 함께 띄운다.
// Webex Embedded App 의 Start page URL 은 공개 HTTPS 여야 해서 필요하다.
//
// 사용: npm run dev:tunnel
// 준비: cloudflared 설치 (Windows: winget install Cloudflare.cloudflared)
//       PATH 에 없으면 CLOUDFLARED_BIN 환경변수로 실행 파일 경로를 준다.
// 주의: 터널이 켜져 있는 동안 dev 서버가 인터넷에 공개된다. 쓸 때만 켠다.
//       임시 터널 주소는 실행할 때마다 바뀐다 → 포털의 Start page URL 도 다시 바꿔야 한다.
import { spawn, spawnSync } from 'node:child_process';

const PORT = 5173;
const HOST = '127.0.0.1'; // localhost 가 IPv6 로 풀려 터널이 502 를 내는 것을 막는다
const BIN = process.env.CLOUDFLARED_BIN || 'cloudflared';

if (spawnSync(BIN, ['--version'], { stdio: 'ignore', shell: false }).error) {
  console.error(
    `[dev:tunnel] cloudflared 를 찾을 수 없습니다 (${BIN}).\n` +
      '  설치: winget install Cloudflare.cloudflared  (설치 후 터미널을 새로 여세요)\n' +
      '  또는 CLOUDFLARED_BIN 에 실행 파일 경로를 지정하세요.',
  );
  process.exit(1);
}

const children = [];
const stopAll = (code = 0) => {
  for (const c of children) if (!c.killed) c.kill();
  process.exit(code);
};
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

const vite = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', HOST, '--port', String(PORT), '--strictPort'],
  { stdio: 'inherit', env: { ...process.env, DEV_TUNNEL: '1' } },
);
children.push(vite);
vite.on('exit', (code) => stopAll(code ?? 0));

const tunnel = spawn(BIN, ['tunnel', '--no-autoupdate', '--url', `http://${HOST}:${PORT}`], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
children.push(tunnel);
const recent = []; // 비정상 종료 시 원인을 보여 주려고 최근 로그를 남겨 둔다
tunnel.on('exit', (code) => {
  console.error(`[dev:tunnel] cloudflared 가 종료되었습니다 (code ${code}).`);
  if (!process.env.TUNNEL_VERBOSE && recent.length) {
    console.error('[dev:tunnel] cloudflared 마지막 로그:\n' + recent.join('\n'));
  }
  stopAll(code ?? 1);
});

let announced = false;
const onLog = (buf) => {
  const text = buf.toString();
  for (const line of text.split(/\r?\n/)) if (line.trim()) recent.push(line);
  if (recent.length > 20) recent.splice(0, recent.length - 20);
  if (process.env.TUNNEL_VERBOSE) process.stderr.write(text);
  const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if (m && !announced) {
    announced = true;
    const base = m[0];
    console.log(
      [
        '',
        '================ Webex 개발 터널 ================',
        ` 터널 주소      : ${base}`,
        ` 진단 화면      : ${base}/embedded/webex/debug   ← PoC(X-01, X-02) 동안 Start page URL`,
        ` 임베디드 진입점: ${base}/embedded/webex`,
        ' developer.webex.com → My Apps → Embedded App → Start page URL 에 위 주소를 넣고 저장하세요.',
        ' 주소는 실행할 때마다 바뀝니다. 종료: Ctrl+C',
        '=================================================',
        '',
      ].join('\n'),
    );
  }
};
tunnel.stdout.on('data', onLog);
tunnel.stderr.on('data', onLog);
