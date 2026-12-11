import {
  surfaceAt,
  type Hole,
  type Rect,
  type SurfaceZone,
} from './hole.js';
import { SeededRng } from './rng.js';
import { BALL_RADIUS } from './simulate.js';
import type { Point2 } from './types.js';

/**
 * Gerador procedural infinito de buracos.
 *
 * Método: labirinto perfeito (recursive backtracker) sobre uma grade de
 * células-corredor de CELL unidades; tee na célula de entrada e cup na
 * célula mais distante (BFS) — o caminho entre elas existe por construção.
 * Armadilhas são colocadas sobre células do caminho; ao final, um BFS em
 * grade fina valida tee->cup com as armadilhas (se falhar, gera sem elas,
 * mantendo o mesmo labirinto). Mesma (seed, holeIndex) -> mesmo buraco,
 * no servidor e em qualquer cliente.
 */

export const CELL = 4;

export type TrapKind = 'sand' | 'ice' | 'water' | 'fan' | 'bumper' | 'ramp' | 'sweeper';

export interface GeneratedHole {
  hole: Hole;
  /** Par estimado por fórmula (comprimento + curvas do caminho), clamp 2..9. */
  par: number;
  trapTypes: TrapKind[];
}

interface Cell {
  x: number;
  y: number;
}

