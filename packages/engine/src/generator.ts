import { buildBlueprintHole, COURSE_CELL, COURSES_100 } from './courses.js';
import {
  heightAt,
  isLedgeClimb,
  surfaceAt,
  type Hole,
  type HoleArchetype,
  type HoleTheme,
} from './hole.js';
import { SeededRng } from './rng.js';
import { BALL_RADIUS, WALL_HALF_WIDTH } from './simulate.js';
import type { Point2 } from './types.js';

/**
 * Seletor determinístico de fases do catálogo de 100 campos artesanais.
 *
 * Para cada sala/seed, embaralha as fases do catálogo de forma determinística
 * (sem repetição até percorrer todas as 100). Mesma (seed, holeIndex) ->
 * sempre exatamente a mesma fase no servidor e em qualquer cliente.
 */

export const CELL = COURSE_CELL;

export type TrapKind =
  | 'sand'
  | 'ice'
  | 'water'
  | 'fan'
  | 'bumper'
  | 'ramp'
  | 'sweeper'
  | 'boost'
  | 'portal'
  | 'movingWall'
  | 'magnet';

export const HOLE_THEMES: readonly HoleTheme[] = [
  'meadow',
  'sunset',
  'glacier',
  'desert',
  'candy',
  'night',
];

export const HOLE_ARCHETYPES: readonly HoleArchetype[] = [
  'dogleg',
  'arena',
  'fork',
  'pinball',
  'island',
  'ridge',
];

export interface GeneratedHole {
  hole: Hole;
  /** Par da fase (2..9). */
  par: number;
  trapTypes: TrapKind[];
}

const DIRS: readonly { x: number; y: number }[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function gridSizeForIndex(holeIndex: number): { width: number; height: number } {
  const step = Math.max(0, holeIndex - 1);
  return {
    width: 6 + Math.min(3, Math.floor(step / 2)),
    height: 5 + Math.min(2, Math.floor(step / 3)),
  };
}

export function trapCountForIndex(holeIndex: number): number {
  const step = Math.max(0, holeIndex - 1);
  return Math.min(3, 1 + Math.floor(step / 2));
}

/**
 * Valida se existe caminho tee->cup para o centro da bola (grade fina):
 * bloqueado = perto demais de parede/bumper, ou dentro de água.
 * Varredores são ignorados (giram para fora do caminho).
 */
export function validateHolePath(hole: Hole): boolean {
  const step = 0.5;
  const cols = Math.floor((hole.bounds.maxX - hole.bounds.minX) / step);
  const rows = Math.floor((hole.bounds.maxZ - hole.bounds.minZ) / step);
  if (cols <= 0 || rows <= 0) return false;

  const blocked = new Uint8Array(cols * rows);
  const heights = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = hole.bounds.minX + (i + 0.5) * step;
      const z = hole.bounds.minZ + (j + 0.5) * step;
      let b = false;
      for (const wall of hole.walls) {
        const dx = wall.b.x - wall.a.x;
        const dz = wall.b.z - wall.a.z;
        const len2 = dx * dx + dz * dz;
        let t = len2 === 0 ? 0 : ((x - wall.a.x) * dx + (z - wall.a.z) * dz) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = wall.a.x + dx * t;
        const cz = wall.a.z + dz * t;
        if (Math.hypot(x - cx, z - cz) < BALL_RADIUS + WALL_HALF_WIDTH + 0.01) {
          b = true;
          break;
        }
      }
      if (!b) {
        for (const bumper of hole.bumpers) {
          if (Math.hypot(x - bumper.pos.x, z - bumper.pos.z) < bumper.radius + BALL_RADIUS + 0.1) {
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

  const toIdx = (p: Point2): number => {
    const i = Math.max(0, Math.min(cols - 1, Math.floor((p.x - hole.bounds.minX) / step)));
    const j = Math.max(0, Math.min(rows - 1, Math.floor((p.z - hole.bounds.minZ) / step)));
    return j * cols + i;
  };
  const start = toIdx(hole.tee);
  const goal = toIdx(hole.cup.pos);
  blocked[start] = 0;
  blocked[goal] = 0;

  // Conexões de portais no grafo BFS (permite fases com ilhas desconectadas por portal!).
  const portalEdges = new Map<number, number[]>();
  if (hole.portals) {
    for (const p of hole.portals) {
      const ia = toIdx(p.a);
      const ib = toIdx(p.b);
      blocked[ia] = 0;
      blocked[ib] = 0;
      const listA = portalEdges.get(ia) ?? [];
      listA.push(ib);
      portalEdges.set(ia, listA);
      const listB = portalEdges.get(ib) ?? [];
      listB.push(ia);
      portalEdges.set(ib, listB);
    }
  }

  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [start];
  seen[start] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    if (cur === goal) return true;
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    for (const d of DIRS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (seen[n] || blocked[n]) continue;
      if (isLedgeClimb(heights[cur]!, heights[n]!, 0.25)) continue;
      seen[n] = 1;
      queue.push(n);
    }
    const warps = portalEdges.get(cur);
    if (warps) {
      for (const target of warps) {
        if (!seen[target]) {
          seen[target] = 1;
          queue.push(target);
        }
      }
    }
  }
  return false;
}

/**
 * Gera (seleciona) o buraco `holeIndex` de forma determinística a partir de
 * um baralho embaralhado das fases artesanais do catálogo.
 */
export function generateHole(seed: string | number, holeIndex: number): GeneratedHole {
  const rawSeed = String(seed);
  // `match.ts` envia `${roomId}:hole:${index}`: extrai a base da sala para que
  // o baralho da partida inteira seja embaralhado uma vez sem repetir fases!
  const baseSeed = rawSeed.replace(/:hole:\d+$/, '');
  const deckRng = new SeededRng(`deck:${baseSeed}`);
  const order = COURSES_100.map((_, idx) => idx);
  for (let i = order.length - 1; i > 0; i--) {
    const j = deckRng.int(0, i);
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  const slot = Math.max(0, holeIndex - 1) % order.length;
  const blueprint = COURSES_100[order[slot]!]!;
  return buildBlueprintHole(blueprint);
}
