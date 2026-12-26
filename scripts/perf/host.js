/**
 * Veyvox de mentira: abre o jogo num iframe isolado, como na chamada, e responde
 * ao protocolo v1. `mode=stage` monta cenas fixas para medir; `mode=match` joga
 * uma partida de verdade com o plugin do servidor.
 */
import {
  chooseBotShot, collidableBalls, generateHole, JolfError, JolfMatch, noticePauseMs, simulateShot, strokeLimitForPar,
} from '/engine/index.js';

const params = new URLSearchParams(location.search);
const build = params.get('build');
const room = params.get('room') ?? 'perf-a';
const old = params.has('old');
/** Relógio do servidor; parado na comparação de imagens. */
const now = () => (params.has('still') ? 17e11 : Date.now());
const HATS = ['crown', 'propeller', 'viking', 'wizard', 'astronaut', 'fire'];
const SKINS = ['classic', 'soccer', 'gold', 'galaxy', 'classic', 'soccer'];
const skinOf = (i) => `v2:s=${SKINS[i]}|c=auto|h=${HATS[i]}|t=rainbow`;
const prefs = JSON.stringify({ ballSkin: skinOf(0), graphics: params.get('graphics') ?? 'high', language: 'pt-BR' });

const frame = document.createElement('iframe');
frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
const post = (m) => frame.contentWindow?.postMessage(m, '*');
const invalidate = () => post({ type: 'host:ws_invalidated', channelId: 'c', gameId: 'jolf', roomId: room });

const waiters = new Map();
const wait = (type) => new Promise((resolve) => waiters.set(type, resolve));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let state = () => null;
let command = () => state();
const posted = {};

addEventListener('message', (e) => {
  const m = e.data;
  if (e.source !== frame.contentWindow || !m) return;
  posted[m.type] = (posted[m.type] ?? 0) + 1;
  if (waiters.has(m.type)) {
    waiters.get(m.type)(m);
    waiters.delete(m.type);
  }
  if (m.type === 'game:ready') {
    post({
      type: 'host:init', protocolVersion: 1, gameId: 'jolf', version: '0', roomId: room, channelId: 'c', spaceId: 's',
      user: { id: 'p0', username: 'p0', displayName: 'Ana', avatarUrl: null },
      locale: 'pt-BR', reducedMotion: false, audio: { deafened: false, sfxVolume: 0 }, focused: true,
      capabilities: {},
      ...(old ? {} : { visible: true, focusReason: null, features: { visibility: 1, keyEvents: 1, presentation: 1, registeredSfx: 1, focusReason: 1 } }),
    });
  } else if (m.type === 'game:storage_get') {
    post({ type: 'host:storage_response', requestId: m.requestId, key: m.key, value: prefs });
  } else if (m.type === 'game:api_request') {
    const reply = { type: 'host:api_response', requestId: m.requestId, ok: true, status: 200 };
    try {
      reply.data = m.endpoint === 'command' ? command(m.body) : state();
    } catch (err) {
      if (!(err instanceof JolfError)) throw err;
      reply.data = { rejected: err.code, status: err.statusCode };
    }
    post(reply);
  }
});

/* ---------- cenas fixas ---------- */

const NAMES = ['Ana', 'Beto', 'Caio', 'Duda', 'Edu', 'Fafá'];
const stage = {
  snap: null,
  shotId: 0,
  setHole(index) {
    const seed = `${room}:hole:${index}`;
    const { hole, par } = generateHole(seed, index);
    this.hole = hole;
    const players = NAMES.map((name, i) => ({
      userId: `p${i}`, name, skin: skinOf(i), left: false, ball: { ...hole.tee }, strokes: 0, holeStrokes: 0,
      holedHole: false, pickedUpHole: false, holesCompleted: 0, closedHoles: 0, closedHoleStrokes: 0,
    }));
    this.snap = {
      roomId: room, phase: 'playing', revision: (this.snap?.revision ?? 0) + 1, hostId: 'p0', players, holeIndex: index,
      totalHoles: 99, holeSeed: seed, par, strokeLimit: strokeLimitForPar(par), currentPlayerId: 'p1',
      lastShot: this.snap?.lastShot ?? null, lastNotice: null, turnDeadlineAt: now() + 9e5,
      holeStartedAt: now(), serverNow: now(),
    };
  },
  /** Espalha as bolas com tacadas que dependem só da seed. */
  spread() {
    const { players } = this.snap;
    players.forEach((p, i) => {
      for (let n = 0; n <= i % 3; n++) {
        const others = collidableBalls(players, p.userId, this.hole.tee);
        const shot = chooseBotShot(this.hole, p.ball, `${room}:${i}:${n}`, others);
        const r = simulateShot(this.hole, p.ball, shot.angleRad, shot.power * 0.8, others, 0);
        p.holeStrokes = 1;
        if (r.outcome === 'rest') p.ball = { ...r.endPos };
      }
    });
  },
  push(change = {}) {
    Object.assign(this.snap, change);
    this.snap.revision++;
    this.snap.serverNow = now();
    this.snap.turnDeadlineAt = now() + 9e5;
    invalidate();
  },
  /** Uma tacada; devolve quanto dura a animação. */
  shoot(i, n) {
    const { players } = this.snap;
    const p = players[i];
    const others = collidableBalls(players, p.userId, this.hole.tee);
    const { angleRad, power } = chooseBotShot(this.hole, p.ball, `${room}:roll:${n}`, others);
    const r = simulateShot(this.hole, p.ball, angleRad, power, others, 2);
    this.shotId++;
    const lastShot = {
      id: this.shotId, userId: p.userId, holeIndex: this.snap.holeIndex, angleRad, power, from: { ...p.ball },
      sweeperTime0: 2, otherBalls: others, outcome: r.outcome, penaltyStrokes: 0,
    };
    if (r.outcome === 'rest') p.ball = { ...r.endPos };
    this.push({ lastShot, currentPlayerId: `p${(i % 5) + 1}` });
    return (r.trajectory.length / 60) * 1000;
  },
};

