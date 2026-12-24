import { heightAt, isLedgeClimb, surfaceAt, type Hole } from './hole.js';
import { SeededRng } from './rng.js';
import {
  BALL_RADIUS,
  MAX_SHOT_SPEED,
  SLOPE_GRAVITY,
  simulateShot,
  WALL_HALF_WIDTH,
  type OtherBallInput,
} from './simulate.js';
import type { Point2 } from './types.js';

/**
 * IA determinística de bots com 6 personalidades distintas para o JOLF.
 *
 * Cada bot tem estilo próprio (preciso, tabelas/rebote, agressivo, provocador
 * que tenta empurrar adversários, estrategista que busca linha de visão pro
 * próximo putt, ou criativo que explora rotas alternativas em bifurcações).
 * Assim 4 bots na mesma sala jogam de jeitos visivelmente diferentes!
 */

export type BotPersonality =
  | 'sniper'
  | 'trickster'
  | 'aggressive'
  | 'chaos'
  | 'strategist'
  | 'lucky';

export const BOT_ROSTER: readonly { name: string; personality: BotPersonality; skin: string }[] = [
  { name: 'Sniper', personality: 'sniper', skin: 'v2:s=eightball|c=auto|h=cowboy|t=gold' },
  { name: 'Tabelinha', personality: 'trickster', skin: 'v2:s=soccer|c=auto|h=cap|t=neon' },
  { name: 'Canhão', personality: 'aggressive', skin: 'v2:s=lava|c=auto|h=viking|t=fire' },
  { name: 'Trombadinha', personality: 'chaos', skin: 'v2:s=basketball|c=auto|h=horns|t=toxic' },
  { name: 'Maestro', personality: 'strategist', skin: 'v2:s=gold|c=auto|h=tophat|t=rainbow' },
  { name: 'Ziguezague', personality: 'lucky', skin: 'v2:s=galaxy|c=auto|h=propeller|t=void' },
];

export function personalityForBot(seedOrId: string): BotPersonality {
  const lower = seedOrId.toLowerCase();
  for (const entry of BOT_ROSTER) {
    if (lower.includes(entry.personality) || lower.includes(entry.name.toLowerCase())) {
      return entry.personality;
    }
  }
  const m = /bot-(\d+)/i.exec(seedOrId);
  if (m) {
    const idx = Math.max(0, Number(m[1]) - 1) % BOT_ROSTER.length;
    return BOT_ROSTER[idx]!.personality;
  }
  let hash = 0;
  for (let i = 0; i < seedOrId.length; i++) {
    hash = (hash * 31 + seedOrId.charCodeAt(i)) | 0;
  }
  return BOT_ROSTER[Math.abs(hash) % BOT_ROSTER.length]!.personality;
}

const STEP = 0.5;
const DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

interface NavGrid {
  cols: number;
  rows: number;
  minX: number;
  minZ: number;
  dist: Float32Array;
  blocked: Uint8Array;
  heights: Float32Array;
}

function pointSegDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function buildNavGrid(hole: Hole, lateralBias: number): NavGrid {
  const cols = Math.max(1, Math.floor((hole.bounds.maxX - hole.bounds.minX) / STEP));
  const rows = Math.max(1, Math.floor((hole.bounds.maxZ - hole.bounds.minZ) / STEP));
  const blocked = new Uint8Array(cols * rows);
  const heights = new Float32Array(cols * rows);
  const dist = new Float32Array(cols * rows);
  dist.fill(Infinity);
  const midZ = (hole.bounds.minZ + hole.bounds.maxZ) / 2;

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = hole.bounds.minX + (i + 0.5) * STEP;
      const z = hole.bounds.minZ + (j + 0.5) * STEP;
      let b = false;
      for (const wall of hole.walls) {
        if (pointSegDist(x, z, wall.a.x, wall.a.z, wall.b.x, wall.b.z) < BALL_RADIUS + WALL_HALF_WIDTH) {
          b = true;
          break;
        }
      }
      if (!b) {
        for (const bumper of hole.bumpers) {
          if (Math.hypot(x - bumper.pos.x, z - bumper.pos.z) < bumper.radius + BALL_RADIUS + 0.08) {
            b = true;
            break;
          }
        }
      }
      if (!b && surfaceAt(hole, x, z) === 'water') b = true;
      blocked[j * cols + i] = b ? 1 : 0;
      heights[j * cols + i] = heightAt(hole, x, z);
    }
  }

  const toCell = (p: Point2): [number, number] => [
    Math.max(0, Math.min(cols - 1, Math.floor((p.x - hole.bounds.minX) / STEP))),
    Math.max(0, Math.min(rows - 1, Math.floor((p.z - hole.bounds.minZ) / STEP))),
  ];

  const [gi, gj] = toCell(hole.cup.pos);
  const goalIdx = gj * cols + gi;
  blocked[goalIdx] = 0;
  dist[goalIdx] = 0;

  const portalEdges = new Map<number, number[]>();
  if (hole.portals) {
    for (const p of hole.portals) {
      const [ax, az] = toCell(p.a);
      const [bx, bz] = toCell(p.b);
      const ia = az * cols + ax;
      const ib = bz * cols + bx;
      blocked[ia] = 0;
      blocked[ib] = 0;
      const la = portalEdges.get(ia) ?? [];
      la.push(ib);
      portalEdges.set(ia, la);
      const lb = portalEdges.get(ib) ?? [];
      lb.push(ia);
      portalEdges.set(ib, lb);
    }
  }

  const inQueue = new Uint8Array(cols * rows);
  const queue: number[] = [goalIdx];
  inQueue[goalIdx] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    inQueue[cur] = 0;
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    const cd = dist[cur]!;
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dz;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const nIdx = ny * cols + nx;
      if (blocked[nIdx]) continue;
      // A busca anda do buraco para trás: o movimento real é vizinho -> atual.
      if (isLedgeClimb(heights[nIdx]!, heights[cur]!, 0.25)) continue;
      if (dx !== 0 && dz !== 0) {
        if (blocked[cy * cols + nx] || blocked[ny * cols + cx]) continue;
      }
      const nzWorld = hole.bounds.minZ + (ny + 0.5) * STEP;
      const biasPenalty =
        lateralBias !== 0 && Math.sign(nzWorld - midZ) === Math.sign(lateralBias)
          ? 0.06 * Math.abs(lateralBias)
          : 0;
      const stepCost = (dx !== 0 && dz !== 0 ? 1.4142 : 1) * STEP + biasPenalty;
      const nd = cd + stepCost;
      if (nd + 1e-4 < dist[nIdx]!) {
        dist[nIdx] = nd;
        if (!inQueue[nIdx]) {
          inQueue[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }
    const warps = portalEdges.get(cur);
    if (warps) {
      for (const target of warps) {
        if (cd + 0.5 < dist[target]!) {
          dist[target] = cd + 0.5;
          if (!inQueue[target]) {
            inQueue[target] = 1;
            queue.push(target);
          }
        }
      }
    }
  }

  return { cols, rows, minX: hole.bounds.minX, minZ: hole.bounds.minZ, dist, blocked, heights };
}

function sampleDist(grid: NavGrid, p: Point2): number {
  const i = Math.max(0, Math.min(grid.cols - 1, Math.floor((p.x - grid.minX) / STEP)));
  const j = Math.max(0, Math.min(grid.rows - 1, Math.floor((p.z - grid.minZ) / STEP)));
  const d = grid.dist[j * grid.cols + i]!;
  if (Number.isFinite(d)) return d;
  let best = Infinity;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= grid.cols || nj >= grid.rows) continue;
      const nd = grid.dist[nj * grid.cols + ni]!;
      if (nd < best) best = nd;
    }
  }
  return best;
}

function sampleHeight(grid: NavGrid, p: Point2): number {
  const i = Math.max(0, Math.min(grid.cols - 1, Math.floor((p.x - grid.minX) / STEP)));
  const j = Math.max(0, Math.min(grid.rows - 1, Math.floor((p.z - grid.minZ) / STEP)));
  return grid.heights[j * grid.cols + i]!;
}

/** Maior subida (>= 0) no trecho reto entre a bola e o alvo. */
function maxClimb(grid: NavGrid, from: Point2, to: Point2): number {
  const base = sampleHeight(grid, from);
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / STEP));
  let climb = 0;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const p = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    climb = Math.max(climb, sampleHeight(grid, p) - base);
  }
  return climb;
}

function hasLineOfSight(grid: NavGrid, a: Point2, b: Point2): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(len / (STEP * 0.6)));
  let prevHeight = sampleHeight(grid, a);
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    const i = Math.floor((x - grid.minX) / STEP);
    const j = Math.floor((z - grid.minZ) / STEP);
    if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) return false;
    if (grid.blocked[j * grid.cols + i]) return false;
    const h = grid.heights[j * grid.cols + i]!;
    if (isLedgeClimb(prevHeight, h, 0.25)) return false;
    prevHeight = h;
  }
  return true;
}

