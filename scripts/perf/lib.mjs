/** Servidor local + Chrome pelo protocolo de depuração, só com o que o Node já traz. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.resolve(here, '../..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.png': 'image/png', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
};

/** `builds`: nome -> pasta de um `packages/web/dist`. */
export async function serve(builds) {
  const roots = { engine: path.join(repo, 'packages/engine/dist'), ...builds };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const [, first, ...rest] = url.split('/');
    const root = roots[first] ?? here;
    const file = path.join(root, roots[first] ? rest.join('/') : url === '/' ? 'host.html' : url);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    let body = fs.readFileSync(file);
    if (builds[first] && file.endsWith('index.html')) {
      body = body.toString().replace('<head>', '<head><script src="/probe.js"></script>');
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

function findChrome() {
  const found = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((p) => p && fs.existsSync(p));
  if (!found) throw new Error('Chrome não encontrado; aponte a variável CHROME.');
  return found;
}

/** Tempo ocupado somado de todos os núcleos, em ms. */
export const machineBusyMs = () =>
  os.cpus().reduce((n, { times }) => n + times.user + times.sys + times.irq, 0);

/** Espera outros programas soltarem o processador: medir disputando núcleo não vale nada. */
export async function waitQuiet(maxCores = 1.5, limitMs = 60_000) {
  const until = Date.now() + limitMs;
  for (let calm = 0; calm < 2 && Date.now() < until; ) {
    const at = Date.now();
    const busy = machineBusyMs();
    await sleep(1000);
    calm = (machineBusyMs() - busy) / (Date.now() - at) < maxCores ? calm + 1 : 0;
  }
}

export async function openChrome({ width = 1600, height = 900 } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jolf-perf-'));
  const child = spawn(findChrome(), [
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`, '--window-position=40,40',
    '--no-first-run', '--no-default-browser-check', '--force-device-scale-factor=1', '--mute-audio',
    '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding', '--enable-precise-memory-info', '--disable-extensions', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; !fs.existsSync(portFile); i++) {
    if (i > 100) throw new Error('O Chrome não abriu.');
    await sleep(100);
  }
  await sleep(200);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('Sem conexão com o Chrome.'));
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`));
      else p.resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
      errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (m.method === 'Target.attachedToTarget' && m.params.sessionId) {
      // O iframe isolado é um alvo à parte; sem isto os erros dele somem.
      const { sessionId } = m.params;
      send('Runtime.enable', {}, sessionId).catch(() => {});
      send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId).catch(() => {});
      if (m.params.targetInfo.type === 'iframe') {
        frames.push({ sessionId });
        // Freia antes da primeira linha do jogo, senão a abertura sai na velocidade normal.
        if (throttle > 1) send('Emulation.setCPUThrottlingRate', { rate: throttle }, sessionId).catch(() => {});
      }
      send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => {});
    }
  };
  const frames = [];
  let throttle = 1;
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const own = ++id;
      const timer = setTimeout(() => {
        pending.delete(own);
        reject(new Error(`${method}: o Chrome não respondeu`));
      }, 20_000);
      const settle = (fn) => (value) => (clearTimeout(timer), fn(value));
      pending.set(own, { resolve: settle(resolve), reject: settle(reject), method });
      ws.send(JSON.stringify({ id: own, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  async function open(url, { mobile = null, cpuRate = 1 } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    await send('Target.activateTarget', { targetId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    await call('Runtime.enable');
    await call('Page.enable');
    throttle = cpuRate;
    await call('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: cpuRate > 1, flatten: true });
    if (mobile) {
      await call('Emulation.setDeviceMetricsOverride', { mobile: true, ...mobile });
      if (mobile.mobile !== false) await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    await call('Page.navigate', { url });
    const evaluate = async (expression) => {
      const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    for (let i = 0; !(await evaluate('!!window.perf').catch(() => false)); i++) {
      if (i > 100) throw new Error('A página de medição não abriu.');
      await sleep(100);
    }
    return {
      call,
      /** Comandos direto no iframe do jogo, que roda num processo só dele. */
      frame: async () => {
        for (let i = 0; !frames.length && i < 50; i++) await sleep(100);
        const target = frames.at(-1)?.sessionId ?? sessionId;
        return (method, params) => send(method, params, target);
      },
      evaluate,
      mouse: (type, x, y, extra = {}) =>
        call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra }),
      touch: (type, points) => call('Input.dispatchTouchEvent', { type, touchPoints: points }),
      shot: async (file, scale = 1) => {
        const { data } = await call('Page.captureScreenshot', { format: 'png', ...(scale === 1 ? {} : { clip: { x: 0, y: 0, width, height, scale } }) });
        fs.writeFileSync(file, Buffer.from(data, 'base64'));
      },
      close: async () => {
        await send('Target.closeTarget', { targetId });
        frames.length = 0;
      },
    };
  }

  return {
    open,
    errors,
    /** Segundos de CPU já gastos por tipo de processo. */
    cpu: async () => {
      const { processInfo } = await send('SystemInfo.getProcessInfo');
      const sum = (type) => processInfo.filter((p) => p.type === type).reduce((n, p) => n + p.cpuTime, 0);
      return { renderer: sum('renderer'), gpu: sum('GPU'), gpuPid: processInfo.find((p) => p.type === 'GPU')?.id };
    },
    close: async () => {
      await send('Browser.close').catch(() => child.kill());
      ws.close();
      await Promise.race([new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r())), sleep(5000)]);
      await sleep(300);
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

/** Uso da placa de vídeo por um processo, lido do Windows a cada ~1 s (vazio em outros sistemas). */
export function watchGpu(pid) {
  if (process.platform !== 'win32' || !pid) return { since: () => null, stop() {} };
  const samples = [];
  const script = `while($true){ $s = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter "Name LIKE 'pid_${pid}_%engtype_3D'"; $u = ($s | Measure-Object UtilizationPercentage -Sum).Sum; [Console]::WriteLine([string][int]$u); Start-Sleep -Milliseconds 700 }`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: ['ignore', 'pipe', 'ignore'] });
  child.stdout.on('data', (d) => {
    for (const line of d.toString().split(/\r?\n/)) if (line.trim()) samples.push({ at: Date.now(), value: Number(line) });
  });
  return {
    since: (at) => {
      // A primeira leitura ainda cobre o trecho anterior.
      const own = samples.filter((s) => s.at > at + 1200).map((s) => s.value);
      return own.length ? own.reduce((a, b) => a + b, 0) / own.length : null;
    },
    stop: () => child.kill(),
  };
}