/* ---------- partida de verdade ---------- */

function openMatch() {
  let match;
  const me = { userId: 'p0', name: 'Ana' };
  match = new JolfMatch(room, 'c', me, { now: () => Date.now(), present: () => true, changed: () => match && invalidate() });
  match.command(me, { type: 'setSkin', skin: skinOf(0) });
  const bots = Number(params.get('bots') ?? 5);
  for (let i = 1; i <= bots; i++) match.command(me, { type: 'addBot', revision: match.snapshot().revision });
  for (let i = 1; i <= bots; i++) match.command({ userId: `bot-${i}`, name: match.snapshot().players[i].name }, { type: 'setSkin', skin: skinOf(i) });
  match.command(me, { type: 'start', revision: match.snapshot().revision });
  state = () => match.snapshot();
  command = (body) => match.command(me, body);
  let ready = null;
  // Mesmo ritmo do plugin: o bot espera a animação da tacada anterior.
  setInterval(() => {
    match.tick();
    const snap = match.snapshot();
    const now = snap.players.find((p) => p.userId === snap.currentPlayerId);
    if (snap.phase !== 'playing' || !now?.isBot) return void (ready = null);
    if (ready?.revision !== snap.revision) {
      const changed = snap.lastShot && snap.lastShot.holeIndex !== snap.holeIndex ? 1100 : 0;
      ready = { revision: snap.revision, at: Date.now() + Math.max(1800, (snap.lastShot?.animDurationMs ?? 0) + changed + 450) + noticePauseMs(snap) };
    }
    if (Date.now() < ready.at) return;
    const hole = generateHole(snap.holeSeed, snap.holeIndex).hole;
    const shot = chooseBotShot(hole, now.ball, `${snap.holeSeed}:${now.userId}`, collidableBalls(snap.players, now.userId, hole.tee));
    match.command(now, { type: 'shoot', revision: snap.revision, ...shot });
  }, 250);
  return match;
}

window.perf = {
  stage,
  posted,
  post,
  sleep,
  phase: (name) => post({ type: 'perf:phase', name }),
  info: () => (post({ type: 'perf:info' }), Promise.race([wait('perf:info').then((m) => m.info), sleep(1000).then(() => ({ drawn: 0 }))])),
  collect: () => (post({ type: 'perf:collect' }), wait('perf:data').then((m) => m.phases)),
  snapshot: () => state(),
  /** Giro com que o jogo enquadra o buraco atual. */
  course() {
    const { hole } = generateHole(state().holeSeed, state().holeIndex);
    return { yaw: Math.atan2(hole.tee.x - hole.cup.pos.x, hole.tee.z - hole.cup.pos.z) + 0.35 };
  },
  /** Tacada que um bom jogador daria agora, para o piloto arrastar o mouse igual. */
  hint() {
    const s = state();
    const hole = generateHole(s.holeSeed, s.holeIndex).hole;
    const p = s.players[0];
    return chooseBotShot(hole, p.ball, `${s.holeSeed}:me:${s.revision}`, collidableBalls(s.players, 'p0', hole.tee));
  },
};

if (params.get('mode') === 'match') {
  openMatch();
} else {
  stage.setHole(Number(params.get('hole') ?? 1));
  stage.spread();
  state = () => stage.snap;
}
frame.src = `/${build}/index.html${params.has('still') ? '?still' : ''}`;
document.body.append(frame);
