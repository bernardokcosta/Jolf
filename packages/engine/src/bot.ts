import { surfaceAt, type Hole } from './hole.js';
import { SeededRng } from './rng.js';
import { BALL_RADIUS, MAX_SHOT_SPEED, simulateShot } from './simulate.js';
import type { Point2 } from './types.js';

/**
 * IA determinística de bot para o JULF.
 *
 * 1. Constrói um campo de distância BFS a partir do cup na grade fina (0.5u),
 *    respeitando paredes, bumpers e água.
 * 2. A partir da posição da bola, segue o gradiente do campo BFS até encontrar
 *    o ponto mais distante com linha de visão livre (ou próximo canto).
 * 3. Testa um conjunto compacto de pares (ângulo, potência) via `simulateShot`
 *    (tiro direto ao waypoint, variações laterais para tabelar, e putt curto)
 *    e escolhe o melhor resultado (embocar > menor distância BFS > evitar água).
 */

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
}

function pointSegDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function buildNavGrid(hole: Hole): NavGrid {
  const cols = Math.max(1, Math.floor((hole.bounds.maxX - hole.bounds.minX) / STEP));
  const rows = Math.max(1, Math.floor((hole.bounds.maxZ - hole.bounds.minZ) / STEP));
  const blocked = new Uint8Array(cols * rows);
  const dist = new Float32Array(cols * rows);
  dist.fill(Infinity);

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = hole.bounds.minX + (i + 0.5) * STEP;
      const z = hole.bounds.minZ + (j + 0.5) * STEP;
      let b = false;
      for (const wall of hole.walls) {
        if (pointSegDist(x, z, wall.a.x, wall.a.z, wall.b.x, wall.b.z) < BALL_RADIUS + 0.14) {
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

  // SPFA com flag inQueue em grade 8-conectada para distância real ao buraco sem explosão de fila.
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
      // Evita cortar quinas na diagonal.
      if (dx !== 0 && dz !== 0) {
        if (blocked[cy * cols + nx] || blocked[ny * cols + cx]) continue;
      }
      const stepCost = dx !== 0 && dz !== 0 ? 1.4142 * STEP : STEP;
      const nd = cd + stepCost;
      if (nd + 1e-4 < dist[nIdx]!) {
        dist[nIdx] = nd;
        if (!inQueue[nIdx]) {
          inQueue[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }
  }

  return { cols, rows, minX: hole.bounds.minX, minZ: hole.bounds.minZ, dist, blocked };
}

function sampleDist(grid: NavGrid, p: Point2): number {
  const i = Math.max(0, Math.min(grid.cols - 1, Math.floor((p.x - grid.minX) / STEP)));
  const j = Math.max(0, Math.min(grid.rows - 1, Math.floor((p.z - grid.minZ) / STEP)));
  const d = grid.dist[j * grid.cols + i]!;
  if (Number.isFinite(d)) return d;
  // Se caiu numa célula marcada como borda de parede, busca vizinho livre mais próximo.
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

function hasLineOfSight(grid: NavGrid, a: Point2, b: Point2): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(len / (STEP * 0.6)));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    const i = Math.floor((x - grid.minX) / STEP);
    const j = Math.floor((z - grid.minZ) / STEP);
    if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) return false;
    if (grid.blocked[j * grid.cols + i]) return false;
  }
  return true;
}

function findWaypoint(grid: NavGrid, start: Point2, cup: Point2): Point2 {
  if (hasLineOfSight(grid, start, cup)) return cup;

  let ci = Math.max(0, Math.min(grid.cols - 1, Math.floor((start.x - grid.minX) / STEP)));
  let cj = Math.max(0, Math.min(grid.rows - 1, Math.floor((start.z - grid.minZ) / STEP)));

  // Se a bola encostou numa parede, começa do vizinho livre mais perto do cup.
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
 * Calcula uma tacada inteligente e determinística para um bot.
 */
export function chooseBotShot(hole: Hole, ball: Point2, seed: string): BotShot {
  const rng = new SeededRng(seed);
  const grid = buildNavGrid(hole);
  const waypoint = findWaypoint(grid, ball, hole.cup.pos);

  const directAngle = Math.atan2(waypoint.z - ball.z, waypoint.x - ball.x);
  const cupAngle = Math.atan2(hole.cup.pos.z - ball.z, hole.cup.pos.x - ball.x);
  const distToWaypoint = Math.hypot(waypoint.x - ball.x, waypoint.z - ball.z);
  const distToCup = Math.hypot(hole.cup.pos.x - ball.x, hole.cup.pos.z - ball.z);

  // Estima potência ideal para percorrer distToWaypoint na grama (v² / (2*a), a=4).
  const idealSpeed = Math.sqrt(Math.max(1, 2 * 4 * (distToWaypoint + 1.2)));
  const basePower = Math.max(0.14, Math.min(0.95, idealSpeed / MAX_SHOT_SPEED));

  const candidates: BotShot[] = [];
  const angleOffsets = [0, 0.12, -0.12, 0.28, -0.28, 0.55, -0.55];
  const powerScales =
    distToCup < 5
      ? [0.65, 0.9, 1.15, 1.4]
      : [0.75, 1.0, 1.28];

  for (const da of angleOffsets) {
    for (const ps of powerScales) {
      candidates.push({
        angleRad: directAngle + da,
        power: Math.max(0.08, Math.min(0.95, basePower * ps)),
      });
    }
  }
  // Também testa tiro direto ao cup (útil para tabelar ou atravessar rampa).
  if (Math.abs(cupAngle - directAngle) > 0.15) {
    candidates.push(
      { angleRad: cupAngle, power: Math.min(0.9, basePower) },
      { angleRad: cupAngle, power: 0.72 },
    );
  }

  let bestShot: BotShot = { angleRad: directAngle, power: basePower };
  let bestScore = Infinity;

  for (const cand of candidates) {
    const res = simulateShot(hole, ball, cand.angleRad, cand.power);
    let score: number;
    if (res.outcome === 'holed') {
      // Embocou! Prioridade máxima, preferindo tacadas mais limpas/curtas.
      score = -1000 + res.steps * 0.001;
    } else if (res.outcome === 'water') {
      score = 10_000;
    } else {
      const bfsDist = sampleDist(grid, res.endPos);
      const euclid = Math.hypot(res.endPos.x - hole.cup.pos.x, res.endPos.z - hole.cup.pos.z);
      score = Number.isFinite(bfsDist) ? bfsDist : 500 + euclid;
      // Leve penalidade se quase não saiu do lugar.
      if (Math.hypot(res.endPos.x - ball.x, res.endPos.z - ball.z) < 0.35) {
        score += 20;
      }
    }
    if (score < bestScore) {
      bestScore = score;
      bestShot = cand;
    }
  }

  // Pequena variação natural quando não é uma embocada garantida muito perto.
  if (bestScore > -500 && distToCup > 2.5) {
    const jitterA = rng.range(-0.035, 0.035);
    const jitterP = rng.range(-0.03, 0.03);
    const noisy: BotShot = {
      angleRad: bestShot.angleRad + jitterA,
      power: Math.max(0.08, Math.min(0.96, bestShot.power + jitterP)),
    };
    // Só aplica a variação se não jogar a bola na água.
    const check = simulateShot(hole, ball, noisy.angleRad, noisy.power);
    if (check.outcome !== 'water') {
      return noisy;
    }
  }

  return bestShot;
}
