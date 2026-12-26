/**
 * Mede o jogo dentro de um Veyvox de mentira e compara versões intercaladas:
 *
 *   node scripts/perf/run.mjs antes=/pasta/dist depois=packages/web/dist --rounds=3
 *
 * Opções: --rounds, --graphics=high|medium|low|auto, --only=wait,aim,roll,swap,leak,
 * --mobile, --cpu=4 (deixa o processador mais lento), --out=arquivo.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { machineBusyMs, openChrome, serve, sleep, waitQuiet, watchGpu } from './lib.mjs';

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? true];
}));
const builds = Object.fromEntries(args.filter((a) => !a.startsWith('--')).map((a) => {
  const [name, dir] = a.split(/=(.*)/);
  return [name, path.resolve(dir)];
}));
if (!Object.keys(builds).length) builds.atual = path.resolve('packages/web/dist');
const rounds = Number(opt.rounds ?? 3);
const only = typeof opt.only === 'string' ? opt.only.split(',') : ['wait', 'aim', 'roll', 'swap', 'leak'];
// Densidade 1: o Chrome não repassa a emulada ao iframe isolado, e o jogo ficaria com 158 px.
const mobile = opt.mobile ? { width: 412, height: 915, deviceScaleFactor: 1 } : null;

// Tamanho fixo: a janela pode mudar no meio, e o custo da placa muda junto.
const desktop = { width: 1584, height: 805, deviceScaleFactor: 1, mobile: false };

const quantile = (list, q) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

const site = await serve(builds);
const chrome = await openChrome();
const gpu = watchGpu((await chrome.cpu()).gpuPid);
const raw = [];

async function measure(page, name, work) {
  await page.evaluate(`perf.phase('${name}')`);
  const at = Date.now();
  const busy = machineBusyMs();
  const before = await chrome.cpu();
  await work();
  const after = await chrome.cpu();
  const sec = (Date.now() - at) / 1000;
  const others = (machineBusyMs() - busy) / 1000 / sec - (after.renderer - before.renderer + after.gpu - before.gpu) / sec;
  await page.evaluate(`perf.phase('between')`);
  return {
    /** Núcleos ocupados por outros programas durante a medida. */
    others,
    gpuBusy: gpu.since(at),
    rendererCpu: ((after.renderer - before.renderer) / sec) * 100,
    gpuCpu: ((after.gpu - before.gpu) / sec) * 100,
  };
}

async function runOnce(build, round) {
  const query = (extra) => `${site.origin}/?build=${build}&graphics=${opt.graphics ?? 'high'}${extra}`;
  const system = {};
  const info = {};
  await waitQuiet();
  const page = await chrome.open(query('&hole=1'), { mobile: mobile ?? desktop, cpuRate: Number(opt.cpu ?? 1) });
  const cx = mobile ? 206 : 780;
  const cy = mobile ? 430 : 400;
  // Nos primeiros segundos as texturas ainda são geradas; isso conta à parte, como abertura.
  await sleep(8500);
  info.aberto = (await page.evaluate('perf.info()')).firstCourseMs;

  if (only.includes('wait')) {
    system['parado, com obstáculos'] = await measure(page, 'parado, com obstáculos', () => sleep(4000));
    await page.evaluate(`(perf.stage.setHole(8), perf.stage.spread(), perf.stage.push())`);
    await sleep(2500);
    system['parado, só enfeite'] = await measure(page, 'parado, só enfeite', () => sleep(4000));
    await page.evaluate(`(perf.stage.setHole(1), perf.stage.spread(), perf.stage.push())`);
    await sleep(2500);
  }

  if (only.includes('aim')) {
    await page.evaluate(`perf.stage.push({ currentPlayerId: 'p0' })`);
    await sleep(1500);
    await page.mouse('mousePressed', cx, cy);
    await page.mouse('mouseMoved', cx, cy + 60);
    await sleep(700);
    system.mirando = await measure(page, 'mirando', async () => {
      const end = Date.now() + 4000;
      for (let i = 0; Date.now() < end; i++) {
        const a = i * 0.03;
        await page.mouse('mouseMoved', Math.round(cx + Math.sin(a) * 90), Math.round(cy + 60 + Math.cos(a * 1.7) * 50));
        await sleep(4);
      }
    });
    // Voltar ao ponto inicial solta sem bater.
    await page.mouse('mouseMoved', cx, cy);
    await page.mouse('mouseReleased', cx, cy);
    await page.evaluate(`perf.stage.push({ currentPlayerId: 'p1' })`);
    await sleep(1500);
  }

  if (only.includes('roll')) {
    system['bola rolando'] = await measure(page, 'bola rolando', async () => {
      for (let n = 0; n < 4; n++) {
        const ms = await page.evaluate(`perf.stage.shoot(${(n % 5) + 1}, ${n})`);
        await sleep(ms + 60);
      }
    });
    await sleep(1500);
  }

  const phases = await page.evaluate('perf.collect()');

  if (only.includes('swap')) {
    // Cada troca: última tacada do buraco e o próximo já no mesmo estado, como no servidor.
    system['troca de buraco'] = await measure(page, 'troca de buraco', async () => {
      for (let h = 2; h <= 6; h++) {
        const ms = await page.evaluate(`(() => {
          const s = perf.stage; const last = s.snap.holeIndex; const p = s.snap.players[1];
          const from = { ...p.ball }; s.shotId++;
          const lastShot = { id: s.shotId, userId: 'p1', holeIndex: last, angleRad: 0.4, power: 0.35, from, sweeperTime0: 2, otherBalls: [], outcome: 'rest', penaltyStrokes: 0 };
          s.setHole(${h}); s.push({ lastShot }); return 1; })()`);
        await sleep(2600 + ms);
      }
    });
    const p = await page.evaluate('perf.collect()');
    phases['troca de buraco'] = p['troca de buraco'];
  }

  if (only.includes('leak')) {
    info.antes = await page.evaluate('perf.info()');
    for (let h = 8; h <= 24; h++) {
      await page.evaluate(`(perf.stage.setHole(${h}), perf.stage.push())`);
      await sleep(900);
      if (h === 8) info.um = await page.evaluate('perf.info()');
    }
    // Mesmo buraco do começo, para comparar igual com igual.
    await page.evaluate(`(perf.stage.setHole(8), perf.stage.push())`);
    await sleep(1500);
    info.dezoito = await page.evaluate('perf.info()');
  }
  await page.close();
  raw.push({ build, round, phases, system, info });
}