function findWaypoint(grid: NavGrid, start: Point2, cup: Point2): Point2 {
  if (hasLineOfSight(grid, start, cup)) return cup;

  let ci = Math.max(0, Math.min(grid.cols - 1, Math.floor((start.x - grid.minX) / STEP)));
  let cj = Math.max(0, Math.min(grid.rows - 1, Math.floor((start.z - grid.minZ) / STEP)));

  if (!Number.isFinite(grid.dist[cj * grid.cols + ci]!)) {
    let bestD = Infinity;
    for (let dj = -2; dj <= 2; dj++) {
      for (let di = -2; di <= 2; di++) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= grid.cols || nj >= grid.rows) continue;
        const d = grid.dist[nj * grid.cols + ni]!;
        if (d < bestD) {
          bestD = d;
          ci = ni;
          cj = nj;
        }
      }
    }
  }

  let farthestVisible: Point2 = {
    x: grid.minX + (ci + 0.5) * STEP,
    z: grid.minZ + (cj + 0.5) * STEP,
  };

  for (let iter = 0; iter < 120; iter++) {
    let bestI = ci;
    let bestJ = cj;
    let bestD = grid.dist[cj * grid.cols + ci]!;
    for (const [dx, dz] of DIRS) {
      const ni = ci + dx;
      const nj = cj + dz;
      if (ni < 0 || nj < 0 || ni >= grid.cols || nj >= grid.rows) continue;
      const d = grid.dist[nj * grid.cols + ni]!;
      if (d < bestD) {
        bestD = d;
        bestI = ni;
        bestJ = nj;
      }
    }
    if (bestI === ci && bestJ === cj) break;
    ci = bestI;
    cj = bestJ;
    const pt: Point2 = {
      x: grid.minX + (ci + 0.5) * STEP,
      z: grid.minZ + (cj + 0.5) * STEP,
    };
    if (hasLineOfSight(grid, start, pt)) {
      farthestVisible = pt;
    } else {
      break;
    }
    if (bestD <= STEP) break;
  }

  return farthestVisible;
}

export interface BotShot {
  angleRad: number;
  power: number;
}

/**
 * Calcula uma tacada inteligente com personalidade distinta para cada bot.
 */
