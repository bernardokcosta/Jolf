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
  /** Paredes internas (em coordenadas de célula, ex: 1.5 = meio da célula 1). */
  walls?: readonly [number, number, number, number][];
  /** Bumpers (em coordenadas de célula + raio opcional). */
  bumpers?: readonly [number, number, number?][];
  /** Zonas de superfície [cx, cy, surface, inset?]. */
  surfaces?: readonly [number, number, Exclude<SurfaceKind, 'grass' | 'grassAlt'>, number?][];
  /** Ventiladores [cx, cy, dirX, dirZ, force?]. */
  fans?: readonly [number, number, number, number, number?][];
  /** Varredores [cx, cy, length?, angularSpeed?]. */
  sweepers?: readonly [number, number, number?, number?][];
  /** Rampas de 3 células em linha reta: [startX, startY, dirX, dirY, rise?]. */
  ramps?: readonly [number, number, 1 | -1 | 0, 1 | -1 | 0, number?][];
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

  // Paredes de perímetro mescladas por segmentos contínuos (zero costuras extras!).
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

  // Chanfros 45° para tabelas limpas
  const C_CUT = 1.4;
  for (const [cx, cy, corner] of bp.chamfers ?? []) {
    const x0 = cx * COURSE_CELL;
    const x1 = (cx + 1) * COURSE_CELL;
    const z0 = cy * COURSE_CELL;
    const z1 = (cy + 1) * COURSE_CELL;
    if (corner === 'NW') {
      walls.push({ a: { x: x0, z: z0 + C_CUT }, b: { x: x0 + C_CUT, z: z0 }, restitution: 0.86 });
    } else if (corner === 'NE') {
      walls.push({ a: { x: x1 - C_CUT, z: z0 }, b: { x: x1, z: z0 + C_CUT }, restitution: 0.86 });
    } else if (corner === 'SW') {
      walls.push({ a: { x: x0, z: z1 - C_CUT }, b: { x: x0 + C_CUT, z: z1 }, restitution: 0.86 });
    } else if (corner === 'SE') {
      walls.push({ a: { x: x1 - C_CUT, z: z1 }, b: { x: x1, z: z1 - C_CUT }, restitution: 0.86 });
    }
  }

  // Paredes internas / defletores
  for (const [ax, az, bx, bz] of bp.walls ?? []) {
    walls.push({
      a: { x: ax * COURSE_CELL, z: az * COURSE_CELL },
      b: { x: bx * COURSE_CELL, z: bz * COURSE_CELL },
      restitution: 0.84,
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
    cup: { pos: cupPos, radius: 0.48, captureSpeed: 5.2 },
    walls,
    bumpers: [],
    fans: [],
    surfaces: [],
    heights: [],
    sweepers: [],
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

  for (const [cx, cy, length, speed] of bp.sweepers ?? []) {
    hole.sweepers.push({
      center: { x: (cx + 0.5) * COURSE_CELL, z: (cy + 0.5) * COURSE_CELL },
      length: length ?? 1.65,
      angle0: (bp.id * 0.9) % (Math.PI * 2),
      angularSpeed: speed ?? (bp.id % 2 === 0 ? 0.95 : -0.95),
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

  return { hole, par: bp.par, trapTypes };
}

/**
 * 100 fases artesanais de mini-golfe organizadas em 10 séries temáticas.
 * Cada obstáculo tem propósito claro de jogabilidade (tabelas 45°, bifurcações
 * risco-recompensa, pontes sobre água, rampas suaves, pistas de gelo, moinhos,
 * bunkers de areia e arenas abertas).
 */
export const COURSES_100: readonly CourseBlueprint[] = [
  // =========================================================================
  // SÉRIE 1 (1–10): CLÁSSICOS & CURVAS DE TABELA
  // =========================================================================
  {
    id: 1,
    name: 'Primeiro Birdie',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 2,
    grid: ['T###', '...#', '...C'],
    chamfers: [[3, 0, 'NE']],
    surfaces: [[2, 0, 'sand', 1.05]],
  },
  {
    id: 2,
    name: 'Curva da Primavera',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 3,
    grid: ['T##..', '..#..', '..##C'],
    chamfers: [[2, 0, 'NE'], [2, 2, 'SW']],
    surfaces: [[1, 0, 'sand', 0.85]],
  },
  {
    id: 3,
    name: 'Tabela Dourada',
    theme: 'sunset',
    archetype: 'dogleg',
    par: 3,
    grid: ['...#C', '...#.', 'T###.'],
    chamfers: [[3, 2, 'SE'], [3, 0, 'NW']],
    bumpers: [[2.0, 2.5, 0.5]],
  },
  {
    id: 4,
    name: 'Ferradura do Vale',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 4,
    grid: ['T###', '...#', '...#', 'C###'],
    chamfers: [[3, 0, 'NE'], [3, 3, 'SE']],
    surfaces: [[2, 3, 'sand', 0.75]],
  },
  {
    id: 5,
    name: 'Zigue-Zague Doce',
    theme: 'candy',
    archetype: 'dogleg',
    par: 4,
    grid: ['T##...', '..##..', '...##C'],
    chamfers: [[2, 0, 'NE'], [2, 1, 'SW'], [3, 1, 'NE'], [3, 2, 'SW']],
    surfaces: [[1, 0, 'ice', 0.45]],
  },
  {
    id: 6,
    name: 'Esquina de Cristal',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 3,
    grid: ['T####', '....#', '....#', '...C#'],
    chamfers: [[4, 0, 'NE'], [4, 3, 'SE']],
    surfaces: [[2, 0, 'ice', 0.35]],
  },
  {
    id: 7,
    name: 'Bolso do Deserto',
    theme: 'desert',
    archetype: 'dogleg',
    par: 3,
    grid: ['T###..', '...##.', '....#C'],
    chamfers: [[3, 0, 'NE'], [4, 1, 'NE']],
    surfaces: [[2, 0, 'sand', 0.7], [4, 2, 'sand', 0.9]],
  },
  {
    id: 8,
    name: 'Espiral Noturna',
    theme: 'night',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####', '....#', '.C#.#', '..###'],
    chamfers: [[4, 0, 'NE'], [4, 3, 'SE'], [2, 3, 'SW']],
    bumpers: [[3.0, 0.5, 0.45]],
  },
  {
    id: 9,
    name: 'S do Horizonte',
    theme: 'sunset',
    archetype: 'dogleg',
    par: 4,
    grid: ['T###...', '...#...', '...###C'],
    chamfers: [[3, 0, 'NE'], [3, 2, 'SW']],
    bumpers: [[3.5, 1.5, 0.55]],
  },
  {
    id: 10,
    name: 'Green de Honra',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 3,
    grid: ['T###.', '...##', '...#C'],
    chamfers: [[3, 0, 'NE'], [4, 1, 'NE']],
    bumpers: [[3.6, 1.8, 0.5]],
    surfaces: [[1, 0, 'ice', 0.4]],
  },

  // =========================================================================
  // SÉRIE 2 (11–20): PINBALL & BUMPERS
  // =========================================================================
  {
    id: 11,
    name: 'Jardim de Bumpers',
    theme: 'candy',
    archetype: 'pinball',
    par: 3,
    grid: ['T####', '####C'],
    chamfers: [[4, 0, 'NE'], [4, 1, 'SE']],
    bumpers: [[2.0, 0.65], [2.0, 1.35], [3.4, 1.0]],
  },
  {
    id: 12,
    name: 'Fliperama Neon',
    theme: 'night',
    archetype: 'pinball',
    par: 3,
    grid: ['T#####', '#####C'],
    chamfers: [[5, 0, 'NE'], [5, 1, 'SE']],
    bumpers: [[1.8, 0.55], [2.8, 1.45], [3.8, 0.55], [4.6, 1.15]],
  },
  {
    id: 13,
    name: 'Diamante de Rebote',
    theme: 'sunset',
    archetype: 'pinball',
    par: 3,
    grid: ['.###.', 'T###C', '.###.'],
    chamfers: [[1, 0, 'NW'], [3, 0, 'NE'], [1, 2, 'SW'], [3, 2, 'SE']],
    bumpers: [[2.5, 0.7], [2.5, 2.3], [2.5, 1.5]],
  },
  {
    id: 14,
    name: 'Pinos de Boliche',
    theme: 'candy',
    archetype: 'pinball',
    par: 3,
    grid: ['####', 'T##C', '####'],
    bumpers: [[2.0, 1.5, 0.45], [2.6, 1.1, 0.45], [2.6, 1.9, 0.45]],
    chamfers: [[3, 0, 'NE'], [3, 2, 'SE']],
  },
  {
    id: 15,
    name: 'Estilingue Real',
    theme: 'meadow',
    archetype: 'pinball',
    par: 3,
    grid: ['T####.', '.####C'],
    chamfers: [[4, 0, 'NE'], [1, 1, 'SW']],
    walls: [[2.2, 0.0, 2.6, 0.7], [3.4, 2.0, 3.8, 1.3]],
    bumpers: [[3.0, 1.0, 0.55]],
  },
  {
    id: 16,
    name: 'Corredor Ricochete',
    theme: 'desert',
    archetype: 'pinball',
    par: 4,
    grid: ['T#####', '....##', 'C#####'],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    bumpers: [[2.5, 0.5], [4.5, 1.5], [2.5, 2.5]],
  },
  {
    id: 17,
    name: 'Câmara Elástica',
    theme: 'night',
    archetype: 'pinball',
    par: 3,
    grid: ['####', 'T###', '###C'],
    chamfers: [[3, 0, 'NE'], [0, 0, 'NW'], [0, 2, 'SW']],
    bumpers: [[1.6, 1.0], [2.6, 1.0], [2.1, 2.1]],
  },
  {
    id: 18,
    name: 'Triângulo da Sorte',
    theme: 'glacier',
    archetype: 'pinball',
    par: 3,
    grid: ['..##.', 'T###C', '..##.'],
    chamfers: [[2, 0, 'NW'], [3, 0, 'NE'], [2, 2, 'SW'], [3, 2, 'SE']],
    bumpers: [[2.2, 1.5], [3.1, 0.9], [3.1, 2.1]],
    surfaces: [[1, 1, 'ice', 0.35]],
  },
  {
    id: 19,
    name: 'Salão Arcade',
    theme: 'candy',
    archetype: 'pinball',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    walls: [[2.0, 0.0, 2.0, 1.35], [4.0, 3.0, 4.0, 1.65]],
    bumpers: [[3.0, 1.5, 0.6], [1.2, 2.2, 0.5], [4.8, 0.8, 0.5]],
  },
  {
    id: 20,
    name: 'Grande Pinball',
    theme: 'night',
    archetype: 'pinball',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    chamfers: [[5, 0, 'NE'], [0, 2, 'SW']],
    bumpers: [[1.6, 0.7], [2.8, 1.5], [4.0, 0.7], [4.0, 2.3], [2.0, 2.3]],
    surfaces: [[3, 0, 'ice', 0.4]],
  },

  // =========================================================================
  // SÉRIE 3 (21–30): PONTES & ILHAS (WATER CROSSINGS)
  // =========================================================================
  {
    id: 21,
    name: 'Ponte do Lago',
    theme: 'meadow',
    archetype: 'island',
    par: 3,
    grid: ['##..##', 'T####C', '##..##'],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    surfaces: [[4, 0, 'sand', 0.65]],
  },
  {
    id: 22,
    name: 'Atalho da Margem',
    theme: 'sunset',
    archetype: 'island',
    par: 3,
    grid: ['######', 'T#..#C', '##..##'],
    chamfers: [[0, 0, 'NW'], [5, 0, 'NE']],
    bumpers: [[3.0, 0.5, 0.45]],
  },
  {
    id: 23,
    name: 'Ponte Dupla',
    theme: 'meadow',
    archetype: 'island',
    par: 3,
    grid: ['######', 'T#..#C', '######'],
    surfaces: [[2, 0, 'sand', 0.6], [3, 2, 'ice', 0.4]],
    bumpers: [[3.5, 0.5, 0.45]],
  },
  {
    id: 24,
    name: 'Arquipélago Azul',
    theme: 'glacier',
    archetype: 'island',
    par: 4,
    grid: ['T#....', '###...', '..###.', '....#C'],
    chamfers: [[2, 1, 'NE'], [2, 2, 'SW'], [4, 2, 'NE']],
    surfaces: [[3, 2, 'ice', 0.4]],
  },
  {
    id: 25,
    name: 'Ponte em Z',
    theme: 'desert',
    archetype: 'island',
    par: 4,
    grid: ['T##...', '..#...', '..#...', '..##C.'],
    chamfers: [[2, 0, 'NE'], [2, 3, 'SW']],
    surfaces: [[1, 0, 'sand', 0.75]],
  },
  {
    id: 26,
    name: 'Ilha do Farol',
    theme: 'night',
    archetype: 'island',
    par: 3,
    grid: ['##...##', 'T#####C', '##...##'],
    bumpers: [[5.2, 1.5, 0.5]],
    surfaces: [[3, 1, 'ice', 0.35]],
  },
  {
    id: 27,
    name: 'Três Ilhotas',
    theme: 'candy',
    archetype: 'island',
    par: 4,
    grid: ['##..##..##', 'T########C'],
    bumpers: [[4.5, 0.5, 0.45], [5.5, 1.5, 0.45]],
    chamfers: [[9, 0, 'NE']],
  },
  {
    id: 28,
    name: 'Baía Espelhada',
    theme: 'sunset',
    archetype: 'island',
    par: 4,
    grid: ['T#...##', '##...#C', '.#####.'],
    chamfers: [[1, 2, 'SW'], [5, 2, 'SE']],
    surfaces: [[3, 2, 'sand', 0.7]],
  },
  {
    id: 29,
    name: 'Passarela do Vento',
    theme: 'glacier',
    archetype: 'island',
    par: 3,
    grid: ['##..##', 'T####C', '##..##'],
    fans: [[2, 1, 0, 1, 8.5], [3, 1, 0, -1, 8.5]],
  },
  {
    id: 30,
    name: 'Porto dos Campeões',
    theme: 'meadow',
    archetype: 'island',
    par: 4,
    grid: ['######', 'T#..#.', '##..#C', '....##'],
    chamfers: [[5, 0, 'NE'], [5, 3, 'SE']],
    sweepers: [[3, 0, 1.5, 0.9]],
  },

  // =========================================================================
  // SÉRIE 4 (31–40): BIFURCAÇÕES RISCO VS. RECOMPENSA
  // =========================================================================
  {
    id: 31,
    name: 'Dois Caminhos',
    theme: 'meadow',
    archetype: 'fork',
    par: 3,
    grid: ['.####.', 'T#..#C', '.####.'],
    chamfers: [[1, 0, 'NW'], [4, 0, 'NE'], [1, 2, 'SW'], [4, 2, 'SE']],
    surfaces: [[2, 0, 'ice', 0.35], [3, 2, 'sand', 0.7]],
  },
  {
    id: 32,
    name: 'Atalho do Moinho',
    theme: 'sunset',
    archetype: 'fork',
    par: 3,
    grid: ['.#####.', 'T#####C', '.#...#.'],
    sweepers: [[3, 1, 1.55, 1.0]],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE']],
  },
  {
    id: 33,
    name: 'Anel de Fogo',
    theme: 'desert',
    archetype: 'fork',
    par: 4,
    grid: ['.#####.', 'T#...#C', '.#####.'],
    bumpers: [[3.5, 0.5, 0.5]],
    surfaces: [[3, 2, 'sand', 0.65]],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE'], [1, 2, 'SW'], [5, 2, 'SE']],
  },
  {
    id: 34,
    name: 'Três Faixas',
    theme: 'candy',
    archetype: 'fork',
    par: 3,
    grid: ['.####.', 'T####C', '.####.'],
    walls: [[2.0, 1.0, 4.0, 1.0], [2.0, 2.0, 4.0, 2.0]],
    surfaces: [[3, 1, 'ice', 0.3], [2, 0, 'sand', 0.7]],
    bumpers: [[3.0, 2.5, 0.5]],
  },
  {
    id: 35,
    name: 'Diamante Partido',
    theme: 'glacier',
    archetype: 'fork',
    par: 4,
    grid: ['..###..', '.##.##.', 'T#...#C', '.##.##.', '..###..'],
    chamfers: [[2, 0, 'NW'], [4, 0, 'NE'], [2, 4, 'SW'], [4, 4, 'SE']],
    surfaces: [[3, 0, 'ice', 0.35], [3, 4, 'ice', 0.35]],
  },
  {
    id: 36,
    name: 'Escolha Sábia',
    theme: 'night',
    archetype: 'fork',
    par: 3,
    grid: ['.####.', 'T#..#C', '.####.'],
    fans: [[2, 0, 1, 0, 9]],
    bumpers: [[3.0, 2.5, 0.55]],
  },
  {
    id: 37,
    name: 'Ponte ou Volta',
    theme: 'meadow',
    archetype: 'fork',
    par: 3,
    grid: ['.#####.', 'T#####C', '.#...#.'],
    surfaces: [[2, 1, 'water', 1.25], [4, 1, 'water', 1.25]],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE']],
  },
  {
    id: 38,
    name: 'Espelho da Lua',
    theme: 'night',
    archetype: 'fork',
    par: 4,
    grid: ['T#####.', '.#...#.', '.#####C'],
    chamfers: [[5, 0, 'NE'], [1, 2, 'SW']],
    bumpers: [[3.5, 0.5], [3.5, 2.5]],
  },
  {
    id: 39,
    name: 'Forquilha Doce',
    theme: 'candy',
    archetype: 'fork',
    par: 4,
    grid: ['.#####.', 'T#...#.', '.#####C'],
    chamfers: [[1, 0, 'NW'], [5, 0, 'NE'], [1, 2, 'SW']],
    surfaces: [[3, 0, 'ice', 0.35], [2, 2, 'sand', 0.7]],
    sweepers: [[4, 2, 1.5, -0.9]],
  },
  {
    id: 40,
    name: 'Grande Bifurcação',
    theme: 'sunset',
    archetype: 'fork',
    par: 4,
    grid: ['..####.', 'T##..#C', '..####.'],
    chamfers: [[2, 0, 'NW'], [5, 0, 'NE'], [2, 2, 'SW'], [5, 2, 'SE']],
    fans: [[3, 0, 1, 0, 9.5]],
    bumpers: [[3.5, 2.5, 0.55], [4.5, 2.5, 0.5]],
  },

  // =========================================================================
  // SÉRIE 5 (41–50): RAMPAS & PLATÔS
  // =========================================================================
  {
    id: 41,
    name: 'Colina Suave',
    theme: 'meadow',
    archetype: 'ridge',
    par: 2,
    grid: ['T####C'],
    ramps: [[1, 0, 1, 0, 0.9]],
  },
  {
    id: 42,
    name: 'Mirante do Sol',
    theme: 'sunset',
    archetype: 'ridge',
    par: 3,
    grid: ['T#####', '.....#', '....C#'],
    ramps: [[1, 0, 1, 0, 1.0]],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
  },
  {
    id: 43,
    name: 'Montanha-Russa',
    theme: 'candy',
    archetype: 'ridge',
    par: 4,
    grid: ['T#######C'],
    ramps: [[1, 0, 1, 0, 0.9], [5, 0, 1, 0, 0.9]],
  },
  {
    id: 44,
    name: 'Platô Gelado',
    theme: 'glacier',
    archetype: 'ridge',
    par: 3,
    grid: ['T#####', '.....#', '.....C'],
    ramps: [[1, 0, 1, 0, 1.0]],
    chamfers: [[5, 0, 'NE']],
    surfaces: [[4, 0, 'ice', 0.35]],
  },
  {
    id: 45,
    name: 'Cume do Deserto',
    theme: 'desert',
    archetype: 'ridge',
    par: 3,
    grid: ['.....C', '.....#', 'T#####'],
    ramps: [[1, 2, 1, 0, 1.0]],
    chamfers: [[5, 2, 'SE']],
    surfaces: [[4, 2, 'sand', 0.75]],
  },
  {
    id: 46,
    name: 'Ladeira Neon',
    theme: 'night',
    archetype: 'ridge',
    par: 3,
    grid: ['T#####.', '.....##', '.....#C'],
    ramps: [[1, 0, 1, 0, 1.05]],
    chamfers: [[5, 0, 'NE']],
    bumpers: [[5.5, 1.5, 0.5]],
  },
  {
    id: 47,
    name: 'Subida e Tabela',
    theme: 'meadow',
    archetype: 'ridge',
    par: 4,
    grid: ['T#####', '.....#', '..C###'],
    ramps: [[1, 0, 1, 0, 0.95]],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
  },
  {
    id: 48,
    name: 'Ponte Elevada',
    theme: 'sunset',
    archetype: 'ridge',
    par: 3,
    grid: ['##...##', 'T#####C', '##...##'],
    ramps: [[2, 1, 1, 0, 0.95]],
  },
  {
    id: 49,
    name: 'Rampa com Vento',
    theme: 'glacier',
    archetype: 'ridge',
    par: 3,
    grid: ['T#####C'],
    ramps: [[1, 0, 1, 0, 1.0]],
    fans: [[4, 0, 1, 0, 8]],
  },
  {
    id: 50,
    name: 'Trono da Colina',
    theme: 'night',
    archetype: 'ridge',
    par: 4,
    grid: ['T#####', '.....#', '....##', '....C#'],
    ramps: [[1, 0, 1, 0, 1.05]],
    chamfers: [[5, 0, 'NE'], [5, 3, 'SE']],
    sweepers: [[5, 1, 1.5, 0.85]],
  },

  // =========================================================================
  // SÉRIE 6 (51–60): GELO & VELOCIDADE
  // =========================================================================
  {
    id: 51,
    name: 'Pista de Patinação',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 2,
    grid: ['T#####C'],
    surfaces: [[1, 0, 'ice', 0.25], [2, 0, 'ice', 0.25], [3, 0, 'ice', 0.25], [4, 0, 'sand', 0.6]],
  },
  {
    id: 52,
    name: 'Derrapagem Controlada',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 3,
    grid: ['T####', '....#', '....#', '....C'],
    chamfers: [[4, 0, 'NE']],
    surfaces: [[1, 0, 'ice', 0.3], [2, 0, 'ice', 0.3], [4, 1, 'ice', 0.3]],
  },
  {
    id: 53,
    name: 'Rink de Hóquei',
    theme: 'glacier',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    chamfers: [[0, 0, 'NW'], [4, 0, 'NE'], [0, 2, 'SW'], [4, 2, 'SE']],
    surfaces: [[1, 1, 'ice', 0.2], [2, 1, 'ice', 0.2], [3, 1, 'ice', 0.2]],
    bumpers: [[2.5, 1.5, 0.55]],
  },
  {
    id: 54,
    name: 'Freio de Areia',
    theme: 'desert',
    archetype: 'dogleg',
    par: 3,
    grid: ['T####', '....#', '..C##'],
    chamfers: [[4, 0, 'NE'], [4, 2, 'SE']],
    surfaces: [[1, 0, 'ice', 0.3], [2, 0, 'ice', 0.3], [4, 1, 'sand', 0.5]],
  },
  {
    id: 55,
    name: 'Slalom Ártico',
    theme: 'glacier',
    archetype: 'pinball',
    par: 3,
    grid: ['T#####', '#####C'],
    surfaces: [[1, 0, 'ice', 0.3], [2, 1, 'ice', 0.3], [3, 0, 'ice', 0.3], [4, 1, 'ice', 0.3]],
    bumpers: [[2.0, 0.5], [3.5, 1.5]],
  },
  {
    id: 56,
    name: 'Curva Escorregadia',
    theme: 'night',
    archetype: 'dogleg',
    par: 3,
    grid: ['T###..', '...#..', '...##C'],
    chamfers: [[3, 0, 'NE'], [3, 2, 'SW']],
    surfaces: [[1, 0, 'ice', 0.3], [2, 0, 'ice', 0.3], [4, 2, 'ice', 0.3]],
  },
  {
    id: 57,
    name: 'Ponte Congelada',
    theme: 'glacier',
    archetype: 'island',
    par: 3,
    grid: ['##...##', 'T#####C', '##...##'],
    surfaces: [[2, 1, 'ice', 0.25], [3, 1, 'ice', 0.25], [4, 1, 'ice', 0.25]],
  },
  {
    id: 58,
    name: 'Aurora Boreal',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['T####', '#####', '####C'],
    walls: [[2.5, 0.5, 2.5, 2.5]],
    surfaces: [[1, 0, 'ice', 0.3], [3, 2, 'ice', 0.3]],
    chamfers: [[4, 0, 'NE'], [0, 2, 'SW']],
  },
  {
    id: 59,
    name: 'Grampo de Gelo',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 4,
    grid: ['T####', '....#', 'C####'],
    chamfers: [[4, 0, 'NE'], [4, 2, 'SE']],
    surfaces: [[2, 0, 'ice', 0.3], [2, 2, 'ice', 0.3]],
    bumpers: [[3.5, 1.5, 0.45]],
  },
  {
    id: 60,
    name: 'Expresso Polar',
    theme: 'glacier',
    archetype: 'pinball',
    par: 3,
    grid: ['T#####C'],
    surfaces: [[1, 0, 'ice', 0.25], [2, 0, 'ice', 0.25], [4, 0, 'ice', 0.25]],
    bumpers: [[3.5, 0.28, 0.45], [4.5, 0.72, 0.45]],
  },

  // =========================================================================
  // SÉRIE 7 (61–70): VENTO & MOINHOS
  // =========================================================================
  {
    id: 61,
    name: 'Brisa Lateral',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    fans: [[2, 1, 0, 1, 9.5]],
    surfaces: [[2, 2, 'sand', 0.6]],
  },
  {
    id: 62,
    name: 'Moinho Clássico',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 3,
    grid: ['T####C'],
    sweepers: [[2, 0, 1.65, 0.9]],
  },
  {
    id: 63,
    name: 'Avenida dos Moinhos',
    theme: 'sunset',
    archetype: 'dogleg',
    par: 3,
    grid: ['T#####C'],
    sweepers: [[2, 0, 1.6, 0.9], [4, 0, 1.6, -1.05]],
  },
  {
    id: 64,
    name: 'Vento a Favor',
    theme: 'candy',
    archetype: 'dogleg',
    par: 2,
    grid: ['T#####C'],
    fans: [[1, 0, 1, 0, 11], [2, 0, 1, 0, 11]],
    surfaces: [[4, 0, 'sand', 0.65]],
  },
  {
    id: 65,
    name: 'Contra o Vento',
    theme: 'desert',
    archetype: 'dogleg',
    par: 3,
    grid: ['T####C'],
    fans: [[2, 0, -1, 0, 9], [3, 0, -1, 0, 9]],
  },
  {
    id: 66,
    name: 'Curva do Vendaval',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 3,
    grid: ['T###.', '...#.', '...#C'],
    chamfers: [[3, 0, 'NE']],
    fans: [[2, 0, 0, 1, 10]],
  },
  {
    id: 67,
    name: 'Guarda do Green',
    theme: 'sunset',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    sweepers: [[3, 1, 1.7, 1.0]],
    surfaces: [[2, 0, 'sand', 0.6], [2, 2, 'sand', 0.6]],
  },
  {
    id: 68,
    name: 'S do Furacão',
    theme: 'night',
    archetype: 'dogleg',
    par: 4,
    grid: ['T###...', '...#...', '...###C'],
    chamfers: [[3, 0, 'NE'], [3, 2, 'SW']],
    fans: [[1, 0, 1, 0, 9], [4, 2, 1, 0, 9]],
    sweepers: [[3, 1, 1.55, -0.95]],
  },
  {
    id: 69,
    name: 'Relojoaria',
    theme: 'night',
    archetype: 'arena',
    par: 4,
    grid: ['T####', '#####', '####C'],
    sweepers: [[1, 1, 1.5, 0.9], [3, 1, 1.5, -0.9]],
    chamfers: [[4, 0, 'NE'], [0, 2, 'SW']],
  },
  {
    id: 70,
    name: 'Beco dos Ventos',
    theme: 'meadow',
    archetype: 'fork',
    par: 4,
    grid: ['.####.', 'T#..#C', '.####.'],
    fans: [[2, 0, 1, 0, 10], [3, 2, 1, 0, 10]],
    sweepers: [[3, 0, 1.5, 0.9]],
  },

  // =========================================================================
  // SÉRIE 8 (71–80): DUNAS & BUNKERS
  // =========================================================================
  {
    id: 71,
    name: 'Duna da Ferradura',
    theme: 'desert',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    surfaces: [[3, 0, 'sand', 0.4], [3, 2, 'sand', 0.4], [2, 1, 'sand', 0.6]],
  },
  {
    id: 72,
    name: 'Oásis Escondido',
    theme: 'desert',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    surfaces: [[2, 1, 'water', 1.15], [2, 0, 'sand', 0.5], [2, 2, 'sand', 0.5]],
    chamfers: [[4, 0, 'NE'], [4, 2, 'SE']],
  },
  {
    id: 73,
    name: 'Cânion Vermelho',
    theme: 'desert',
    archetype: 'dogleg',
    par: 4,
    grid: ['T###..', '...##.', '....#.', '...C#.'],
    chamfers: [[3, 0, 'NE'], [4, 1, 'NE'], [4, 3, 'SE']],
    surfaces: [[2, 0, 'sand', 0.6], [4, 2, 'sand', 0.6]],
  },
  {
    id: 74,
    name: 'Chicane de Areia',
    theme: 'desert',
    archetype: 'pinball',
    par: 3,
    grid: ['T#####', '#####C'],
    walls: [[2.0, 0.0, 2.0, 1.05], [4.0, 2.0, 4.0, 0.95]],
    surfaces: [[1, 1, 'sand', 0.55], [4, 0, 'sand', 0.55]],
  },
  {
    id: 75,
    name: 'Pirâmide de Bumpers',
    theme: 'desert',
    archetype: 'arena',
    par: 3,
    grid: ['..#..', '.###.', 'T###C', '.###.', '..#..'],
    bumpers: [[2.5, 2.5, 0.55], [2.5, 1.4, 0.45], [2.5, 3.6, 0.45]],
    surfaces: [[1, 2, 'sand', 0.8]],
  },
  {
    id: 76,
    name: 'Bunker Duplo',
    theme: 'meadow',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    surfaces: [[1, 0, 'sand', 0.45], [3, 2, 'sand', 0.45]],
    walls: [[2.5, 0.6, 2.5, 2.4]],
  },
  {
    id: 77,
    name: 'Miragem do Lago',
    theme: 'desert',
    archetype: 'island',
    par: 4,
    grid: ['##..##', 'T####C', '##..##'],
    surfaces: [[1, 0, 'sand', 0.5], [4, 2, 'sand', 0.5]],
    bumpers: [[3.0, 1.5, 0.48]],
  },
  {
    id: 78,
    name: 'Deserto do Vento',
    theme: 'desert',
    archetype: 'dogleg',
    par: 3,
    grid: ['T####', '....#', '....C'],
    chamfers: [[4, 0, 'NE']],
    fans: [[2, 0, 0, 1, 9]],
    surfaces: [[3, 0, 'sand', 0.65]],
  },
  {
    id: 79,
    name: 'Trilha das Dunas',
    theme: 'sunset',
    archetype: 'dogleg',
    par: 4,
    grid: ['T##...', '..##..', '...##.', '....#C'],
    chamfers: [[2, 0, 'NE'], [3, 1, 'NE'], [4, 2, 'NE']],
    surfaces: [[2, 1, 'sand', 0.65], [3, 2, 'sand', 0.65]],
  },
  {
    id: 80,
    name: 'Grande Oásis',
    theme: 'desert',
    archetype: 'fork',
    par: 4,
    grid: ['.#####.', 'T#...#C', '.#####.'],
    surfaces: [[2, 0, 'sand', 0.6], [4, 0, 'sand', 0.6], [3, 2, 'ice', 0.4]],
    bumpers: [[3.5, 2.5, 0.5]],
  },

  // =========================================================================
  // SÉRIE 9 (81–90): ARENAS ABERTAS & DEFLETORES
  // =========================================================================
  {
    id: 81,
    name: 'Parque do V',
    theme: 'meadow',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    walls: [[2.2, 0.8, 3.0, 1.5], [2.2, 2.2, 3.0, 1.5]],
    surfaces: [[2, 0, 'sand', 0.65]],
  },
  {
    id: 82,
    name: 'Salão em X',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['T####', '#####', '####C'],
    walls: [[2.0, 1.0, 3.0, 2.0], [3.0, 1.0, 2.0, 2.0]],
    chamfers: [[4, 0, 'NE'], [0, 2, 'SW']],
    surfaces: [[3, 0, 'ice', 0.45]],
  },
  {
    id: 83,
    name: 'Quadra de Tabelas',
    theme: 'sunset',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    chamfers: [[0, 0, 'NW'], [4, 0, 'NE'], [0, 2, 'SW'], [4, 2, 'SE']],
    walls: [[2.5, 0.0, 2.5, 1.2], [2.5, 3.0, 2.5, 1.8]],
    bumpers: [[3.5, 1.5, 0.48]],
  },
  {
    id: 84,
    name: 'Chevron Duplo',
    theme: 'candy',
    archetype: 'arena',
    par: 3,
    grid: ['T#####', '######', '#####C'],
    walls: [
      [1.8, 0.5, 2.5, 1.5],
      [1.8, 2.5, 2.5, 1.5],
      [4.2, 0.5, 3.5, 1.5],
      [4.2, 2.5, 3.5, 1.5],
    ],
    surfaces: [[3, 0, 'ice', 0.45]],
  },
  {
    id: 85,
    name: 'Praça da Estrela',
    theme: 'night',
    archetype: 'arena',
    par: 3,
    grid: ['.###.', 'T###C', '.###.'],
    bumpers: [[2.5, 0.65, 0.48], [2.5, 2.35, 0.48], [1.7, 1.5, 0.48], [3.3, 1.5, 0.48]],
  },
  {
    id: 86,
    name: 'Galeria Diagonal',
    theme: 'glacier',
    archetype: 'arena',
    par: 3,
    grid: ['T####', '#####', '####C'],
    walls: [[1.3, 0.3, 2.3, 1.3], [2.7, 1.7, 3.7, 2.7]],
    surfaces: [[3, 0, 'ice', 0.4], [1, 2, 'ice', 0.4]],
  },
  {
    id: 87,
    name: 'Pátio Assimétrico',
    theme: 'meadow',
    archetype: 'arena',
    par: 3,
    grid: ['T####', '#####', '..###', '..##C'],
    walls: [[2.5, 0.5, 2.5, 1.7]],
    bumpers: [[3.5, 2.5, 0.55]],
    chamfers: [[4, 0, 'NE']],
  },
  {
    id: 88,
    name: 'Espelho Real',
    theme: 'sunset',
    archetype: 'arena',
    par: 3,
    grid: ['#####', 'T###C', '#####'],
    walls: [[1.5, 0.5, 2.5, 1.2], [1.5, 2.5, 2.5, 1.8]],
    bumpers: [[3.4, 1.5, 0.55]],
  },
  {
    id: 89,
    name: 'Labirinto Aberto',
    theme: 'candy',
    archetype: 'arena',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    walls: [[1.5, 0.0, 1.5, 1.8], [3.0, 3.0, 3.0, 1.2], [4.5, 0.0, 4.5, 1.8]],
    chamfers: [[5, 2, 'SE']],
    bumpers: [[3.75, 1.5, 0.45]],
  },
  {
    id: 90,
    name: 'Grande Parque',
    theme: 'meadow',
    archetype: 'arena',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    walls: [[2.0, 0.7, 3.2, 0.7], [2.8, 2.3, 4.0, 2.3]],
    bumpers: [[3.0, 1.5, 0.6]],
    surfaces: [[1, 2, 'sand', 0.55], [4, 0, 'ice', 0.45]],
  },

  // =========================================================================
  // SÉRIE 10 (91–100): DESAFIOS MESTRES (MULTI-MECÂNICA)
  // =========================================================================
  {
    id: 91,
    name: 'Desafio da Rampa Congelada',
    theme: 'glacier',
    archetype: 'ridge',
    par: 4,
    grid: ['T#####.', '.....##', '....C##'],
    ramps: [[1, 0, 1, 0, 1.0]],
    chamfers: [[5, 0, 'NE'], [6, 1, 'NE'], [6, 2, 'SE']],
    surfaces: [[4, 0, 'ice', 0.35]],
    bumpers: [[5.5, 1.6, 0.5]],
  },
  {
    id: 92,
    name: 'Ponte do Moinho',
    theme: 'meadow',
    archetype: 'island',
    par: 4,
    grid: ['##...##', 'T#####C', '##...##'],
    sweepers: [[3, 1, 1.65, 1.05]],
    bumpers: [[5.2, 0.8, 0.45], [5.2, 2.2, 0.45]],
  },
  {
    id: 93,
    name: 'Pinball do Furacão',
    theme: 'sunset',
    archetype: 'pinball',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    fans: [[2, 1, 0, 1, 9.5], [3, 1, 0, -1, 9.5]],
    bumpers: [[1.6, 0.7], [4.4, 2.3], [3.0, 0.6], [3.0, 2.4]],
  },
  {
    id: 94,
    name: 'Ilha da Fortuna',
    theme: 'candy',
    archetype: 'fork',
    par: 4,
    grid: ['.#####.', 'T#...#C', '.#####.'],
    surfaces: [[2, 0, 'ice', 0.3], [3, 0, 'ice', 0.3], [3, 2, 'sand', 0.6]],
    sweepers: [[4, 0, 1.5, 1.0]],
    fans: [[2, 2, 1, 0, 9.5]],
  },
  {
    id: 95,
    name: 'Cânion das Estrelas',
    theme: 'night',
    archetype: 'dogleg',
    par: 4,
    grid: ['T###...', '...##..', '....##.', '....#C.'],
    chamfers: [[3, 0, 'NE'], [4, 1, 'NE'], [5, 2, 'NE']],
    surfaces: [[1, 0, 'ice', 0.35], [4, 2, 'sand', 0.65]],
    bumpers: [[3.5, 1.3, 0.5]],
    sweepers: [[5, 3, 1.45, -0.95]],
  },
  {
    id: 96,
    name: 'Colina dos Ventos',
    theme: 'sunset',
    archetype: 'ridge',
    par: 4,
    grid: ['T#####', '.....#', 'C#####'],
    ramps: [[1, 0, 1, 0, 1.0]],
    chamfers: [[5, 0, 'NE'], [5, 2, 'SE']],
    fans: [[3, 2, -1, 0, 9.5]],
    bumpers: [[2.0, 2.5, 0.5]],
  },
  {
    id: 97,
    name: 'Fortaleza de Gelo',
    theme: 'glacier',
    archetype: 'arena',
    par: 4,
    grid: ['T#####', '######', '#####C'],
    walls: [[2.0, 0.0, 2.0, 1.4], [4.0, 3.0, 4.0, 1.6]],
    surfaces: [[1, 0, 'ice', 0.3], [3, 1, 'ice', 0.3], [4, 0, 'sand', 0.6]],
    sweepers: [[3, 1, 1.5, 0.95]],
  },
  {
    id: 98,
    name: 'Arquipélago Dourado',
    theme: 'desert',
    archetype: 'island',
    par: 4,
    grid: ['##..##..##', 'T########C', '##..##..##'],
    fans: [[3, 1, 1, 0, 9]],
    sweepers: [[6, 1, 1.55, -1.0]],
    surfaces: [[4, 0, 'sand', 0.6], [5, 2, 'sand', 0.6]],
  },
  {
    id: 99,
    name: 'Circuito Neon',
    theme: 'night',
    archetype: 'fork',
    par: 4,
    grid: ['T#####.', '.#...#.', '.#####.', '.....#C'],
    chamfers: [[5, 0, 'NE'], [1, 2, 'SW'], [5, 2, 'NE']],
    bumpers: [[3.0, 0.5, 0.5], [3.0, 2.5, 0.5]],
    surfaces: [[2, 0, 'ice', 0.35], [4, 2, 'ice', 0.35]],
    sweepers: [[5, 1, 1.45, 1.05]],
  },
  {
    id: 100,
    name: 'Final dos Mestres',
    theme: 'sunset',
    archetype: 'ridge',
    par: 5,
    grid: ['T#####.', '.....##', '.....##', '...C###'],
    ramps: [[1, 0, 1, 0, 1.05]],
    chamfers: [[5, 0, 'NE'], [6, 1, 'NE'], [6, 3, 'SE']],
    sweepers: [[5, 2, 1.55, 0.95]],
    bumpers: [[6.2, 2.2, 0.5]],
    surfaces: [[4, 3, 'ice', 0.35]],
  },
];