const DIRS: readonly Cell[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function cellCenter(c: Cell): Point2 {
  return { x: (c.x + 0.5) * CELL, z: (c.y + 0.5) * CELL };
}

function cellRect(c: Cell, inset: number): Rect {
  return {
    minX: c.x * CELL + inset,
    maxX: (c.x + 1) * CELL - inset,
    minZ: c.y * CELL + inset,
    maxZ: (c.y + 1) * CELL - inset,
  };
}

function shuffled<T>(items: readonly T[], rng: SeededRng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

function edgeKey(a: Cell, b: Cell): string {
  const ka = `${a.x},${a.y}`;
  const kb = `${b.x},${b.y}`;
  return ka < kb ? `${ka}-${kb}` : `${kb}-${ka}`;
}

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

function trapPoolForIndex(holeIndex: number): TrapKind[] {
  const pool: TrapKind[] = ['sand', 'ice', 'bumper'];
  if (holeIndex >= 2) pool.push('fan', 'water');
  if (holeIndex >= 4) pool.push('ramp', 'sweeper');
  return pool;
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
        if (Math.hypot(x - cx, z - cz) < BALL_RADIUS + 0.15) {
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

  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [start];
  seen[start] = 1;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === goal) return true;
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    for (const d of DIRS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (seen[n] || blocked[n]) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return false;
}

export function generateHole(seed: string | number, holeIndex: number): GeneratedHole {
  const rng = new SeededRng(`${seed}#${holeIndex}`);
  const { width: W, height: H } = gridSizeForIndex(holeIndex);

  // Labirinto perfeito (recursive backtracker) a partir da entrada.
  const entry: Cell = { x: 0, y: rng.int(0, H - 1) };
  const visited = new Set<string>([`${entry.x},${entry.y}`]);
  const carved = new Set<string>();
  const stack: Cell[] = [entry];
  while (stack.length > 0) {
    const cur = stack[stack.length - 1]!;
    const options = shuffled(
      DIRS.map((d) => ({ x: cur.x + d.x, y: cur.y + d.y })).filter(
        (n) => n.x >= 0 && n.y >= 0 && n.x < W && n.y < H && !visited.has(`${n.x},${n.y}`),
      ),
      rng,
    );
    const next = options[0];
    if (!next) {
      stack.pop();
      continue;
    }
    carved.add(edgeKey(cur, next));
    visited.add(`${next.x},${next.y}`);
    stack.push(next);
  }

  // BFS da entrada: cup = célula mais distante; caminho = pais BFS.
  const dist = new Map<string, number>();
  const parent = new Map<string, Cell>();
  const key = (c: Cell) => `${c.x},${c.y}`;
  dist.set(key(entry), 0);
  const queue: Cell[] = [entry];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of DIRS) {
      const n = { x: cur.x + d.x, y: cur.y + d.y };
      if (n.x < 0 || n.y < 0 || n.x >= W || n.y >= H) continue;
      if (!carved.has(edgeKey(cur, n))) continue;
      if (dist.has(key(n))) continue;
      dist.set(key(n), dist.get(key(cur))! + 1);
      parent.set(key(n), cur);
      queue.push(n);
    }
  }
  let maxDist = -1;
  const farCells: Cell[] = [];
  for (const [k, d] of dist) {
    if (d > maxDist) {
      maxDist = d;
      farCells.length = 0;
      const [x, y] = k.split(',').map(Number);
      farCells.push({ x: x!, y: y! });
    } else if (d === maxDist) {
      const [x, y] = k.split(',').map(Number);
      farCells.push({ x: x!, y: y! });
    }
  }
  const cupCell = farCells.length > 0 ? rng.pick(farCells) : entry;

  const path: Cell[] = [];
  let cursor: Cell | undefined = cupCell;
  while (cursor) {
    path.push(cursor);
    if (cursor.x === entry.x && cursor.y === entry.y) break;
    cursor = parent.get(key(cursor));
  }
  path.reverse();

  // Paredes: perímetro + bordas não escavadas entre células vizinhas.
  const bounds: Rect = { minX: 0, maxX: W * CELL, minZ: 0, maxZ: H * CELL };
  const walls: Hole['walls'] = [
    { a: { x: 0, z: 0 }, b: { x: bounds.maxX, z: 0 } },
    { a: { x: bounds.maxX, z: 0 }, b: { x: bounds.maxX, z: bounds.maxZ } },
    { a: { x: bounds.maxX, z: bounds.maxZ }, b: { x: 0, z: bounds.maxZ } },
    { a: { x: 0, z: bounds.maxZ }, b: { x: 0, z: 0 } },
  ];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = { x, y };
      // Parede leste (para x+1) e sul (para y+1) quando não escavada.
      if (x + 1 < W && !carved.has(edgeKey(c, { x: x + 1, y }))) {
        walls.push({
          a: { x: (x + 1) * CELL, z: y * CELL },
          b: { x: (x + 1) * CELL, z: (y + 1) * CELL },
        });
      }
      if (y + 1 < H && !carved.has(edgeKey(c, { x, y: y + 1 }))) {
        walls.push({
          a: { x: x * CELL, z: (y + 1) * CELL },
          b: { x: (x + 1) * CELL, z: (y + 1) * CELL },
        });
      }
    }
  }

  const hole: Hole = {
    bounds,
    tee: cellCenter(entry),
    cup: { pos: cellCenter(cupCell), radius: 0.45, captureSpeed: 5 },
    walls,
    bumpers: [],
    fans: [],
    surfaces: [],
    heights: [],
    sweepers: [],
  };

  // Par: nº de trechos retos do caminho.
  let segments = 0;
  let prevDir = '';
  for (let i = 1; i < path.length; i++) {
    const d = `${path[i]!.x - path[i - 1]!.x},${path[i]!.y - path[i - 1]!.y}`;
    if (d !== prevDir) segments++;
    prevDir = d;
  }
  const pathLength = Math.max(0, path.length - 1) * CELL;
  const par = Math.max(2, Math.min(9, Math.ceil(pathLength / 34) + Math.floor(segments / 8)));

  // Armadilhas sobre células do caminho (exclui tee, a célula seguinte e o cup).
  const trapTypes: TrapKind[] = [];
  const usedCells = new Set<string>();
  const candidates = shuffled(
    path.filter((_, i) => i >= 2 && i < path.length - 1),
    rng,
  );
  const pool = shuffled(trapPoolForIndex(holeIndex), rng);
  const want = Math.min(trapCountForIndex(holeIndex), candidates.length);

  const addSurfaceTrap = (cell: Cell, surface: SurfaceZone['surface'], inset: number) => {
    hole.surfaces.push({ rect: cellRect(cell, inset), surface });
    usedCells.add(key(cell));
  };

  let placed = 0;
  let poolIdx = 0;
  let guard = 0;
  while (placed < want && guard++ < 50) {
    const kind = pool[poolIdx % pool.length]!;
    poolIdx++;
    let effectiveKind: TrapKind = kind;
    const cell = candidates.find((c) => !usedCells.has(key(c)));
    if (!cell) break;
    const pathIdx = path.indexOf(cell);
    const nextCell = path[pathIdx + 1];

    switch (kind) {
      case 'sand':
        addSurfaceTrap(cell, 'sand', 0.6);
        break;
      case 'ice':
        addSurfaceTrap(cell, 'ice', 0.6);
        break;
      case 'water':
        addSurfaceTrap(cell, 'water', 1.1);
        break;
      case 'fan': {
        const dirToNext = {
          x: nextCell ? nextCell.x - cell.x : 1,
          z: nextCell ? nextCell.y - cell.y : 0,
        };
        const sign = rng.chance(0.5) ? 1 : -1;
        hole.fans.push({
          rect: cellRect(cell, 0.2),
          dir: { x: -dirToNext.z * sign, z: dirToNext.x * sign },
          force: 11,
        });
        usedCells.add(key(cell));
        break;
      }
      case 'bumper': {
        const center = cellCenter(cell);
        hole.bumpers.push({
          pos: {
            x: center.x + rng.range(-0.8, 0.8),
            z: center.z + rng.range(-0.8, 0.8),
          },
          radius: 0.55,
          power: 9,
        });
        usedCells.add(key(cell));
        break;
      }
      case 'sweeper': {
        hole.sweepers.push({
          center: cellCenter(cell),
          length: 1.7,
          angle0: rng.range(0, Math.PI * 2),
          angularSpeed: rng.pick([-1, 1]) * rng.range(0.7, 1.1),
        });
        usedCells.add(key(cell));
        break;
      }
      case 'ramp': {
        // Procura 3 células consecutivas em linha reta a partir desta.
        // Exclui a célula do cup (i+2 < última) e exige corredor reto puro:
        // nenhuma das 3 células pode ter saída lateral escavada, senão o
        // degrau de altura aparece na lateral (contrato registrado p/ M5).
        const hasSideExit = (cell: Cell, dir: Cell): boolean => {
          const perps: Cell[] =
            dir.x !== 0
              ? [{ x: cell.x, y: cell.y - 1 }, { x: cell.x, y: cell.y + 1 }]
              : [{ x: cell.x - 1, y: cell.y }, { x: cell.x + 1, y: cell.y }];
          return perps.some(
            (n) =>
              n.x >= 0 && n.y >= 0 && n.x < W && n.y < H && carved.has(edgeKey(cell, n)),
          );
        };
        let runStart = -1;
        for (let i = pathIdx; i + 2 < path.length - 1; i++) {
          const a = path[i]!;
          const b = path[i + 1]!;
          const c = path[i + 2]!;
          const straight =
            (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);
          if (!straight) continue;
          if (usedCells.has(key(a)) || usedCells.has(key(b)) || usedCells.has(key(c))) continue;
          const dirCell = { x: b.x - a.x, y: b.y - a.y };
          if (hasSideExit(a, dirCell) || hasSideExit(b, dirCell) || hasSideExit(c, dirCell)) {
            continue;
          }
          runStart = i;
          break;
        }
        if (runStart < 0) {
          // Sem reta de 3 células: degrada para areia (registra o tipo real).
          addSurfaceTrap(cell, 'sand', 0.6);
          effectiveKind = 'sand';
          break;
        }
        const a = path[runStart]!;
        const b = path[runStart + 1]!;
        const c = path[runStart + 2]!;
        const dir = { x: b.x - a.x, z: b.y - a.y };
        const rise = 1.0;
        const g = rise / CELL;
        hole.heights.push(
          // Sobe (a), platô (b), desce (c).
          {
            rect: cellRect(a, 0),
            height0: dir.x < 0 || dir.z < 0 ? rise : 0,
            gradX: dir.x * g,
            gradZ: dir.z * g,
          },
          { rect: cellRect(b, 0), height0: rise, gradX: 0, gradZ: 0 },
          {
            rect: cellRect(c, 0),
            height0: dir.x < 0 || dir.z < 0 ? 0 : rise,
            gradX: -dir.x * g,
            gradZ: -dir.z * g,
          },
        );
        usedCells.add(key(a));
        usedCells.add(key(b));
        usedCells.add(key(c));
        break;
      }
    }
    trapTypes.push(effectiveKind);
    placed++;
  }

  // Validação final: sem caminho com as armadilhas, regenera sem elas
  // (mesmo labirinto — corredores de 4u sempre passam).
  if (!validateHolePath(hole)) {
    hole.bumpers.length = 0;
    hole.fans.length = 0;
    hole.surfaces.length = 0;
    hole.heights.length = 0;
    hole.sweepers.length = 0;
    trapTypes.length = 0;
  }

  return { hole, par, trapTypes };
}
