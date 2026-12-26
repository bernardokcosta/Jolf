/**
 * Medidor injetado na página do jogo antes do código dele. Mede por fora (rAF,
 * WebGL e tarefas longas), então serve para qualquer versão sem tocar nela.
 */
(() => {
  const realNow = performance.now.bind(performance);
  const phases = {};
  let phase = 'load';
  const cur = () =>
    (phases[phase] ??= {
      startedAt: realNow(), endedAt: 0,
      ticks: 0, frames: 0, last: 0,
      interval: [], cpu: [], gpu: [], draws: [], tris: [], long: [], cpuAll: 0,
    });
  const mark = (next) => {
    cur().endedAt = realNow();
    phase = next;
    delete phases[phase];
    cur();
  };

  let gl = null;
  let ext = null;
  let query = null;
  const waiting = [];
  let draws = 0;
  let tris = 0;
  const live = { textures: 0, buffers: 0, programs: 0, vaos: 0 };

  const P = WebGL2RenderingContext.prototype;
  const wrap = (name, before) => {
    const original = P[name];
    P[name] = function (...args) {
      before.call(this, args);
      return original.apply(this, args);
    };
  };
  const countTris = (mode, count, n = 1) => {
    beginGpu();
    draws++;
    if (mode === 4) tris += (count / 3) * n;
  };
  wrap('drawElements', (a) => countTris(a[0], a[1]));
  wrap('drawArrays', (a) => countTris(a[0], a[2]));
  wrap('drawElementsInstanced', (a) => countTris(a[0], a[1], a[4]));
  wrap('drawArraysInstanced', (a) => countTris(a[0], a[2], a[3]));
  for (const [kind, create, remove] of [
    ['textures', 'createTexture', 'deleteTexture'],
    ['buffers', 'createBuffer', 'deleteBuffer'],
    ['programs', 'createProgram', 'deleteProgram'],
    ['vaos', 'createVertexArray', 'deleteVertexArray'],
  ]) {
    wrap(create, () => live[kind]++);
    wrap(remove, (a) => a[0] && live[kind]--);
  }
  let linked = 0;
  let drawn = 0;
  /** Quando o primeiro campo apareceu, em ms desde a abertura da página. */
  let firstCourseMs = null;
  wrap('linkProgram', () => linked++);

  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = getContext.call(this, type, ...rest);
    if (type === 'webgl2' && ctx && !gl) {
      gl = ctx;
      ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
    }
    return ctx;
  };

  let inFrame = false;
  function beginGpu() {
    if (!inFrame || !ext || query) return;
    query = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
  }
  const pollGpu = () => {
    while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, into } = waiting.shift();
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) into.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
    }
  };

  // Relógio de mentira para comparar imagens: as duas versões param no mesmo instante.
  // Até lá ele fica no zero, senão a fase da água dependeria de quanto a página demorou.
  const still = new URLSearchParams(location.search).has('still');
  const FREEZE_TICKS = 360;
  const realDate = Date.now.bind(Date);
  let tick = -1;
  let freezeAt = 0;
  let freezeDate = 0;
  const behind = () => (FREEZE_TICKS - Math.min(FREEZE_TICKS, tick)) * 10;
  performance.now = () => (tick < 0 ? (still ? 0 : realNow()) : freezeAt - behind());
  Date.now = () => (tick < 0 ? (still ? 17e11 : realDate()) : freezeDate - behind());

  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    raf((time) => {
      if (tick >= 0) tick++;
      const p = cur();
      const d0 = draws;
      const t0 = tris;
      const start = realNow();
      inFrame = true;
      try {
        cb(time);
      } finally {
        inFrame = false;
        const spent = realNow() - start;
        p.ticks++;
        p.cpuAll += spent;
        if (query) {
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          waiting.push({ q: query, into: p });
          query = null;
        }
        if (draws > d0) {
          p.frames++;
          drawn++;
          if (firstCourseMs === null && draws - d0 > 30) firstCourseMs = Math.round(realNow());
          p.cpu.push(spent);
          p.draws.push(draws - d0);
          p.tris.push(tris - t0);
          if (p.last) p.interval.push(start - p.last);
          p.last = start;
        }
        if (waiting.length) pollGpu();
      }
    });

  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) cur().long.push(e.duration);
  }).observe({ type: 'longtask', buffered: true });

  // O three avisa as ferramentas de desenvolvimento quando cria um renderer.
  let renderer = null;
  window.__THREE_DEVTOOLS__ = new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => {
    if (e.detail?.info && !renderer) renderer = e.detail;
  });

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m?.type === 'perf:phase') mark(m.name);
    if (m?.type === 'perf:info') {
      parent.postMessage({
        type: 'perf:info',
        info: {
          ...live, linked, drawn, tick, firstCourseMs,
          geometries: renderer?.info.memory.geometries, threeTextures: renderer?.info.memory.textures,
          threePrograms: renderer?.info.programs?.length,
          heapMb: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e5) / 10 : null,
        },
      }, '*');
    }
    if (m?.type === 'perf:freeze') {
      freezeAt = m.at;
      freezeDate = m.date;
      tick = 0;
      document.getElementById('perf-hide')?.remove();
      const style = document.createElement('style');
      style.id = 'perf-hide';
      style.textContent = '*{visibility:hidden!important} canvas{visibility:visible!important}';
      document.head.append(style);
    }
    if (m?.type === 'perf:collect') {
      mark('after');
      setTimeout(() => {
        if (waiting.length) pollGpu();
        parent.postMessage({ type: 'perf:data', phases }, '*');
      }, 300);
    }
  });
})();