export function chooseBotShot(
  hole: Hole,
  ball: Point2,
  seed: string,
  otherBalls?: readonly OtherBallInput[],
  sweeperTime0 = 0,
): BotShot {
  const rng = new SeededRng(seed);
  const personality = personalityForBot(seed);

  // Viés de rota diferente por personalidade (faz bots dividirem caminhos em bifurcações/arenas!).
  const lateralBias =
    personality === 'trickster'
      ? 1.2
      : personality === 'aggressive'
        ? -1.2
        : personality === 'lucky'
          ? rng.pick([-1.4, 1.4])
          : personality === 'chaos'
            ? rng.range(-1, 1)
            : 0;

  const grid = buildNavGrid(hole, lateralBias);
  const waypoint = findWaypoint(grid, ball, hole.cup.pos);

  const directAngle = Math.atan2(waypoint.z - ball.z, waypoint.x - ball.x);
  const cupAngle = Math.atan2(hole.cup.pos.z - ball.z, hole.cup.pos.x - ball.x);
  const distToWaypoint = Math.hypot(waypoint.x - ball.x, waypoint.z - ball.z);
  const distToCup = Math.hypot(hole.cup.pos.x - ball.x, hole.cup.pos.z - ball.z);

  // Subir um morro custa energia além do atrito; sem isto o bot morria na rampa.
  const climb = maxClimb(grid, ball, waypoint);
  const idealSpeed = Math.sqrt(
    Math.max(1, 2 * 4 * (distToWaypoint + 1.1) + 2 * SLOPE_GRAVITY * climb),
  );
  const basePower = Math.max(0.14, Math.min(0.96, idealSpeed / MAX_SHOT_SPEED));

  // Conjunto rico de candidatos: direto + tabelas anguladas + variação de força!
  const candidates: BotShot[] = [];
  const angleOffsets =
    personality === 'trickster'
      ? [0, 0.18, -0.18, 0.42, -0.42, 0.75, -0.75, 1.05, -1.05]
      : personality === 'sniper'
        ? [0, 0.08, -0.08, 0.2, -0.2, 0.45, -0.45]
        : [0, 0.14, -0.14, 0.34, -0.34, 0.65, -0.65, 0.95, -0.95];

  const powerScales =
    distToCup < 5
      ? [0.6, 0.85, 1.05, 1.3]
      : personality === 'aggressive'
        ? [0.95, 1.2, 1.45]
        : [0.75, 1.0, 1.28];

  for (const da of angleOffsets) {
    for (const ps of powerScales) {
      candidates.push({
        angleRad: directAngle + da,
        power: Math.max(0.1, Math.min(0.98, basePower * ps)),
      });
    }
  }

  // Candidatos diretos ao cup (bom para tabelas e rampas)
  if (Math.abs(cupAngle - directAngle) > 0.12) {
    candidates.push(
      { angleRad: cupAngle, power: Math.min(0.95, basePower) },
      { angleRad: cupAngle, power: 0.82 },
    );
  }

  // Personalidade Chaos (Trombadinha): também testa mirar num adversário próximo para empurrá-lo!
  if (personality === 'chaos' && otherBalls && otherBalls.length > 0) {
    for (const ob of otherBalls) {
      const d = Math.hypot(ob.pos.x - ball.x, ob.pos.z - ball.z);
      if (d > 0.5 && d < 9) {
        const a = Math.atan2(ob.pos.z - ball.z, ob.pos.x - ball.x);
        candidates.push({ angleRad: a, power: Math.min(0.92, 0.45 + d * 0.05) });
      }
    }
  }

  const scored: { shot: BotShot; score: number; holed: boolean }[] = [];

  for (const cand of candidates) {
    const res = simulateShot(hole, ball, cand.angleRad, cand.power, otherBalls, sweeperTime0);
    let score: number;
    if (res.outcome === 'holed') {
      score = -1000 + res.steps * 0.001;
    } else if (res.outcome === 'water') {
      score = 10_000;
    } else {
      const bfsDist = sampleDist(grid, res.endPos);
      const euclid = Math.hypot(res.endPos.x - hole.cup.pos.x, res.endPos.z - hole.cup.pos.z);
      score = Number.isFinite(bfsDist) ? bfsDist : 500 + euclid;

      // Penalidade se quase não andou
      const moved = Math.hypot(res.endPos.x - ball.x, res.endPos.z - ball.z);
      if (moved < 0.4) score += 18;

      // Bônus de linha de visão limpa para o buraco na próxima tacada (especialmente Strategist/Sniper)
      if (hasLineOfSight(grid, res.endPos, hole.cup.pos)) {
        score -= personality === 'strategist' || personality === 'sniper' ? 1.8 : 0.9;
      }

      // Penalidade por parar na areia
      if (surfaceAt(hole, res.endPos.x, res.endPos.z) === 'sand') {
        score += personality === 'aggressive' ? 0.7 : 1.7;
      }

      // Modificadores de personalidade:
      if (personality === 'trickster') {
        // Adora tabelas anguladas!
        const angleDiff = Math.abs(Math.atan2(Math.sin(cand.angleRad - directAngle), Math.cos(cand.angleRad - directAngle)));
        if (angleDiff > 0.25) score -= 0.85;
      } else if (personality === 'aggressive') {
        // Prefere tacadas fortes e ousadas
        score -= cand.power * 0.8;
      } else if (personality === 'chaos' && res.otherBalls && Object.keys(res.otherBalls).length > 0) {
        // Adora trombar na bola do adversário!
        score -= 2.4;
      }
    }
    scored.push({ shot: cand, score, holed: res.outcome === 'holed' });
  }

  scored.sort((a, b) => a.score - b.score);
  const top = scored[0]!;

  // Se achou uma tacada que emboca, joga ela (com mínima chance de errar só pra Lucky/Chaos de longe).
  if (top.holed) {
    if (distToCup > 5 && (personality === 'lucky' || personality === 'chaos') && rng.chance(0.25)) {
      return {
        angleRad: top.shot.angleRad + rng.range(-0.04, 0.04),
        power: Math.max(0.1, Math.min(0.98, top.shot.power + rng.range(-0.04, 0.04))),
      };
    }
    return top.shot;
  }

  // Escolhe entre as 3 melhores opções parecidas (para bots não repetirem sempre o mesmo ponto exato!).
  const poolSize =
    personality === 'sniper' || personality === 'strategist'
      ? 1
      : personality === 'lucky'
        ? Math.min(4, scored.length)
        : Math.min(3, scored.length);
  const viable = scored
    .slice(0, poolSize)
    .filter((item) => item.score <= top.score + (personality === 'lucky' ? 1.8 : 1.1));
  const picked = rng.pick(viable.length > 0 ? viable : [top]).shot;

  // Variação humana calibrada por personalidade (Sniper quase cirúrgico, Lucky/Chaos mais solto).
  if (distToCup > 2.2) {
    const spreadA =
      personality === 'sniper'
        ? 0.015
        : personality === 'strategist'
          ? 0.025
          : personality === 'lucky' || personality === 'chaos'
            ? 0.075
            : 0.05;
    const spreadP =
      personality === 'sniper' ? 0.02 : personality === 'aggressive' ? 0.065 : 0.045;
    const noisy: BotShot = {
      angleRad: picked.angleRad + rng.range(-spreadA, spreadA),
      power: Math.max(0.1, Math.min(0.98, picked.power + rng.range(-spreadP, spreadP))),
    };
    const check = simulateShot(hole, ball, noisy.angleRad, noisy.power, otherBalls, sweeperTime0);
    if (check.outcome !== 'water') {
      return noisy;
    }
  }

  return picked;
}
