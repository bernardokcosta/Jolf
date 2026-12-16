import {
  type Hole,
  type HoleArchetype,
  type HoleTheme,
  type Rect,
  type SurfaceKind,
  type WallSegment,
} from './hole.js';
import type { TrapKind } from './generator.js';
import type { Point2 } from './types.js';

export const COURSE_CELL = 4;

export interface CourseBlueprint {
  id: number;
  name: string;
  theme: HoleTheme;
  archetype: HoleArchetype;
  par: number;
  /** Grade ASCII: '#' = pista, 'T' = tee, 'C' = buraco, '.' = vazio. */
  grid: readonly string[];
  /** Chanfros 45° em quinas de células: [cx, cy, corner]. */
  chamfers?: readonly [number, number, 'NW' | 'NE' | 'SW' | 'SE'][];
  /** Paredes internas (em coordenadas de célula). */
  walls?: readonly [number, number, number, number][];
  /** Paredes neon super-elásticas (restitution 1.15, em coordenadas de célula). */
  superWalls?: readonly [number, number, number, number][];
  /** Bumpers [bx, bz, radius?] em coordenadas de célula. */
  bumpers?: readonly [number, number, number?][];
  /** Zonas de superfície [cx, cy, surface, inset?]. */
  surfaces?: readonly [number, number, Exclude<SurfaceKind, 'grass' | 'grassAlt'>, number?][];
  /** Ventiladores [cx, cy, dirX, dirZ, force?]. */
  fans?: readonly [number, number, number, number, number?][];
  /** Varredores [cx, cy, length?, angularSpeed?, blades?]. */
  sweepers?: readonly [number, number, number?, number?, (1 | 2 | 4)?][];
  /** Rampas de 3 células em linha reta: [startX, startY, dirX, dirY, rise?]. */
  ramps?: readonly [number, number, 1 | -1 | 0, 1 | -1 | 0, number?][];
  /** Faixas turbo [cx, cy, dirX, dirZ, speed?]. */
  boosts?: readonly [number, number, number, number, number?][];
  /** Portais pareados [ax, az, bx, bz, colorHex?] em coordenadas de célula. */
  portals?: readonly [number, number, number, number, number?][];
  /** Portões deslizantes [cx, cz, halfLenCells, angleRad, axisXCells, axisZCells, speed?, phase?]. */
  movingWalls?: readonly [number, number, number, number, number, number, number?, number?][];
  /** Campos magnéticos / poços gravitacionais [cx, cz, radius, strength] (>0 atrai, <0 repele). */
  magnets?: readonly [number, number, number, number][];
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function cellRect(x: number, y: number, inset = 0): Rect {
  return {
    minX: x * COURSE_CELL + inset,
    maxX: (x + 1) * COURSE_CELL - inset,
    minZ: y * COURSE_CELL + inset,
    maxZ: (y + 1) * COURSE_CELL - inset,
  };
}

export function buildBlueprintHole(bp: CourseBlueprint): {
  hole: Hole;
  par: number;
  trapTypes: TrapKind[];
} {
  const active = new Set<string>();
  const cells: { x: number; y: number }[] = [];
  let tee: Point2 = { x: 2, z: 2 };
  let cupPos: Point2 = { x: 6, z: 2 };

  for (let y = 0; y < bp.grid.length; y++) {
    const row = bp.grid[y]!;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ' || !ch) continue;
      active.add(cellKey(x, y));
      cells.push({ x, y });
      if (ch === 'T') {
        tee = { x: (x + 0.5) * COURSE_CELL, z: (y + 0.5) * COURSE_CELL };
      } else if (ch === 'C') {
        cupPos = { x: (x + 0.5) * COURSE_CELL, z: (y + 0.5) * COURSE_CELL };
      }
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of cells) {
    minX = Math.min(minX, c.x * COURSE_CELL);
    maxX = Math.max(maxX, (c.x + 1) * COURSE_CELL);
    minZ = Math.min(minZ, c.y * COURSE_CELL);
    maxZ = Math.max(maxZ, (c.y + 1) * COURSE_CELL);
  }

  const walls: WallSegment[] = [];
  for (const c of cells) {
    const x0 = c.x * COURSE_CELL;
    const x1 = (c.x + 1) * COURSE_CELL;
    const z0 = c.y * COURSE_CELL;
    const z1 = (c.y + 1) * COURSE_CELL;
    if (!active.has(cellKey(c.x, c.y - 1))) walls.push({ a: { x: x0, z: z0 }, b: { x: x1, z: z0 } });
    if (!active.has(cellKey(c.x, c.y + 1))) walls.push({ a: { x: x0, z: z1 }, b: { x: x1, z: z1 } });
    if (!active.has(cellKey(c.x - 1, c.y))) walls.push({ a: { x: x0, z: z0 }, b: { x: x0, z: z1 } });
    if (!active.has(cellKey(c.x + 1, c.y))) walls.push({ a: { x: x1, z: z0 }, b: { x: x1, z: z1 } });
  }

  const C_CUT = 1.4;
  for (const [cx, cy, corner] of bp.chamfers ?? []) {
    const x0 = cx * COURSE_CELL;
    const x1 = (cx + 1) * COURSE_CELL;
    const z0 = cy * COURSE_CELL;
    const z1 = (cy + 1) * COURSE_CELL;
    if (corner === 'NW') {
      walls.push({ a: { x: x0, z: z0 + C_CUT }, b: { x: x0 + C_CUT, z: z0 }, restitution: 0.88 });
    } else if (corner === 'NE') {
      walls.push({ a: { x: x1 - C_CUT, z: z0 }, b: { x: x1, z: z0 + C_CUT }, restitution: 0.88 });
    } else if (corner === 'SW') {
      walls.push({ a: { x: x0, z: z1 - C_CUT }, b: { x: x0 + C_CUT, z: z1 }, restitution: 0.88 });
    } else if (corner === 'SE') {
      walls.push({ a: { x: x1 - C_CUT, z: z1 }, b: { x: x1, z: z1 - C_CUT }, restitution: 0.88 });
    }
  }

  for (const [ax, az, bx, bz] of bp.walls ?? []) {
    walls.push({
      a: { x: ax * COURSE_CELL, z: az * COURSE_CELL },
      b: { x: bx * COURSE_CELL, z: bz * COURSE_CELL },
      restitution: 0.84,
    });
  }

  for (const [ax, az, bx, bz] of bp.superWalls ?? []) {
    walls.push({
      a: { x: ax * COURSE_CELL, z: az * COURSE_CELL },
      b: { x: bx * COURSE_CELL, z: bz * COURSE_CELL },
      restitution: 1.15,
    });
  }

  const hole: Hole = {
    bounds: { minX, maxX, minZ, maxZ },
    name: bp.name,
    courseId: bp.id,
    theme: bp.theme,
    archetype: bp.archetype,
    floorRects: cells.map((c) => cellRect(c.x, c.y, 0)),
    tee,
    cup: { pos: cupPos, radius: 0.48, captureSpeed: 6.4 },
    walls,
    bumpers: [],
    fans: [],
    surfaces: [],
    heights: [],
    sweepers: [],
    boosts: [],
    portals: [],
    movingWalls: [],
    magnets: [],
  };

  const trapTypes: TrapKind[] = [];

  for (const [bx, bz, radius] of bp.bumpers ?? []) {
    hole.bumpers.push({
      pos: { x: bx * COURSE_CELL, z: bz * COURSE_CELL },
      radius: radius ?? 0.55,
      power: 9.5,
    });
    trapTypes.push('bumper');
  }

  for (const [cx, cy, surface, inset] of bp.surfaces ?? []) {
    const defaultInset = surface === 'water' ? 1.15 : 0.45;
    hole.surfaces.push({
      rect: cellRect(cx, cy, inset ?? defaultInset),
      surface,
    });
    trapTypes.push(surface);
  }

  for (const [cx, cy, dx, dz, force] of bp.fans ?? []) {
    const len = Math.hypot(dx, dz) || 1;
    hole.fans.push({
      rect: cellRect(cx, cy, 0.2),
      dir: { x: dx / len, z: dz / len },
      force: force ?? 10,
    });
    trapTypes.push('fan');
  }

  for (const [cx, cy, length, speed, blades] of bp.sweepers ?? []) {
    hole.sweepers.push({
      center: { x: (cx + 0.5) * COURSE_CELL, z: (cy + 0.5) * COURSE_CELL },
      length: length ?? 1.65,
      angle0: (bp.id * 0.9) % (Math.PI * 2),
      angularSpeed: speed ?? (bp.id % 2 === 0 ? 0.95 : -0.95),
      ...(blades ? { blades } : {}),
    });
    trapTypes.push('sweeper');
  }

  for (const [sx, sy, dx, dy, riseIn] of bp.ramps ?? []) {
    const rise = riseIn ?? 0.95;
    const g = rise / COURSE_CELL;
    const a = { x: sx, y: sy };
    const b = { x: sx + dx, y: sy + dy };
    const c = { x: sx + dx * 2, y: sy + dy * 2 };
    hole.heights.push(
      {
        rect: cellRect(a.x, a.y, 0),
        height0: dx < 0 || dy < 0 ? rise : 0,
        gradX: dx * g,
        gradZ: dy * g,
      },
      { rect: cellRect(b.x, b.y, 0), height0: rise, gradX: 0, gradZ: 0 },
      {
        rect: cellRect(c.x, c.y, 0),
        height0: dx < 0 || dy < 0 ? 0 : rise,
        gradX: -dx * g,
        gradZ: -dy * g,
      },
    );
    trapTypes.push('ramp');
  }

  for (const [cx, cy, dx, dz, speed] of bp.boosts ?? []) {
    const len = Math.hypot(dx, dz) || 1;
    hole.boosts!.push({
      rect: cellRect(cx, cy, 0.35),
      dir: { x: dx / len, z: dz / len },
      speed: speed ?? 15.5,
    });
    trapTypes.push('boost');
  }

  const PORTAL_COLORS = [0x00e5ff, 0xff40ff, 0xffe600];
  (bp.portals ?? []).forEach(([ax, az, bx, bz, color], idx) => {
    hole.portals!.push({
      a: { x: ax * COURSE_CELL, z: az * COURSE_CELL },
      b: { x: bx * COURSE_CELL, z: bz * COURSE_CELL },
      radius: 0.68,
      color: color ?? PORTAL_COLORS[idx % PORTAL_COLORS.length],
    });
    trapTypes.push('portal');
  });

  for (const [cx, cz, halfLen, angle, axisX, axisZ, speed, phase] of bp.movingWalls ?? []) {
    hole.movingWalls!.push({
      center: { x: cx * COURSE_CELL, z: cz * COURSE_CELL },
      halfLength: halfLen * COURSE_CELL,
      angle,
      axis: { x: axisX * COURSE_CELL, z: axisZ * COURSE_CELL },
      speed: speed ?? 1.4,
      phase: phase ?? 0,
    });
    trapTypes.push('movingWall');
  }

  for (const [mx, mz, radius, strength] of bp.magnets ?? []) {
    hole.magnets!.push({
      pos: { x: mx * COURSE_CELL, z: mz * COURSE_CELL },
      radius,
      strength,
    });
    trapTypes.push('magnet');
  }

  return { hole, par: bp.par, trapTypes };
}

/**
 * 100 fases artesanais complexas e únicas organizadas em 10 séries:
 * 1-10: Clássicos Turbinados & Tabelas 45°
 * 11-20: Pinball & Paredes Neon Elásticas
 * 21-30: Arquipélagos & Pontes sobre o Lago
 * 31-40: Portais & Dimensões (ilhas desconectadas e teletransportes!)
 * 41-50: Bifurcações Risco vs. Recompensa
 * 51-60: Rampas, Montanhas-Russas & Turbo
 * 61-70: Pistas de Gelo, Drift & Goleiros Móveis
 * 71-80: Relojoaria (Moinhos, Portões Deslizantes & Ventos)
 * 81-90: Dunas, Oásis & Arenas Táticas
 * 91-100: Grandes Finais Multi-Mecânica
 */
export const COURSES_100: readonly CourseBlueprint[] = [
  // =========================================================================
  // SÉRIE 1 (1–10): CLÁSSICOS TURBINADOS & TABELAS 45°
  // =========================================================================
  {
    id: 1,
    name: 'Arrancada do Vale',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 3,
    grid: ['T#####.', '....##.', '...###.', '...#C#.'],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE'], [3, 2, 'NW']],
    boosts: [[1, 0, 1, 0, 14.5]],
    bumpers: [[4.5, 1.5, 0.45]],
    surfaces: [[3, 2, 'sand', 0.65]],
    magnets: [[5.2, 1.5, 2.2, 8.5]],
  },
  {
    id: 2,
    name: 'Dupla Tabela Solar',
    theme: 'sunset',
    archetype: 'dogleg',
    par: 3,
    grid: ['T###....', '..##....', '..####..', '....###C'],
    chamfers: [[3, 0, 'NE'], [2, 2, 'SW'], [5, 2, 'NE'], [4, 3, 'SW']],
    superWalls: [[3.2, 0.2, 3.8, 0.8], [5.2, 2.2, 5.8, 2.8]],
    bumpers: [[4.0, 2.5, 0.48], [6.2, 3.5, 0.44]],
    boosts: [[1, 0, 1, 0, 13.5]],
    surfaces: [[3, 2, 'sand', 0.7]],
  },
  {
    id: 3,
    name: 'Ferradura do Moinho',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 4,
    grid: ['T#####', '.#...#', '.#..##', 'C#####'],
    chamfers: [[5, 0, 'NE'], [5, 3, 'SE']],
    boosts: [[2, 0, 1, 0, 14.5], [3, 3, -1, 0, 14]],
    movingWalls: [[5.5, 1.5, 0.22, 0, 0.2, 0, 1.45, 0]],
    sweepers: [[4, 2, 1.35, 1.0, 2]],
    portals: [[1.5, 2.5, 4.5, 0.5, 0x00e5ff]],
  },
  {
    id: 4,
    name: 'Espiral Esmeralda',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 4,
    grid: ['T#####', '.....#', '.C##.#', '...#.#', '..####'],
    chamfers: [[5, 0, 'NE'], [5, 4, 'SE'], [2, 4, 'SW'], [3, 2, 'NE']],
    surfaces: [[3, 0, 'ice', 0.3], [4, 4, 'sand', 0.65]],
    bumpers: [[4.5, 4.5, 0.48], [5.5, 2.5, 0.44]],
    fans: [[5, 1, 0, 1, 9.5]],
    magnets: [[3.5, 3.2, 2.3, 9.0]],
  },
  {
    id: 5,
    name: 'Escadaria Doce',
    theme: 'candy',
    archetype: 'dogleg',
    par: 4,
    grid: ['T##.....', '..##....', '...##...', '....##..', '.....##C'],
    chamfers: [[2, 0, 'NE'], [2, 1, 'SW'], [3, 1, 'NE'], [3, 2, 'SW'], [4, 2, 'NE'], [4, 3, 'SW'], [5, 3, 'NE'], [5, 4, 'SW']],
    boosts: [[1, 0, 1, 0, 14], [3, 2, 1, 0, 14]],
    superWalls: [[2.9, 0.15, 2.9, 0.85], [4.9, 2.15, 4.9, 2.85]],
    bumpers: [[3.5, 1.5, 0.42], [5.5, 3.5, 0.42]],
    surfaces: [[6, 4, 'sand', 0.85]],
  },
  {
    id: 6,
    name: 'Curva da Torre Neon',
    theme: 'night',
    archetype: 'dogleg',
    par: 4,
    grid: ['....##C', '....##.', 'T####..', '..#....', '..###..'],
    chamfers: [[4, 2, 'SE'], [4, 0, 'NW']],
    superWalls: [[4.1, 2.85, 4.85, 2.1]],
    movingWalls: [[4.5, 1.5, 0.24, 0, 0.24, 0, 1.6, 0.5]],
    boosts: [[1, 2, 1, 0, 14.5]],
    portals: [[4.5, 4.5, 5.5, 1.5, 0xff40ff]],
    magnets: [[2.5, 3.5, 2.2, 8.5]],
  },
  {
    id: 7,
    name: 'Zigue-Zague do Cânion',
    theme: 'desert',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####...', '...##...', '..###...', '..##....', '..####C.'],
    chamfers: [[4, 0, 'NE'], [4, 2, 'SE'], [2, 2, 'NW'], [2, 4, 'SW']],
    surfaces: [[3, 0, 'sand', 0.65], [4, 4, 'sand', 0.65]],
    fans: [[3, 2, -1, 0, 10]],
    bumpers: [[3.5, 1.5, 0.46], [3.2, 4.5, 0.48]],
    boosts: [[1, 0, 1, 0, 13.5]],
  },
  {
    id: 8,
    name: 'Pista do Pêndulo',
    theme: 'sunset',
    archetype: 'dogleg',
    par: 4,
    grid: ['T######', '.....##', '...C###'],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    movingWalls: [
      [2.5, 0.5, 0.22, Math.PI / 2, 0, 0.2, 1.55, 0],
      [4.5, 0.5, 0.22, Math.PI / 2, 0, 0.2, 1.55, Math.PI],
    ],
    boosts: [[3, 0, 1, 0, 14.5]],
    superWalls: [[6.85, 0.35, 6.3, 1.1]],
    bumpers: [[5.5, 1.5, 0.45]],
    surfaces: [[5, 2, 'sand', 0.65]],
  },
  {
    id: 9,
    name: 'Curva Invertida Polar',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 4,
    grid: ['..####C', '..##...', '..##...', 'T###...'],
    chamfers: [[3, 3, 'SE'], [2, 0, 'NW']],
    boosts: [[2, 2, 0, -1, 14.5]],
    surfaces: [[3, 0, 'ice', 0.28], [4, 0, 'ice', 0.28], [5, 0, 'sand', 0.65]],
    movingWalls: [[4.5, 0.5, 0.22, Math.PI / 2, 0, 0.2, 1.5, 0]],
    bumpers: [[3.4, 1.5, 0.46]],
  },
  {
    id: 10,
    name: 'S de Gala',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####....', '...##....', '...#####.', '......##.', '.....C##.'],
    chamfers: [[4, 0, 'NE'], [3, 2, 'SW'], [7, 2, 'NE'], [7, 4, 'SE']],
    boosts: [[2, 0, 1, 0, 14]],
    sweepers: [[5, 2, 1.5, 1.0, 2]],
    surfaces: [[6, 2, 'sand', 0.7]],
    magnets: [[6.5, 3.5, 2.2, -9.0]],
  },

  // =========================================================================
  // SÉRIE 2 (11–20): PINBALL & PAREDES NEON ELÁSTICAS
  // =========================================================================
  {
    id: 11,
    name: 'Fliperama Neon',
    theme: 'night',
    archetype: 'pinball',
    par: 3,
    grid: ['T#####', '######', '#####C'],
    chamfers: [[5, 0, 'NE'], [0, 2, 'SW']],
    superWalls: [[1.6, 0.3, 2.4, 1.1], [3.6, 2.7, 4.4, 1.9]],
    bumpers: [[3.0, 1.5, 0.58], [1.8, 2.2, 0.48], [4.2, 0.8, 0.48]],
    magnets: [[3.0, 0.65, 2.5, 9.5], [3.0, 2.35, 2.5, -9.5]],
  },
  {
    id: 12,
    name: 'Lançador de Pinball',
    theme: 'candy',
    archetype: 'pinball',
    par: 3,
    grid: ['T#####', '######', '####C.'],
    boosts: [[1, 0, 1, 0, 16]],
    superWalls: [[5.8, 0.2, 5.1, 1.2], [5.8, 2.5, 5.0, 1.7], [1.8, 2.6, 2.6, 1.9]],
    bumpers: [[2.6, 1.5, 0.52], [3.9, 0.8, 0.48], [3.9, 2.2, 0.48]],
    movingWalls: [[3.2, 2.6, 0.32, 0, 0.35, 0, 1.7, 0]],
  },
  {
    id: 13,
    name: 'Câmara de Ricochete',
    theme: 'night',
    archetype: 'pinball',
    par: 3,
    grid: ['.####.', 'T####C', '.####.'],
    chamfers: [[1, 0, 'NW'], [4, 0, 'NE'], [1, 2, 'SW'], [4, 2, 'SE']],
    superWalls: [[2.1, 0.5, 2.9, 1.05], [2.1, 2.5, 2.9, 1.95], [3.9, 0.5, 3.1, 1.05]],
    bumpers: [[3.7, 1.5, 0.55], [2.0, 1.5, 0.45]],
    magnets: [[3.0, 2.4, 2.3, 9.0]],
  },
  {
    id: 14,
    name: 'Boliche Galáctico',
    theme: 'night',
    archetype: 'pinball',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    boosts: [[1, 1, 1, 0, 15.5]],
    bumpers: [
      [2.5, 1.5, 0.4],
      [3.1, 1.1, 0.4],
      [3.1, 1.9, 0.4],
      [3.7, 0.7, 0.4],
      [3.7, 2.3, 0.4],
    ],
    superWalls: [[1.4, 0.2, 2.2, 0.6], [1.4, 2.8, 2.2, 2.4]],
    magnets: [[2.5, 0.45, 2.3, 9.5], [2.5, 2.55, 2.3, 9.5]],
  },
  {
    id: 15,
    name: 'Estilingue Duplo',
    theme: 'sunset',
    archetype: 'pinball',
    par: 4,
    grid: ['T######', '######.', '.#####C'],
    superWalls: [[2.2, 0.0, 2.8, 1.0], [4.5, 3.0, 5.1, 2.0]],
    bumpers: [[3.5, 1.5, 0.58], [1.6, 1.7, 0.46], [5.4, 1.2, 0.46]],
    movingWalls: [[3.5, 0.5, 0.26, 0, 0.35, 0, 1.55, 0]],
    portals: [[1.5, 2.5, 5.5, 0.5, 0xffe600]],
  },
  {
    id: 16,
    name: 'Corredor Elástico',
    theme: 'candy',
    archetype: 'pinball',
    par: 4,
    grid: ['T######', '.....##', 'C######'],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    superWalls: [[6.8, 0.4, 6.2, 1.5], [5.1, 1.1, 5.1, 1.9]],
    bumpers: [[2.2, 0.5, 0.46], [4.2, 0.5, 0.46], [4.2, 2.5, 0.46], [2.2, 2.5, 0.46]],
    boosts: [[3, 0, 1, 0, 15], [3, 2, -1, 0, 14]],
    fans: [[6, 1, 0, 1, 10]],
  },
  {
    id: 17,
    name: 'Colmeia de Bumpers',
    theme: 'sunset',
    archetype: 'pinball',
    par: 4,
    grid: ['.#####.', 'T#####C', '.#####.'],
    bumpers: [
      [2.0, 1.0, 0.44],
      [2.0, 2.0, 0.44],
      [3.3, 1.5, 0.52],
      [4.5, 1.0, 0.44],
      [4.5, 2.0, 0.44],
    ],
    superWalls: [[3.1, 0.2, 3.9, 0.2], [3.1, 2.8, 3.9, 2.8]],
    magnets: [[3.3, 1.5, 2.8, -10.5]],
    boosts: [[1, 0, 1, 0, 13.5], [1, 2, 1, 0, 13.5]],
  },
  {
    id: 18,
    name: 'Triângulo Turbo',
    theme: 'glacier',
    archetype: 'pinball',
    par: 3,
    grid: ['..###.', '.####.', 'T####C', '.####.', '..###.'],
    boosts: [[1, 2, 1, 0, 15]],
    bumpers: [[3.0, 2.5, 0.52], [3.8, 1.6, 0.46], [3.8, 3.4, 0.46]],
    surfaces: [[2, 2, 'ice', 0.25], [3, 1, 'ice', 0.3], [3, 3, 'ice', 0.3]],
    superWalls: [[2.2, 0.4, 3.2, 0.4], [2.2, 4.6, 3.2, 4.6]],
    movingWalls: [[4.3, 2.5, 0.3, Math.PI / 2, 0, 0.45, 1.6, 0]],
  },
  {
    id: 19,
    name: 'Salão dos Rebotes',
    theme: 'candy',
    archetype: 'pinball',
    par: 4,
    grid: ['T######', '#######', '######C'],
    walls: [[2.2, 0.0, 2.2, 1.5], [4.6, 3.0, 4.6, 1.5]],
    superWalls: [[3.0, 2.2, 3.8, 2.8], [3.0, 0.8, 3.8, 0.2]],
    bumpers: [[3.4, 1.5, 0.52], [5.8, 0.8, 0.46], [1.2, 2.2, 0.46]],
    magnets: [[3.4, 1.5, 2.6, 9.0]],
    boosts: [[2, 2, 1, 0, 14]],
  },
  {
    id: 20,
    name: 'Grande Arcade',
    theme: 'night',
    archetype: 'pinball',
    par: 4,
    grid: ['T#######', '########', '#######C'],
    superWalls: [[2.0, 0.4, 2.8, 1.1], [5.2, 2.6, 6.0, 1.9]],
    bumpers: [[1.6, 2.1, 0.48], [3.8, 1.5, 0.56], [6.2, 0.9, 0.48], [4.0, 0.6, 0.42], [4.0, 2.4, 0.42]],
    boosts: [[1, 0, 1, 0, 15.5]],
    sweepers: [[5, 1, 1.4, -1.0, 2]],
    portals: [[1.5, 2.5, 6.5, 0.5, 0x00e5ff]],
  },

  // =========================================================================
  // SÉRIE 3 (21–30): ARQUIPÉLAGOS & PONTES SOBRE O LAGO
  // =========================================================================
  {
    id: 21,
    name: 'Ponte do Lago Azul',
    theme: 'meadow',
    archetype: 'island',
    par: 3,
    grid: ['###..###', 'T######C', '###..###'],
    boosts: [[2, 1, 1, 0, 14.5]],
    movingWalls: [[4.5, 1.5, 0.25, Math.PI / 2, 0, 0.26, 1.5, 0]],
    surfaces: [[6, 0, 'sand', 0.55], [6, 2, 'sand', 0.55]],
    portals: [[1.5, 0.5, 6.5, 2.5, 0x00e5ff]],
    bumpers: [[6.2, 1.5, 0.44]],
  },
  {
    id: 22,
    name: 'Pontes Gêmeas',
    theme: 'sunset',
    archetype: 'island',
    par: 3,
    grid: ['#######', 'T#...#C', '#######'],
    boosts: [[2, 0, 1, 0, 15]],
    movingWalls: [[4.2, 0.5, 0.24, Math.PI / 2, 0, 0.24, 1.7, 0]],
    surfaces: [[3, 2, 'sand', 0.6], [4, 0, 'ice', 0.3]],
    bumpers: [[3.5, 2.5, 0.46]],
    magnets: [[2.5, 2.5, 2.3, 8.5]],
  },
  {
    id: 23,
    name: 'Arquipélago em Escada',
    theme: 'glacier',
    archetype: 'island',
    par: 4,
    grid: ['T##.....', '####....', '..#####.', '.....##C'],
    chamfers: [[3, 1, 'NE'], [2, 2, 'SW'], [6, 2, 'NE']],
    boosts: [[1, 1, 1, 0, 14]],
    surfaces: [[4, 2, 'ice', 0.28], [5, 2, 'ice', 0.28]],
    movingWalls: [[4.5, 2.5, 0.24, Math.PI / 2, 0, 0.24, 1.6, 0]],
    bumpers: [[3.2, 2.5, 0.44]],
  },
  {
    id: 24,
    name: 'Ponte Levadiça',
    theme: 'meadow',
    archetype: 'island',
    par: 4,
    grid: ['##..##..##', 'T########C', '##..##..##'],
    movingWalls: [
      [3.0, 1.5, 0.25, Math.PI / 2, 0, 0.25, 1.45, 0],
      [7.0, 1.5, 0.25, Math.PI / 2, 0, 0.25, 1.45, Math.PI],
    ],
    bumpers: [[5.0, 1.5, 0.48]],
    boosts: [[1, 1, 1, 0, 14.5]],
    fans: [[5, 0, 0, 1, 9.5], [5, 2, 0, -1, 9.5]],
  },
  {
    id: 25,
    name: 'Baía dos Ventos',
    theme: 'glacier',
    archetype: 'island',
    par: 4,
    grid: ['###..##.', 'T######.', '.##..##C', '.....###'],
    fans: [[2, 1, 0, 1, 9.5], [3, 1, 0, -1, 9.5], [4, 1, 1, 0, 10]],
    chamfers: [[6, 0, 'NE'], [7, 3, 'SE']],
    surfaces: [[5, 1, 'ice', 0.28], [6, 1, 'ice', 0.28]],
    bumpers: [[6.2, 2.5, 0.46]],
  },
  {
    id: 26,
    name: 'Ilha do Farol Neon',
    theme: 'night',
    archetype: 'island',
    par: 4,
    grid: ['##...###', 'T######C', '##...###'],
    boosts: [[2, 1, 1, 0, 15.5]],
    sweepers: [[4, 1, 1.55, 1.1, 2]],
    bumpers: [[6.4, 0.8, 0.44], [6.4, 2.2, 0.44]],
    superWalls: [[5.5, 0.2, 6.2, 0.6], [5.5, 2.8, 6.2, 2.4]],
    magnets: [[6.4, 1.5, 2.4, -9.5]],
  },
  {
    id: 27,
    name: 'Lagoa em U',
    theme: 'desert',
    archetype: 'island',
    par: 4,
    grid: ['T##...##', '##....#C', '.######.'],
    chamfers: [[1, 2, 'SW'], [6, 2, 'SE']],
    boosts: [[2, 2, 1, 0, 15]],
    surfaces: [[4, 2, 'sand', 0.6]],
    movingWalls: [[5.5, 2.5, 0.24, Math.PI / 2, 0, 0.24, 1.55, 0]],
    portals: [[2.5, 0.5, 6.5, 0.5, 0xffe600]],
    bumpers: [[3.5, 2.5, 0.44]],
  },
  {
    id: 28,
    name: 'Três Ilhas Doces',
    theme: 'candy',
    archetype: 'island',
    par: 4,
    grid: ['##..##..##', 'T########C', '##..##..##'],
    boosts: [[2, 1, 1, 0, 14.5], [6, 1, 1, 0, 14.5]],
    bumpers: [[5.0, 0.65, 0.46], [5.0, 2.35, 0.46]],
    surfaces: [[4, 1, 'ice', 0.28], [5, 1, 'ice', 0.28]],
    magnets: [[4.8, 1.5, 2.5, 9.0]],
    sweepers: [[8, 1, 1.4, -0.95, 2]],
  },
  {
    id: 29,
    name: 'Passarela do Sol',
    theme: 'sunset',
    archetype: 'island',
    par: 4,
    grid: ['#######', 'T#...#.', '##...#C', '....###'],
    chamfers: [[6, 0, 'NE'], [6, 3, 'SE']],
    boosts: [[2, 0, 1, 0, 14.5]],
    sweepers: [[4, 0, 1.5, -1.0, 2]],
    surfaces: [[5, 0, 'sand', 0.65]],
    portals: [[1.5, 2.5, 4.5, 3.5, 0xff40ff]],
    bumpers: [[5.5, 3.5, 0.44]],
  },
  {
    id: 30,
    name: 'Porto Real',
    theme: 'meadow',
    archetype: 'island',
    par: 4,
    grid: ['##...###', 'T####..#', '##..###C'],
    chamfers: [[4, 1, 'NE'], [7, 0, 'NE']],
    boosts: [[2, 1, 1, 0, 14.5]],
    bumpers: [[5.5, 2.5, 0.46], [6.5, 0.6, 0.44]],
    movingWalls: [[6.5, 2.5, 0.24, Math.PI / 2, 0, 0.24, 1.6, 0]],
    portals: [[1.5, 0.5, 5.5, 0.5, 0x00e5ff]],
    magnets: [[3.5, 1.5, 2.4, 8.5]],
  },

  // =========================================================================
  // SÉRIE 4 (31–40): PORTAIS, DIMENSÕES & GRAVIDADE
  // =========================================================================
  {
    id: 31,
    name: 'Primeiro Salto Quântico',
    theme: 'night',
    archetype: 'island',
    par: 3,
    grid: ['T###..###', '####..##C', '..##..###'],
    portals: [[3.5, 0.5, 6.5, 2.5, 0x00e5ff]],
    boosts: [[1, 0, 1, 0, 14]],
    bumpers: [[7.4, 1.5, 0.48]],
    magnets: [[2.5, 1.8, 2.2, 8.5]],
    superWalls: [[6.2, 0.2, 7.2, 0.2]],
  },
  {
    id: 32,
    name: 'Dois Portais, Uma Escolha',
    theme: 'candy',
    archetype: 'island',
    par: 3,
    grid: ['###..###', 'T##..##C', '###..###'],
    portals: [
      [2.5, 0.5, 5.5, 0.5, 0x00e5ff],
      [2.5, 2.5, 5.5, 2.5, 0xff40ff],
    ],
    bumpers: [[6.2, 0.65, 0.46]],
    surfaces: [[6, 2, 'sand', 0.5]],
    magnets: [[1.6, 1.5, 2.4, -9.5]],
    movingWalls: [[6.5, 1.5, 0.24, Math.PI / 2, 0, 0.35, 1.5, 0]],
  },
  {
    id: 33,
    name: 'Teletransporte em Cadeia',
    theme: 'night',
    archetype: 'island',
    par: 4,
    grid: ['T##..###..##C', '###..###..###'],
    portals: [
      [2.5, 0.5, 5.5, 1.5, 0x00e5ff],
      [7.5, 0.5, 10.5, 1.5, 0xff40ff],
    ],
    bumpers: [[6.5, 1.0, 0.48], [11.2, 1.2, 0.42]],
    magnets: [[6.5, 1.0, 2.6, 10.0]],
    boosts: [[1, 1, 1, 0, 14]],
  },
  {
    id: 34,
    name: 'Portal do Deserto',
    theme: 'desert',
    archetype: 'island',
    par: 3,
    grid: ['T###..###', '....##..#', '....#..#C', '....####.'],
    portals: [[3.5, 0.5, 7.5, 0.5, 0xffe600]],
    surfaces: [[5, 1, 'sand', 0.55], [5, 3, 'sand', 0.55]],
    chamfers: [[8, 0, 'NE'], [4, 3, 'SW']],
    bumpers: [[7.5, 1.8, 0.46]],
    fans: [[6, 3, 1, 0, 10]],
  },
  {
    id: 35,
    name: 'Salto Congelado',
    theme: 'glacier',
    archetype: 'island',
    par: 3,
    grid: ['T###...###C', '####...####'],
    boosts: [[1, 0, 1, 0, 15]],
    portals: [[3.4, 0.5, 7.5, 1.5, 0x00e5ff]],
    surfaces: [[8, 1, 'ice', 0.25], [9, 1, 'ice', 0.25], [2, 1, 'ice', 0.3]],
    chamfers: [[10, 1, 'SE']],
    movingWalls: [[9.0, 0.5, 0.25, Math.PI / 2, 0, 0.25, 1.6, 0]],
    magnets: [[8.5, 0.6, 2.3, 9.0]],
  },
  {
    id: 36,
    name: 'Ilha Secreta',
    theme: 'meadow',
    archetype: 'island',
    par: 3,
    grid: ['T###....', '####....', '....####', '....##C#'],
    portals: [[3.5, 1.5, 4.5, 2.5, 0x00e5ff]],
    movingWalls: [[2.0, 1.0, 0.35, Math.PI / 2, 0, 0.32, 1.55, 0]],
    bumpers: [[5.8, 3.0, 0.48], [6.8, 2.4, 0.44]],
    boosts: [[1, 0, 1, 0, 14]],
    sweepers: [[5, 2, 1.35, 0.95, 2]],
  },
  {
    id: 37,
    name: 'Espelho Dimensional',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['T##.###', '###.###', '###.##C'],
    portals: [
      [2.5, 0.5, 4.5, 2.5, 0x00e5ff],
      [2.5, 2.5, 4.5, 0.5, 0xff40ff],
    ],
    bumpers: [[5.5, 1.5, 0.52], [1.4, 1.5, 0.45]],
    superWalls: [[1.5, 0.4, 2.2, 0.4], [4.8, 2.6, 5.5, 2.6]],
    magnets: [[5.5, 1.5, 2.7, -10.5]],
  },
  {
    id: 38,
    name: 'Atalho do Buraco Negro',
    theme: 'night',
    archetype: 'fork',
    par: 3,
    grid: ['.#####.', 'T#...#C', '.#####.'],
    portals: [[2.5, 0.5, 5.5, 0.5, 0xff40ff]],
    movingWalls: [[2.0, 0.5, 0.24, Math.PI / 2, 0, 0.24, 1.75, 0]],
    surfaces: [[3, 2, 'ice', 0.28], [4, 2, 'ice', 0.28]],
    magnets: [[3.5, 0.5, 2.5, 11.0], [3.5, 2.5, 2.4, -9.5]],
    boosts: [[1, 2, 1, 0, 14.5]],
  },
  {
    id: 39,
    name: 'Portal do Moinho',
    theme: 'sunset',
    archetype: 'island',
    par: 4,
    grid: ['T###..####', '####..###C'],
    sweepers: [[2, 0, 1.45, 1.0, 2], [7, 0, 1.45, -1.0, 4]],
    portals: [[3.5, 1.5, 6.5, 0.5, 0xffe600]],
    boosts: [[1, 1, 1, 0, 14.5]],
    bumpers: [[8.4, 1.3, 0.45]],
    surfaces: [[8, 0, 'sand', 0.6]],
  },
  {
    id: 40,
    name: 'Nexus Triplo',
    theme: 'night',
    archetype: 'island',
    par: 4,
    grid: ['T##..##..##C', '###..##..###', '###..##..###'],
    portals: [
      [2.5, 0.5, 5.5, 2.5, 0x00e5ff],
      [6.5, 0.5, 9.5, 2.5, 0xff40ff],
    ],
    boosts: [[1, 0, 1, 0, 14.5]],
    bumpers: [[6.0, 1.5, 0.46], [10.5, 1.5, 0.48]],
    magnets: [[6.0, 1.5, 2.5, 9.5]],
    superWalls: [[10.2, 2.7, 11.2, 2.7]],
  },

  // =========================================================================
  // SÉRIE 5 (41–50): BIFURCAÇÕES RISCO VS. RECOMPENSA
  // =========================================================================
  {
    id: 41,
    name: 'Expresso ou Passeio',
    theme: 'meadow',
    archetype: 'fork',
    par: 3,
    grid: ['.#####.', 'T#...#C', '.#####.'],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE'], [1, 2, 'SW'], [5, 2, 'SE']],
    boosts: [[2, 0, 1, 0, 15.5]],
    movingWalls: [[4.0, 0.5, 0.24, Math.PI / 2, 0, 0.24, 1.8, 0]],
    surfaces: [[3, 2, 'sand', 0.55]],
    bumpers: [[2.5, 2.5, 0.44], [4.5, 2.5, 0.44]],
    magnets: [[3.5, 0.5, 2.2, 9.0]],
  },
  {
    id: 42,
    name: 'Três Rotas do Sol',
    theme: 'sunset',
    archetype: 'fork',
    par: 3,
    grid: ['.#####.', 'T#####C', '.#####.'],
    walls: [[2.0, 1.0, 5.0, 1.0], [2.0, 2.0, 5.0, 2.0]],
    boosts: [[2, 1, 1, 0, 15]],
    sweepers: [[4, 1, 1.45, 1.15, 2]],
    surfaces: [[3, 0, 'ice', 0.28], [3, 2, 'sand', 0.55]],
    superWalls: [[2.2, 0.2, 3.0, 0.2]],
    magnets: [[4.5, 2.5, 2.2, 9.5]],
  },
  {
    id: 43,
    name: 'Diamante Duplo',
    theme: 'glacier',
    archetype: 'fork',
    par: 4,
    grid: ['..###..', '.##.##.', 'T#...#C', '.##.##.', '..###..'],
    chamfers: [[2, 0, 'NW'], [4, 0, 'NE'], [2, 4, 'SW'], [4, 4, 'SE']],
    boosts: [[3, 0, 1, 0, 14.5], [3, 4, 1, 0, 14.5]],
    surfaces: [[2, 0, 'ice', 0.28], [4, 4, 'ice', 0.28]],
    movingWalls: [[3.5, 0.5, 0.24, Math.PI / 2, 0, 0.22, 1.6, 0]],
    bumpers: [[3.5, 4.5, 0.46]],
  },
  {
    id: 44,
    name: 'Oásis Bifurcado',
    theme: 'desert',
    archetype: 'fork',
    par: 4,
    grid: ['.######.', 'T#....#C', '.######.'],
    surfaces: [[3, 0, 'water', 1.2], [4, 2, 'sand', 0.55]],
    boosts: [[2, 0, 1, 0, 14.5]],
    bumpers: [[3.0, 2.5, 0.46], [5.0, 2.5, 0.46]],
    fans: [[5, 0, 1, 0, 10]],
    magnets: [[4.0, 0.5, 2.2, -9.0]],
  },
  {
    id: 45,
    name: 'Corredor da Coragem',
    theme: 'night',
    archetype: 'fork',
    par: 3,
    grid: ['.#####.', 'T#####C', '.#...#.'],
    surfaces: [[2, 1, 'water', 1.25], [4, 1, 'water', 1.25]],
    boosts: [[3, 1, 1, 0, 15.5]],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE']],
    sweepers: [[3, 0, 1.4, -1.0, 2]],
    superWalls: [[1.2, 2.7, 1.8, 2.7]],
    portals: [[1.5, 2.5, 5.5, 2.5, 0x00e5ff]],
  },
  {
    id: 46,
    name: 'Forquilha Neon',
    theme: 'night',
    archetype: 'fork',
    par: 4,
    grid: ['T#####..', '.#...#..', '.#####C.'],
    superWalls: [[5.35, 0.05, 5.95, 0.65], [1.05, 2.35, 1.65, 2.95]],
    movingWalls: [[3.5, 0.5, 0.25, Math.PI / 2, 0, 0.24, 1.65, 0]],
    bumpers: [[3.5, 2.5, 0.5]],
    boosts: [[2, 0, 1, 0, 14.5]],
    magnets: [[4.5, 2.5, 2.3, 9.5]],
  },
  {
    id: 47,
    name: 'Bifurcação Doce',
    theme: 'candy',
    archetype: 'fork',
    par: 4,
    grid: ['.######.', 'T#....#.', '.######C'],
    boosts: [[2, 0, 1, 0, 14.5]],
    sweepers: [[4, 0, 1.45, 1.05, 2]],
    bumpers: [[3.5, 2.5, 0.48], [5.0, 2.5, 0.46]],
    surfaces: [[5, 0, 'ice', 0.28], [2, 2, 'sand', 0.6]],
    magnets: [[6.3, 0.8, 2.3, 9.0]],
  },
  {
    id: 48,
    name: 'Espelho do Vento',
    theme: 'meadow',
    archetype: 'fork',
    par: 4,
    grid: ['..####.', 'T##..#C', '..####.'],
    fans: [[3, 0, 1, 0, 11], [3, 2, -1, 0, 9.5]],
    bumpers: [[4.5, 0.5, 0.46], [4.5, 2.5, 0.44]],
    boosts: [[4, 2, 1, 0, 15]],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    movingWalls: [[5.5, 1.0, 0.24, 0, 0.22, 0, 1.5, 0]],
  },
  {
    id: 49,
    name: 'Anel do Moinho',
    theme: 'sunset',
    archetype: 'fork',
    par: 4,
    grid: ['.######.', 'T#....#C', '.######.'],
    sweepers: [[3, 0, 1.45, 1.0, 2], [4, 2, 1.45, -1.0, 2]],
    boosts: [[2, 0, 1, 0, 14.5], [2, 2, 1, 0, 14.5]],
    surfaces: [[5, 0, 'sand', 0.6], [5, 2, 'ice', 0.28]],
    magnets: [[1.5, 1.5, 2.2, -8.5]],
  },
  {
    id: 50,
    name: 'Grande Escolha',
    theme: 'night',
    archetype: 'fork',
    par: 4,
    grid: ['.######.', 'T######C', '.######.'],
    walls: [[2.0, 1.0, 6.0, 1.0], [2.0, 2.0, 6.0, 2.0]],
    portals: [[2.5, 0.5, 5.5, 0.5, 0x00e5ff]],
    movingWalls: [[3.5, 1.5, 0.24, Math.PI / 2, 0, 0.24, 1.7, 0]],
    boosts: [[2, 2, 1, 0, 15.5]],
    bumpers: [[4.5, 2.5, 0.48]],
    magnets: [[4.5, 1.5, 2.3, 9.5]],
  },

  // =========================================================================
  // SÉRIE 6 (51–60): RAMPAS, MONTANHAS-RUSSAS & TURBO
  // =========================================================================
  {
    id: 51,
    name: 'Lançamento na Colina',
    theme: 'meadow',
    archetype: 'ridge',
    par: 3,
    grid: ['...###..', 'T######C', '...###..'],
    boosts: [[1, 1, 1, 0, 15.5]],
    ramps: [[2, 1, 1, 0, 1.05]],
    surfaces: [[5, 1, 'sand', 0.7], [4, 0, 'ice', 0.3]],
    bumpers: [[5.5, 0.5, 0.45], [5.5, 2.5, 0.45]],
    magnets: [[6.2, 1.5, 2.3, -9.0]],
  },
  {
    id: 52,
    name: 'Montanha-Russa Dupla',
    theme: 'candy',
    archetype: 'ridge',
    par: 4,
    grid: ['....###....', 'T#########C', '....###....'],
    boosts: [[1, 1, 1, 0, 15], [5, 1, 1, 0, 15]],
    ramps: [[2, 1, 1, 0, 1.0], [6, 1, 1, 0, 1.0]],
    portals: [[5.5, 0.5, 5.5, 2.5, 0xff40ff]],
    bumpers: [[4.5, 0.6, 0.44], [6.5, 2.4, 0.44]],
  },
  {
    id: 53,
    name: 'Mirante da Curva',
    theme: 'sunset',
    archetype: 'ridge',
    par: 4,
    grid: ['T######', '.....##', '...C###'],
    boosts: [[1, 0, 1, 0, 14.5]],
    ramps: [[2, 0, 1, 0, 1.05]],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    bumpers: [[5.5, 2.5, 0.45]],
    superWalls: [[6.8, 0.3, 6.2, 1.1]],
    movingWalls: [[5.5, 1.5, 0.24, 0, 0.25, 0, 1.5, 0]],
  },
  {
    id: 54,
    name: 'Salto no Gelo',
    theme: 'glacier',
    archetype: 'ridge',
    par: 3,
    grid: ['T######', '.....##', '....##C'],
    ramps: [[1, 0, 1, 0, 1.0]],
    surfaces: [[4, 0, 'ice', 0.25], [5, 0, 'ice', 0.25], [5, 2, 'ice', 0.3]],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    movingWalls: [[6.5, 1.5, 0.24, 0, 0.25, 0, 1.55, 0]],
    bumpers: [[5.4, 1.5, 0.44]],
  },
  {
    id: 55,
    name: 'Ponte Elevada sobre Água',
    theme: 'meadow',
    archetype: 'ridge',
    par: 4,
    grid: ['##....##', 'T######C', '##....##'],
    boosts: [[1, 1, 1, 0, 15]],
    ramps: [[2, 1, 1, 0, 1.05]],
    fans: [[5, 1, 0, 1, 9.5]],
    bumpers: [[6.4, 0.7, 0.44], [6.4, 2.3, 0.44]],
    portals: [[1.5, 0.5, 6.5, 2.5, 0x00e5ff]],
  },
  {
    id: 56,
    name: 'Cume do Deserto',
    theme: 'desert',
    archetype: 'ridge',
    par: 4,
    grid: ['....##C', '....###', 'T######'],
    ramps: [[2, 2, 1, 0, 1.05]],
    boosts: [[1, 2, 1, 0, 14.5]],
    chamfers: [[6, 2, 'SE'], [4, 0, 'NW']],
    surfaces: [[5, 2, 'sand', 0.6], [4, 1, 'sand', 0.6]],
    sweepers: [[5, 1, 1.35, -1.0, 2]],
    magnets: [[6.2, 1.5, 2.3, 9.5]],
  },
  {
    id: 57,
    name: 'Rampa com Portal',
    theme: 'night',
    archetype: 'ridge',
    par: 3,
    grid: ['T#####..##C', '....##..###'],
    ramps: [[1, 0, 1, 0, 1.0]],
    boosts: [[4, 0, 1, 0, 14.5]],
    portals: [[5.5, 0.5, 8.5, 1.5, 0x00e5ff]],
    bumpers: [[9.5, 1.2, 0.48]],
    magnets: [[9.5, 1.5, 2.4, 9.0]],
  },
  {
    id: 58,
    name: 'Subida do Moinho',
    theme: 'sunset',
    archetype: 'ridge',
    par: 4,
    grid: ['T######.', '.....###', '....C###'],
    ramps: [[1, 0, 1, 0, 1.05]],
    chamfers: [[6, 0, 'NE'], [7, 1, 'NE'], [7, 2, 'SE']],
    sweepers: [[5, 0, 1.45, 1.0, 2]],
    bumpers: [[6.5, 2.4, 0.45]],
    boosts: [[4, 0, 1, 0, 14]],
  },
  {
    id: 59,
    name: 'Rampa Ventania',
    theme: 'glacier',
    archetype: 'ridge',
    par: 3,
    grid: ['....###.', 'T######C', '....###.'],
    ramps: [[1, 1, 1, 0, 1.0]],
    fans: [[4, 1, 1, 0, 10.5], [5, 0, 0, 1, 9], [5, 2, 0, -1, 9]],
    movingWalls: [[5.6, 1.5, 0.24, Math.PI / 2, 0, 0.35, 1.6, 0]],
    surfaces: [[6, 0, 'ice', 0.3], [6, 2, 'ice', 0.3]],
  },
  {
    id: 60,
    name: 'Trono da Montanha',
    theme: 'night',
    archetype: 'ridge',
    par: 4,
    grid: ['T######', '.....##', '....###', '...C###'],
    boosts: [[1, 0, 1, 0, 15]],
    ramps: [[2, 0, 1, 0, 1.1]],
    chamfers: [[6, 0, 'NE'], [6, 3, 'SE']],
    bumpers: [[5.5, 2.5, 0.48], [6.4, 1.5, 0.44]],
    superWalls: [[4.2, 2.2, 5.0, 2.2]],
    magnets: [[5.5, 1.5, 2.4, -9.5]],
  },

  // =========================================================================
  // SÉRIE 7 (61–70): PISTAS DE GELO, DRIFT & GOLEIROS MÓVEIS
  // =========================================================================
  {
    id: 61,
    name: 'Autódromo de Gelo',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 3,
    grid: ['T######', '.....##', '...C###'],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    surfaces: [[1, 0, 'ice', 0.25], [2, 0, 'ice', 0.25], [3, 0, 'ice', 0.25], [4, 0, 'ice', 0.25], [5, 0, 'sand', 0.65]],
    boosts: [[1, 0, 1, 0, 14.5]],
    superWalls: [[6.85, 0.3, 6.2, 1.1]],
    movingWalls: [[5.5, 2.5, 0.24, Math.PI / 2, 0, 0.24, 1.55, 0]],
  },
  {
    id: 62,
    name: 'Rink de Hóquei Pro',
    theme: 'glacier',
    archetype: 'arena',
    par: 3,
    grid: ['######', 'T####C', '######'],
    chamfers: [[0, 0, 'NW'], [5, 0, 'NE'], [0, 2, 'SW'], [5, 2, 'SE']],
    surfaces: [[1, 1, 'ice', 0.2], [2, 1, 'ice', 0.2], [3, 1, 'ice', 0.2], [4, 1, 'ice', 0.2]],
    movingWalls: [
      [4.3, 1.5, 0.36, Math.PI / 2, 0, 0.55, 1.75, 0],
      [2.2, 1.5, 0.26, Math.PI / 2, 0, 0.45, 1.45, Math.PI],
    ],
    bumpers: [[3.2, 0.65, 0.44], [3.2, 2.35, 0.44]],
    magnets: [[3.2, 1.5, 2.4, -9.0]],
  },
  {
    id: 63,
    name: 'Drift em S',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####....', '...##....', '...#####C'],
    chamfers: [[4, 0, 'NE'], [3, 2, 'SW']],
    surfaces: [[1, 0, 'ice', 0.25], [2, 0, 'ice', 0.25], [5, 2, 'ice', 0.25], [6, 2, 'ice', 0.25]],
    boosts: [[3, 0, 1, 0, 14]],
    superWalls: [[4.85, 0.3, 4.2, 1.1]],
    bumpers: [[6.5, 2.5, 0.44]],
    fans: [[4, 1, 0, 1, 9.5]],
  },
  {
    id: 64,
    name: 'Ponte Congelada',
    theme: 'glacier',
    archetype: 'island',
    par: 3,
    grid: ['##....##', 'T######C', '##....##'],
    surfaces: [[2, 1, 'ice', 0.2], [3, 1, 'ice', 0.2], [4, 1, 'ice', 0.2], [5, 1, 'ice', 0.2]],
    movingWalls: [[3.5, 1.5, 0.24, Math.PI / 2, 0, 0.24, 1.6, 0]],
    fans: [[4, 1, 0, 1, 9.5]],
    portals: [[1.5, 2.5, 6.5, 0.5, 0x00e5ff]],
    bumpers: [[6.4, 2.3, 0.44]],
  },
  {
    id: 65,
    name: 'Slalom Ártico',
    theme: 'glacier',
    archetype: 'pinball',
    par: 3,
    grid: ['T######', '######C'],
    surfaces: [[1, 0, 'ice', 0.25], [2, 1, 'ice', 0.25], [3, 0, 'ice', 0.25], [4, 1, 'ice', 0.25], [5, 0, 'ice', 0.25]],
    bumpers: [[2.2, 0.5, 0.46], [3.8, 1.5, 0.46], [5.2, 0.5, 0.46]],
    boosts: [[1, 1, 1, 0, 14]],
    magnets: [[3.5, 0.6, 2.3, 9.0]],
  },
  {
    id: 66,
    name: 'Aurora Neon',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['T#####', '######', '#####C'],
    superWalls: [[2.5, 0.6, 3.5, 1.5], [2.5, 2.4, 3.5, 1.5]],
    surfaces: [[1, 0, 'ice', 0.25], [4, 2, 'ice', 0.25], [2, 2, 'ice', 0.3]],
    boosts: [[1, 0, 1, 0, 14.5]],
    magnets: [[4.5, 0.7, 2.4, 9.5]],
    movingWalls: [[4.5, 2.2, 0.26, Math.PI / 2, 0, 0.3, 1.55, 0]],
  },
  {
    id: 67,
    name: 'Grampo Polar',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 4,
    grid: ['T#####', '....##', 'C#####'],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    surfaces: [[2, 0, 'ice', 0.25], [3, 0, 'ice', 0.25], [3, 2, 'ice', 0.25], [2, 2, 'ice', 0.25]],
    movingWalls: [[5.5, 1.5, 0.22, 0, 0.22, 0, 1.55, 0]],
    bumpers: [[4.5, 1.5, 0.45]],
    boosts: [[1, 0, 1, 0, 14]],
  },
  {
    id: 68,
    name: 'Expresso Polar',
    theme: 'glacier',
    archetype: 'pinball',
    par: 3,
    grid: ['..####..', 'T######C', '..####..'],
    boosts: [[1, 1, 1, 0, 15.5]],
    surfaces: [[2, 1, 'ice', 0.25], [3, 1, 'ice', 0.25], [5, 1, 'ice', 0.25]],
    bumpers: [[4.0, 0.7, 0.44], [4.0, 2.3, 0.44], [5.5, 1.5, 0.44]],
    superWalls: [[2.2, 0.2, 3.2, 0.2], [2.2, 2.8, 3.2, 2.8]],
    magnets: [[3.5, 0.5, 2.2, 8.5]],
  },
  {
    id: 69,
    name: 'Patinagem com Portal',
    theme: 'glacier',
    archetype: 'island',
    par: 3,
    grid: ['T###..###C', '####..####'],
    surfaces: [[1, 0, 'ice', 0.25], [2, 0, 'ice', 0.25], [7, 0, 'ice', 0.25], [8, 0, 'ice', 0.25]],
    portals: [[3.5, 0.5, 6.5, 1.5, 0x00e5ff]],
    bumpers: [[7.8, 1.2, 0.46]],
    movingWalls: [[2.5, 1.5, 0.24, Math.PI / 2, 0, 0.24, 1.5, 0]],
    boosts: [[1, 1, 1, 0, 14]],
  },
  {
    id: 70,
    name: 'Freio de Areia',
    theme: 'desert',
    archetype: 'dogleg',
    par: 3,
    grid: ['T#####', '....##', '..C###'],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    boosts: [[1, 0, 1, 0, 15]],
    surfaces: [[2, 0, 'ice', 0.25], [3, 0, 'ice', 0.25], [5, 1, 'sand', 0.45], [4, 2, 'sand', 0.6]],
    superWalls: [[5.85, 0.25, 5.2, 1.0]],
    magnets: [[4.5, 1.5, 2.2, -9.0]],
  },

  // =========================================================================
  // SÉRIE 8 (71–80): RELOJOARIA (MOINHOS, PORTÕES & VENTOS)
  // =========================================================================
  {
    id: 71,
    name: 'Avenida dos Portões',
    theme: 'meadow',
    archetype: 'fork',
    par: 4,
    grid: ['..####..', 'T######C', '..####..'],
    movingWalls: [
      [2.5, 1.5, 0.24, Math.PI / 2, 0, 0.35, 1.5, 0],
      [4.5, 1.5, 0.24, Math.PI / 2, 0, 0.35, 1.5, Math.PI / 2],
      [6.0, 1.5, 0.24, Math.PI / 2, 0, 0.35, 1.5, Math.PI],
    ],
    boosts: [[1, 1, 1, 0, 14.5]],
    surfaces: [[3, 0, 'sand', 0.6], [4, 2, 'ice', 0.3]],
    bumpers: [[5.2, 0.5, 0.44], [5.2, 2.5, 0.44]],
  },
  {
    id: 72,
    name: 'Moinhos Sincronizados',
    theme: 'sunset',
    archetype: 'arena',
    par: 4,
    grid: ['..####..', 'T######C', '..####..'],
    sweepers: [
      [2, 1, 1.45, 1.0, 2],
      [4, 1, 1.5, -1.0, 4],
      [5, 1, 1.45, 1.1, 2],
    ],
    boosts: [[3, 0, 1, 0, 14], [3, 2, 1, 0, 14]],
    surfaces: [[5, 0, 'sand', 0.65], [5, 2, 'sand', 0.65]],
  },
  {
    id: 73,
    name: 'Corredor do Furacão',
    theme: 'meadow',
    archetype: 'arena',
    par: 3,
    grid: ['######', 'T####C', '######'],
    fans: [[2, 1, 0, 1, 11], [3, 1, 0, -1, 11], [4, 1, 0, 1, 11]],
    surfaces: [[2, 2, 'sand', 0.5], [3, 0, 'sand', 0.5], [4, 2, 'sand', 0.5]],
    bumpers: [[2.5, 0.6, 0.45], [4.5, 0.6, 0.45]],
    magnets: [[3.5, 2.4, 2.3, 9.5]],
  },
  {
    id: 74,
    name: 'Relógio Suíço',
    theme: 'night',
    archetype: 'arena',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    sweepers: [[2, 1, 1.55, 0.85, 4], [4, 1, 1.55, -0.85, 4]],
    movingWalls: [[3.0, 0.5, 0.3, 0, 0.45, 0, 1.6, 0], [3.0, 2.5, 0.3, 0, 0.45, 0, 1.6, Math.PI]],
    magnets: [[3.0, 1.5, 2.4, 9.0]],
    boosts: [[1, 0, 1, 0, 14]],
  },
  {
    id: 75,
    name: 'Vento a Favor Turbo',
    theme: 'candy',
    archetype: 'dogleg',
    par: 3,
    grid: ['T######', '.....##', '....C##'],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    fans: [[2, 0, 1, 0, 11], [3, 0, 1, 0, 11]],
    boosts: [[4, 0, 1, 0, 14.5]],
    movingWalls: [[6.5, 1.5, 0.25, 0, 0.25, 0, 1.55, 0]],
    bumpers: [[5.5, 1.5, 0.44]],
  },
  {
    id: 76,
    name: 'Contra o Vendaval',
    theme: 'desert',
    archetype: 'fork',
    par: 4,
    grid: ['.#####.', 'T#####C', '.#####.'],
    boosts: [[1, 1, 1, 0, 16]],
    fans: [[3, 1, -1, 0, 10.5], [4, 1, -1, 0, 10.5], [3, 0, 1, 0, 9.5]],
    surfaces: [[4, 0, 'sand', 0.55], [3, 2, 'sand', 0.55]],
    bumpers: [[5.2, 0.6, 0.44], [5.2, 2.4, 0.44]],
    magnets: [[2.5, 2.5, 2.3, 9.0]],
  },
  {
    id: 77,
    name: 'Guarda Duplo do Green',
    theme: 'sunset',
    archetype: 'arena',
    par: 3,
    grid: ['######', 'T####C', '######'],
    sweepers: [[3, 1, 1.65, 0.9, 4]],
    movingWalls: [[4.5, 1.5, 0.35, Math.PI / 2, 0, 0.6, 1.55, 0]],
    surfaces: [[2, 0, 'sand', 0.55], [2, 2, 'sand', 0.55]],
    superWalls: [[1.2, 0.2, 2.0, 0.2], [1.2, 2.8, 2.0, 2.8]],
    magnets: [[4.5, 0.5, 2.2, -9.0]],
  },
  {
    id: 78,
    name: 'S dos Moinhos',
    theme: 'night',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####....', '...##....', '...#####C'],
    chamfers: [[4, 0, 'NE'], [3, 2, 'SW']],
    fans: [[2, 0, 1, 0, 10.5], [6, 2, 1, 0, 10.5]],
    sweepers: [[4, 1, 1.45, -1.0, 2], [5, 2, 1.4, 1.0, 2]],
    boosts: [[1, 0, 1, 0, 14]],
  },
  {
    id: 79,
    name: 'Pêndulo do Vento',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 3,
    grid: ['T#####.', '...###.', '...##C.'],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    fans: [[2, 0, 0, 1, 10.5], [4, 1, 0, 1, 10]],
    movingWalls: [[3.2, 0.5, 0.22, Math.PI / 2, 0, 0.22, 1.6, 0]],
    surfaces: [[4, 0, 'ice', 0.28], [3, 2, 'ice', 0.28]],
    bumpers: [[3.5, 1.5, 0.44]],
  },
  {
    id: 80,
    name: 'Beco dos Ventos',
    theme: 'meadow',
    archetype: 'fork',
    par: 4,
    grid: ['.#####.', 'T#...#C', '.#####.'],
    fans: [[2, 0, 1, 0, 11], [3, 2, 1, 0, 11]],
    sweepers: [[4, 0, 1.45, 1.05, 2]],
    movingWalls: [[4.5, 2.5, 0.24, Math.PI / 2, 0, 0.24, 1.6, 0]],
    magnets: [[2.5, 2.5, 2.3, 9.0]],
    superWalls: [[5.2, 0.2, 5.8, 0.8]],
  },

  // =========================================================================
  // SÉRIE 9 (81–90): DUNAS, OÁSIS & ARENAS TÁTICAS
  // =========================================================================
  {
    id: 81,
    name: 'Oásis da Ferradura',
    theme: 'desert',
    archetype: 'arena',
    par: 3,
    grid: ['######', 'T####C', '######'],
    surfaces: [[3, 1, 'water', 1.15], [3, 0, 'sand', 0.45], [3, 2, 'sand', 0.45]],
    boosts: [[1, 0, 1, 0, 14.5]],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    magnets: [[3.5, 1.5, 2.5, 9.0]],
    bumpers: [[4.5, 0.6, 0.44], [4.5, 2.4, 0.44]],
  },
  {
    id: 82,
    name: 'Parque do V Neon',
    theme: 'meadow',
    archetype: 'arena',
    par: 3,
    grid: ['######', 'T####C', '######'],
    superWalls: [[2.4, 0.7, 3.4, 1.5], [2.4, 2.3, 3.4, 1.5]],
    movingWalls: [[4.5, 1.5, 0.35, Math.PI / 2, 0, 0.65, 1.55, 0]],
    surfaces: [[2, 0, 'sand', 0.6], [2, 2, 'ice', 0.3]],
    boosts: [[1, 2, 1, 0, 14]],
    magnets: [[3.6, 0.5, 2.2, 9.0]],
  },
  {
    id: 83,
    name: 'Salão em X',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['T#####', '######', '#####C'],
    superWalls: [[2.2, 0.8, 3.8, 2.2], [3.8, 0.8, 2.2, 2.2]],
    chamfers: [[5, 0, 'NE'], [0, 2, 'SW']],
    surfaces: [[4, 0, 'ice', 0.3], [1, 2, 'ice', 0.3]],
    portals: [[5.5, 0.5, 0.5, 2.5, 0xff40ff]],
    magnets: [[4.5, 1.5, 2.3, -9.5]],
  },
  {
    id: 84,
    name: 'Chevron Duplo',
    theme: 'candy',
    archetype: 'arena',
    par: 3,
    grid: ['T######', '#######', '######C'],
    superWalls: [
      [1.8, 0.4, 2.7, 1.5],
      [1.8, 2.6, 2.7, 1.5],
      [5.2, 0.4, 4.3, 1.5],
      [5.2, 2.6, 4.3, 1.5],
    ],
    boosts: [[3, 0, 1, 0, 14.5], [3, 2, 1, 0, 14.5]],
    bumpers: [[3.5, 1.5, 0.52]],
    magnets: [[3.5, 1.5, 2.5, 9.5]],
  },
  {
    id: 85,
    name: 'Praça da Estrela',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['.####.', 'T####C', '.####.'],
    bumpers: [[3.0, 0.6, 0.46], [3.0, 2.4, 0.46], [2.0, 1.5, 0.46], [4.0, 1.5, 0.46]],
    movingWalls: [[3.0, 1.5, 0.3, Math.PI / 2, 0, 0.35, 1.55, 0]],
    magnets: [[3.0, 1.5, 2.6, -10.0]],
    superWalls: [[1.2, 0.2, 1.8, 0.2], [4.2, 2.8, 4.8, 2.8]],
  },
  {
    id: 86,
    name: 'Cânion das Dunas',
    theme: 'desert',
    archetype: 'dogleg',
    par: 4,
    grid: ['T###...', '..###..', '...###.', '...C##.'],
    chamfers: [[3, 0, 'NE'], [4, 1, 'NE'], [5, 2, 'NE'], [5, 3, 'SE']],
    boosts: [[1, 0, 1, 0, 14.5]],
    surfaces: [[2, 0, 'sand', 0.55], [4, 2, 'sand', 0.55]],
    fans: [[3, 1, 1, 0, 10]],
    bumpers: [[4.5, 1.5, 0.45]],
    magnets: [[4.8, 2.5, 2.3, 9.5]],
  },
  {
    id: 87,
    name: 'Pirâmide Dourada',
    theme: 'desert',
    archetype: 'arena',
    par: 3,
    grid: ['..#..', '.###.', 'T###C', '.###.', '..#..'],
    bumpers: [[2.5, 2.5, 0.52], [2.5, 1.4, 0.44], [2.5, 3.6, 0.44]],
    boosts: [[2, 1, 1, 0, 14]],
    surfaces: [[1, 2, 'sand', 0.85]],
    magnets: [[2.5, 2.5, 2.8, 10.5]],
    portals: [[2.5, 0.5, 2.5, 4.5, 0xffe600]],
  },
  {
    id: 88,
    name: 'Labirinto Aberto',
    theme: 'candy',
    archetype: 'arena',
    par: 4,
    grid: ['T######', '#######', '######C'],
    walls: [[1.6, 0.0, 1.6, 1.9], [3.5, 3.0, 3.5, 1.1], [5.4, 0.0, 5.4, 1.9]],
    boosts: [[2, 2, 1, 0, 14.5], [4, 0, 1, 0, 14.5]],
    bumpers: [[4.4, 1.5, 0.46], [2.6, 0.7, 0.44]],
    movingWalls: [[4.5, 2.4, 0.24, Math.PI / 2, 0, 0.26, 1.55, 0]],
  },
  {
    id: 89,
    name: 'Oásis com Portal',
    theme: 'desert',
    archetype: 'island',
    par: 3,
    grid: ['##...##', 'T#####C', '##...##'],
    portals: [[1.5, 0.5, 5.5, 2.5, 0xffe600]],
    surfaces: [[3, 1, 'sand', 0.55]],
    bumpers: [[4.5, 1.5, 0.46]],
    fans: [[2, 1, 1, 0, 10]],
    magnets: [[3.5, 1.5, 2.3, -9.5]],
  },
  {
    id: 90,
    name: 'Grande Parque Real',
    theme: 'meadow',
    archetype: 'arena',
    par: 4,
    grid: ['T######', '#######', '######C'],
    superWalls: [[2.0, 0.7, 3.4, 0.7], [3.6, 2.3, 5.0, 2.3]],
    bumpers: [[3.5, 1.5, 0.56]],
    sweepers: [[3, 1, 1.55, 0.85, 4]],
    surfaces: [[1, 2, 'sand', 0.55], [5, 0, 'ice', 0.35]],
    movingWalls: [[5.8, 1.5, 0.32, Math.PI / 2, 0, 0.55, 1.55, 0]],
    magnets: [[2.0, 1.5, 2.3, 9.0]],
  },

  // =========================================================================
  // SÉRIE 10 (91–100): GRANDES FINAIS MULTI-MECÂNICA
  // =========================================================================
  {
    id: 91,
    name: 'Colina Quântica',
    theme: 'glacier',
    archetype: 'ridge',
    par: 4,
    grid: ['T######..##C', '.....##..###'],
    boosts: [[1, 0, 1, 0, 15.5]],
    ramps: [[2, 0, 1, 0, 1.05]],
    portals: [[6.5, 0.5, 9.5, 1.5, 0x00e5ff]],
    surfaces: [[5, 0, 'ice', 0.28]],
    bumpers: [[10.5, 1.2, 0.48]],
    magnets: [[10.2, 1.5, 2.4, 9.5]],
  },
  {
    id: 92,
    name: 'Ponte do Caos',
    theme: 'meadow',
    archetype: 'island',
    par: 4,
    grid: ['##....##', 'T######C', '##....##'],
    boosts: [[2, 1, 1, 0, 15]],
    sweepers: [[3, 1, 1.5, 1.0, 2]],
    movingWalls: [[5.0, 1.5, 0.22, Math.PI / 2, 0, 0.22, 1.6, 0]],
    bumpers: [[6.3, 0.8, 0.44], [6.3, 2.2, 0.44]],
    portals: [[1.5, 0.5, 6.5, 2.5, 0x00e5ff]],
    magnets: [[4.5, 1.5, 2.4, -9.5]],
  },
  {
    id: 93,
    name: 'Pinball do Furacão',
    theme: 'sunset',
    archetype: 'pinball',
    par: 4,
    grid: ['T######', '#######', '######C'],
    superWalls: [[1.8, 0.4, 2.6, 1.2], [4.4, 2.6, 5.2, 1.8]],
    fans: [[3, 1, 0, 1, 10.5], [4, 1, 0, -1, 10.5]],
    bumpers: [[1.8, 2.2, 0.48], [5.2, 0.8, 0.48], [3.5, 0.5, 0.44], [3.5, 2.5, 0.44]],
    boosts: [[1, 0, 1, 0, 15]],
    magnets: [[3.5, 1.5, 3.0, -11.5]],
  },
  {
    id: 94,
    name: 'Ilha da Fortuna',
    theme: 'candy',
    archetype: 'fork',
    par: 4,
    grid: ['.######.', 'T#....#C', '.######.'],
    boosts: [[2, 0, 1, 0, 15]],
    surfaces: [[3, 0, 'ice', 0.25], [3, 2, 'sand', 0.6]],
    sweepers: [[5, 0, 1.45, 1.1, 2]],
    portals: [[2.5, 2.5, 5.5, 2.5, 0xff40ff]],
    magnets: [[4.5, 0.5, 2.3, 9.5]],
  },
  {
    id: 95,
    name: 'Cânion das Estrelas',
    theme: 'night',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####....', '...###...', '....###..', '....##C..'],
    chamfers: [[4, 0, 'NE'], [5, 1, 'NE'], [6, 2, 'NE']],
    boosts: [[2, 0, 1, 0, 15]],
    surfaces: [[3, 0, 'ice', 0.28], [5, 2, 'sand', 0.6]],
    bumpers: [[4.5, 1.4, 0.48]],
    sweepers: [[6, 3, 1.4, -1.0, 2]],
    magnets: [[5.5, 2.5, 2.4, 9.5]],
  },
  {
    id: 96,
    name: 'Colina dos Ventos',
    theme: 'sunset',
    archetype: 'ridge',
    par: 4,
    grid: ['T######', '.....##', 'C######'],
    boosts: [[1, 0, 1, 0, 15]],
    ramps: [[2, 0, 1, 0, 1.05]],
    chamfers: [[6, 0, 'NE'], [6, 2, 'SE']],
    fans: [[4, 2, -1, 0, 10.5]],
    movingWalls: [[2.5, 2.5, 0.25, Math.PI / 2, 0, 0.25, 1.6, 0]],
    superWalls: [[6.85, 0.3, 6.2, 1.1]],
    magnets: [[5.5, 1.5, 2.3, 9.0]],
  },
  {
    id: 97,
    name: 'Fortaleza de Gelo',
    theme: 'glacier',
    archetype: 'arena',
    par: 4,
    grid: ['T######', '#######', '######C'],
    walls: [[2.2, 0.0, 2.2, 1.5], [4.8, 3.0, 4.8, 1.5]],
    surfaces: [[1, 0, 'ice', 0.25], [3, 1, 'ice', 0.25], [5, 0, 'sand', 0.6]],
    sweepers: [[3, 1, 1.45, 0.85, 4]],
    movingWalls: [[6.0, 1.5, 0.3, Math.PI / 2, 0, 0.5, 1.6, 0]],
    portals: [[1.5, 2.5, 5.5, 0.5, 0x00e5ff]],
  },
  {
    id: 98,
    name: 'Arquipélago Dourado',
    theme: 'desert',
    archetype: 'island',
    par: 5,
    grid: ['##..##..##', 'T########C', '##..##..##'],
    boosts: [[2, 1, 1, 0, 15]],
    fans: [[3, 1, 1, 0, 9.5]],
    sweepers: [[6, 1, 1.5, -0.95, 2]],
    portals: [[4.5, 0.5, 8.5, 2.5, 0xffe600]],
    surfaces: [[5, 2, 'sand', 0.6]],
    magnets: [[5.0, 1.5, 2.5, 9.5]],
  },
  {
    id: 99,
    name: 'Circuito Neon',
    theme: 'night',
    archetype: 'fork',
    par: 5,
    grid: ['T######.', '.#....#.', '.######.', '.....##C'],
    chamfers: [[6, 0, 'NE'], [1, 2, 'SW'], [6, 2, 'NE']],
    boosts: [[2, 0, 1, 0, 15]],
    superWalls: [[6.6, 0.4, 6.1, 1.3]],
    bumpers: [[3.5, 0.5, 0.48], [3.5, 2.5, 0.48]],
    sweepers: [[6, 1, 1.4, 1.1, 2]],
    movingWalls: [[5.0, 2.5, 0.25, Math.PI / 2, 0, 0.25, 1.7, 0]],
    magnets: [[2.5, 2.5, 2.4, -9.5]],
  },
  {
    id: 100,
    name: 'Final dos Mestres',
    theme: 'sunset',
    archetype: 'ridge',
    par: 5,
    grid: ['T######..###', '......#..###', '......#..#C#', '......####.#'],
    boosts: [[1, 0, 1, 0, 15.5]],
    ramps: [[2, 0, 1, 0, 1.05]],
    chamfers: [[6, 0, 'NE'], [6, 3, 'SW']],
    portals: [[6.5, 2.5, 10.5, 0.5, 0x00e5ff]],
    sweepers: [[8, 3, 1.4, 0.95, 2]],
    movingWalls: [[10.5, 1.5, 0.24, 0, 0.35, 0, 1.6, 0]],
    magnets: [[10.5, 1.5, 2.6, 9.5]],
    superWalls: [[9.2, 0.2, 9.8, 0.8]],
  },
];
