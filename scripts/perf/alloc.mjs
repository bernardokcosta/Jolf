/**
 * Memória que o jogo aloca enquanto se mira (o coletor de lixo cobra depois).
 * Uso: node scripts/perf/alloc.mjs antes=/pasta/dist depois=packages/web/dist
 */
import path from 'node:path';
import { openChrome, serve, sleep } from './lib.mjs';

const builds = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [name, dir] = a.split(/=(.*)/);
  return [name, path.resolve(dir)];
}));
const site = await serve(builds);
const chrome = await openChrome();
try {
  for (const name of Object.keys(builds)) {
    const page = await chrome.open(`${site.origin}/?build=${name}&graphics=high&hole=1`);
    const frame = await page.frame();
    await sleep(7000);
    await page.evaluate(`perf.stage.push({ currentPlayerId: 'p0' })`);
    await sleep(1200);
    await page.mouse('mousePressed', 780, 400);
    await page.mouse('mouseMoved', 780, 460);
    await sleep(600);
    await page.evaluate(`perf.phase('mirando')`);
    await frame('HeapProfiler.enable');
    await frame('HeapProfiler.startSampling', {
      samplingInterval: 8192,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });
    const end = Date.now() + 5000;
    for (let i = 0; Date.now() < end; i++) {
      const a = i * 0.03;
      await page.mouse('mouseMoved', Math.round(780 + Math.sin(a) * 90), Math.round(460 + Math.cos(a * 1.7) * 50));
      await sleep(4);
    }
    const { profile } = await frame('HeapProfiler.stopSampling');
    await page.evaluate(`perf.phase('between')`);
    const frames = (await page.evaluate('perf.collect()')).mirando.frames?.length ?? null;
    const by = new Map();
    let total = 0;
    const walk = (n) => {
      if (/\/assets\//.test(n.callFrame.url)) {
        const key = `${n.callFrame.functionName || '(anônima)'} ${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber + 1}`;
        by.set(key, (by.get(key) ?? 0) + n.selfSize);
        total += n.selfSize;
      }
      n.children.forEach(walk);
    };
    walk(profile.head);
    console.log(`${name}: ${(total / 5 / 1024).toFixed(0)} KB/s${frames ? `, ${(total / frames / 1024).toFixed(2)} KB por quadro` : ''}`);
    for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${(v / 5 / 1024).toFixed(1).padStart(8)} KB/s  ${k}`);
    await page.close();
  }
} finally {
  await chrome.close();
  site.close();
}
