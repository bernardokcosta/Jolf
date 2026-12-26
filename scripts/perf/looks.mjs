/**
 * Compara a imagem de duas versões no mesmo instante, buraco a buraco:
 *
 *   node scripts/perf/looks.mjs /pasta/dist-antes packages/web/dist --holes=1,8 --out=pasta
 */
import fs from 'node:fs';
import path from 'node:path';
import { openChrome, serve, sleep } from './lib.mjs';

const args = process.argv.slice(2);
const [a, b] = args.filter((x) => !x.startsWith('--')).map((x) => path.resolve(x));
const opt = Object.fromEntries(args.filter((x) => x.startsWith('--')).map((x) => x.slice(2).split('=')));
const holes = (opt.holes ?? '1,3,4,5,8,10,13').split(',').map(Number);
const out = path.resolve(opt.out ?? 'looks');
fs.mkdirSync(out, { recursive: true });

const site = await serve({ a, b });
// Tamanho fixo: a janela pode mudar no meio, e aí nada bate.
const size = { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false };
const chrome = await openChrome({ width: 1300, height: 860 });
try {
  const shots = {};
  for (const build of ['a', 'b']) {
    for (const h of holes) {
      const page = await chrome.open(`${site.origin}/?build=${build}&graphics=${opt.graphics ?? 'high'}&hole=${h}&still`, { mobile: size });
      while (!((await page.evaluate('perf.info()')).drawn > 3)) await sleep(150);
      await sleep(300);
      await page.evaluate(`perf.post({ type: 'perf:freeze', at: 9e5, date: perf.stage.snap.holeStartedAt + 2e4 })`);
      while (!((await page.evaluate('perf.info()')).tick > 420)) await sleep(150);
      const file = path.join(out, `${h}-${build}.png`);
      await page.shot(file);
      shots[`${h}${build}`] = fs.readFileSync(file).toString('base64');
      await page.close();
    }
  }
  const page = await chrome.open(`${site.origin}/?build=a`);
  for (const h of holes) {
    const r = await page.evaluate(`(async () => {
      const load = async (d) => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob());
        const c = new OffscreenCanvas(b.width, b.height); const x = c.getContext('2d'); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height).data; };
      const p = await load('${shots[`${h}a`]}'); const q = await load('${shots[`${h}b`]}');
      const size = await createImageBitmap(await (await fetch('data:image/png;base64,${shots[`${h}a`]}')).blob());
      const c = new OffscreenCanvas(size.width, size.height); const x = c.getContext('2d'); const im = x.createImageData(size.width, size.height);
      let over = 0, max = 0, sum = 0;
      for (let i = 0; i < p.length; i += 4) { const d = Math.max(Math.abs(p[i]-q[i]), Math.abs(p[i+1]-q[i+1]), Math.abs(p[i+2]-q[i+2])); sum += d; im.data[i] = im.data[i+1] = im.data[i+2] = Math.min(255, d * 4); im.data[i+3] = 255; if (d > max) max = d; if (d > 8) over++; }
      x.putImageData(im, 0, 0); const bytes = new Uint8Array(await (await c.convertToBlob()).arrayBuffer()); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
      return { png: btoa(bin), over, pct: over / (p.length / 4) * 100, max, mean: sum / (p.length / 4) }; })()`);
    fs.writeFileSync(path.join(out, `${h}-diferenca.png`), Buffer.from(r.png, 'base64'));
    console.log(`buraco ${h}: pixels diferentes (>8/255) ${r.over} (${r.pct.toFixed(3)}%), maior diferença ${r.max}, média ${r.mean.toFixed(4)}`);
  }
} finally {
  await chrome.close();
  site.close();
}
if (chrome.errors.length) console.log([...new Set(chrome.errors)].join('\n'));
