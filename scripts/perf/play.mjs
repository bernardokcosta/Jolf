/**
 * Joga uma partida inteira com o mouse ou o dedo de verdade, contra os bots:
 *
 *   node scripts/perf/play.mjs packages/web/dist --bots=2 [--mobile] [--old] [--shots=PASTA]
 *
 * Confere que cada arrasto vira a tacada mirada, que minimizar para o desenho e
 * que a partida chega ao fim. `--old` imita um Veyvox anterior ao 1.18.4.
 */
import path from 'node:path';
import { openChrome, serve, sleep } from './lib.mjs';

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? true];
}));
const dir = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'packages/web/dist');
// Densidade 1: o Chrome não repassa a emulada ao iframe isolado, e o jogo ficaria com 158 px.
const mobile = opt.mobile ? { width: 412, height: 915, deviceScaleFactor: 1 } : null;
const site = await serve({ jogo: dir });
const chrome = await openChrome();
let failed = false;
const check = (ok, text) => {
  if (!ok) failed = true;
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${text}`);
};

try {
  const page = await chrome.open(`${site.origin}/?build=jogo&mode=match&bots=${opt.bots ?? 5}&graphics=${opt.graphics ?? 'high'}${opt.old ? '&old' : ''}`, { mobile });
  while (!(await page.evaluate('!!perf.snapshot()'))) await sleep(100);
  const { w, h } = await page.evaluate('({ w: innerWidth, h: innerHeight })');
  const cx = Math.round(w / 2);
  const cy = Math.round(h * 0.55);
  const dead = mobile ? 12 : 8;
  const pull = Math.max(120, Math.min(200, Math.min(w, h) * 0.27));
  const press = mobile
    ? { down: (x, y) => page.touch('touchStart', [{ x, y }]), move: (x, y) => page.touch('touchMove', [{ x, y }]), up: () => page.touch('touchEnd', []) }
    : { down: (x, y) => page.mouse('mousePressed', x, y), move: (x, y) => page.mouse('mouseMoved', x, y), up: (x, y) => page.mouse('mouseReleased', x, y) };
  const shot = async (name) => typeof opt.shots === 'string' && page.shot(path.join(opt.shots, `${name}.png`), mobile ? 1 : 0.6);

  const frame = await page.frame();
  const hud = async () =>
    (await frame('Runtime.evaluate', { expression: 'document.body.innerText', returnByValue: true })).result.value;

  let hole = 0;
  let mine = 0;
  let good = 0;
  let hidden = false;
  const until = Date.now() + 14 * 60_000;
  for (;;) {
    const s = await page.evaluate(`(() => { const s = perf.snapshot(); const c = s.holeSeed && perf.course();
      return { phase: s.phase, holeIndex: s.holeIndex, turn: s.currentPlayerId, revision: s.revision, yaw: c?.yaw, players: s.players.map((p) => [p.name, p.totalStrokes ?? p.strokes, p.holedHole]) }; })()`);
    if (s.phase === 'finished' || Date.now() > until) {
      check(s.phase === 'finished', `partida até o fim (buraco ${s.holeIndex}); ${JSON.stringify(s.players)}`);
      await sleep(4000);
      await shot('fim');
      break;
    }
    if (s.holeIndex !== hole) {
      hole = s.holeIndex;
      console.log(`      buraco ${hole}`);
      await sleep(3500);
      await shot(`buraco-${hole}`);
    }
    if (s.turn !== 'p0') {
      if (hole === 2 && !hidden && !opt.old) {
        hidden = true;
        await page.evaluate(`perf.post({ type: 'host:visibility_changed', visible: false, reason: 'minimized' })`);
        await sleep(400);
        const a = (await page.evaluate('perf.info()')).drawn;
        await sleep(2000);
        const b = (await page.evaluate('perf.info()')).drawn;
        await page.evaluate(`perf.post({ type: 'host:visibility_changed', visible: true, reason: 'restored' })`);
        await sleep(1000);
        const c = (await page.evaluate('perf.info()')).drawn;
        check(a === b && c > b, `minimizado não desenha (${a} → ${b}), de volta desenha (${c})`);
      }
      await sleep(250);
      continue;
    }
    // Fora da vez o arrasto gira a câmera; a tela só diz "Sua vez!" depois da animação dos outros.
    if (!(await hud()).includes('Sua vez!')) {
      await sleep(100);
      continue;
    }
    await sleep(300);
    const hint = await page.evaluate('perf.hint()');
    const len = dead + hint.power * (pull - dead);
    const [wx, wz] = [Math.cos(hint.angleRad), Math.sin(hint.angleRad)];
    const [c, n] = [Math.cos(s.yaw), Math.sin(s.yaw)];
    const x = cx + (-wx * c + wz * n) * len;
    const y = cy + (-wx * n - wz * c) * len;
    await press.down(cx, cy);
    await press.move((cx + x) / 2, (cy + y) / 2);
    await sleep(120);
    await press.move(x, y);
    await sleep(120);
    if (mine === 0) await shot('mira');
    await press.up(x, y);
    await sleep(500);
    const after = await page.evaluate('(() => { const s = perf.snapshot(); return { revision: s.revision, shot: s.lastShot }; })()');
    if (after.revision === s.revision || after.shot?.userId !== 'p0') continue; // ainda animando; tenta de novo
    mine++;
    const off = Math.abs(Math.atan2(Math.sin(after.shot.angleRad - hint.angleRad), Math.cos(after.shot.angleRad - hint.angleRad)));
    if (off < 0.02 && Math.abs(after.shot.power - hint.power) < 0.03) good++;
    else console.log(`      tacada fora da mira: ângulo ${off.toFixed(3)}, força ${after.shot.power.toFixed(2)} (pedida ${hint.power.toFixed(2)})`);
  }
  check(mine > 0 && good === mine, `${good} de ${mine} tacadas saíram como miradas`);
  const errors = [...new Set(chrome.errors)].filter((e) => !/^THREE\.Material: parameter/.test(e));
  check(errors.length === 0, `erros na página: ${errors.length ? errors.join(' | ').slice(0, 800) : 'nenhum'}`);
} finally {
  await chrome.close();
  site.close();
}
process.exitCode = failed ? 1 : 0;
