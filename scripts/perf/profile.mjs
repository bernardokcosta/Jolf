/** Perfil de CPU de algumas trocas de buraco: mostra onde o tempo é gasto. Uso: node scripts/perf/profile.mjs dist [--first] */
import path from 'node:path';
import { openChrome, serve, sleep } from './lib.mjs';

const dir = path.resolve(process.argv[2] ?? 'packages/web/dist');
const first = process.argv.includes('--first');
const site = await serve({ a: dir });
const chrome = await openChrome();
try {
  const url = `${site.origin}/?build=a&hole=1`;
  const page = await chrome.open(url);
  const frame = await page.frame();
  if (!first) await sleep(9000);
  await frame('Profiler.enable');
  await frame('Profiler.setSamplingInterval', { interval: 200 });
  await frame('Profiler.start');
  if (first) await sleep(9000);
  else {
    for (let h = 2; h <= 6; h++) {
      await page.evaluate(`(perf.stage.setHole(${h}), perf.stage.push())`);
      await sleep(1500);
    }
  }
  const { profile } = await frame('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, { ...n, self: 0, total: 0 }]));
  profile.samples.forEach((id, i) => (byId.get(id).self += (profile.timeDeltas[i] ?? 0) / 1000));
  const sum = (n) => (n.total = n.self + (n.children ?? []).reduce((t, c) => t + sum(byId.get(c)), 0));
  sum(byId.get(profile.nodes[0].id));
  const table = (key) => {
    const m = new Map();
    const walk = (n, seen) => {
      const { functionName, lineNumber, columnNumber } = n.callFrame;
      const name = `${functionName || '(anônima)'} ${lineNumber + 1}:${columnNumber + 1}`;
      if (key === 'self') m.set(name, (m.get(name) ?? 0) + n.self);
      else if (!seen.has(name)) m.set(name, (m.get(name) ?? 0) + n.total);
      const next = new Set(seen).add(name);
      for (const c of n.children ?? []) walk(byId.get(c), next);
    };
    walk(byId.get(profile.nodes[0].id), new Set());
    return [...m].sort((x, y) => y[1] - x[1]).slice(0, 32).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
  };
  console.log(`PRÓPRIO\n${table('self')}\n\nTOTAL\n${table('total')}`);
} finally {
  await chrome.close();
  site.close();
}