try {
  for (let r = 0; r < rounds; r++) {
    // Inverte a ordem a cada volta: aquecimento da máquina não favorece ninguém.
    const names = Object.keys(builds);
    for (const b of r % 2 ? names.reverse() : names) {
      await runOnce(b, r);
      process.stderr.write(`volta ${r + 1}/${rounds} ${b}\n`);
    }
  }
} finally {
  gpu.stop();
  await chrome.close();
  site.close();
}

const f = (v, d = 1) => (v === null || v === undefined ? '–' : v.toFixed(d));
const PHASES = ['load', 'parado, com obstáculos', 'parado, só enfeite', 'mirando', 'bola rolando', 'troca de buraco'];
console.log('| cena | versão | quadros/s | intervalo med/p95/p99 (ms) | maior | CPU/quadro med/p95 (ms) | CPU JS ms/s | GPU/quadro (ms) | GPU ms/s | GPU % | CPU página/placa (%) | desenhos | triângulos | tarefas >50 ms (soma) | voltas |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const phase of PHASES) {
  for (const b of Object.keys(builds)) {
    const every = raw.filter((r) => r.build === b && r.phases[phase]);
    if (!every.length) continue;
    // Volta disputada com outro programa não entra, a não ser que todas sejam assim.
    const calm = every.filter((r) => (r.system[phase]?.others ?? 0) < 2);
    const runs = calm.length ? calm : every;
    // Mediana das voltas: uma volta ruim não contamina o resultado.
    const mid = (fn) => quantile(runs.map(fn).filter((v) => v !== null && v !== undefined), 0.5);
    const sec = (r) => (r.phases[phase].endedAt - r.phases[phase].startedAt) / 1000;
    const q = (k, at) => mid((r) => quantile(r.phases[phase][k], at));
    const sys = (k) => mid((r) => r.system[phase]?.[k]);
    const sum = (l) => l.reduce((a, c) => a + c, 0);
    const gpuMs = (r) => mean(r.phases[phase].gpu);
    console.log(`| ${phase} | ${b} | ${f(mid((r) => r.phases[phase].cpu.length / sec(r)), 0)} | ${f(q('interval', 0.5))} / ${f(q('interval', 0.95))} / ${f(q('interval', 0.99))} | ${f(q('interval', 1), 0)} | ${f(q('cpu', 0.5), 2)} / ${f(q('cpu', 0.95), 2)} | ${f(mid((r) => r.phases[phase].cpuAll / sec(r)), 0)} | ${f(mid(gpuMs), 2)} | ${f(mid((r) => gpuMs(r) && (gpuMs(r) * r.phases[phase].cpu.length) / sec(r)), 0)} | ${f(sys('gpuBusy'), 0)} | ${f(sys('rendererCpu'), 0)} / ${f(sys('gpuCpu'), 0)} | ${f(q('draws', 0.5), 0)} | ${f(q('tris', 0.5), 0)} | ${f(mid((r) => r.phases[phase].long.length), 0)} (${f(mid((r) => sum(r.phases[phase].long)), 0)}) | ${runs.length}/${every.length} |`);
  }
}
for (const b of Object.keys(builds)) {
  const ms = raw.filter((r) => r.build === b).map((r) => r.info.aberto);
  console.log(`primeiro campo na tela, ${b}: ${quantile(ms, 0.5)} ms (${ms.join(', ')})`);
}
for (const r of raw) if (r.info.um) console.log(`${r.build} volta ${r.round + 1}: 1 buraco ${JSON.stringify(r.info.um)}\n  18 buracos ${JSON.stringify(r.info.dezoito)}`);
for (const r of raw) {
  const s = Object.entries(r.system).map(([k, v]) => `${k}: página ${f(v.rendererCpu, 0)}% placa(proc.) ${f(v.gpuCpu, 0)}%, outros programas ${f(v.others)} núcleos`).join('; ');
  if (s) console.log(`CPU ${r.build} volta ${r.round + 1}: ${s}`);
}
if (chrome.errors.length) console.log('ERROS NA PÁGINA:\n' + [...new Set(chrome.errors)].join('\n'));
if (typeof opt.out === 'string') fs.writeFileSync(opt.out, JSON.stringify(raw));
