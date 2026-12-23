import {
  type Hole,
  type HoleArchetype,
  type HoleTheme,
  type Rect,
  type SurfaceKind,
  type WallSegment,
} from './hole.js';
import { COURSES_21_40 } from './courses2.js';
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
  /** Rampas avulsas de 1 célula, de h0 (entrada) a h1 (saída): [cx, cy, dirX, dirY, h0, h1]. */
  slopes?: readonly [number, number, 1 | -1 | 0, 1 | -1 | 0, number, number][];
  /** Terraços planos elevados: [cx, cy, altura]. A bola cai livremente pelas bordas. */
  plateaus?: readonly [number, number, number][];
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

  for (const [cx, cy, dx, dy, h0, h1] of bp.slopes ?? []) {
    const g = (h1 - h0) / COURSE_CELL;
    hole.heights.push({
      rect: cellRect(cx, cy, 0),
      height0: dx < 0 || dy < 0 ? h1 : h0,
      gradX: dx * g,
      gradZ: dy * g,
    });
    trapTypes.push('ramp');
  }

  for (const [cx, cy, height] of bp.plateaus ?? []) {
    hole.heights.push({ rect: cellRect(cx, cy, 0), height0: height, gradX: 0, gradZ: 0 });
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
 * 40 fases artesanais (14 médias e 26 difíceis). As fases 21..40 ficam em `courses2.ts`.
 * Cada pista possui identidade espacial própria, narrativa ambiental, rotas de
 * risco vs. recompensa e sinergia intencional entre as mecânicas da engine do JOLF.
 */
export const COURSES_100: readonly CourseBlueprint[] = [
  // =========================================================================
  // 1 — A Ponte do Moinho Antigo (Médio · Par 4 · Meadow · Ridge)
  // Um antigo moinho de vale: tabela dupla 45° na saída, viaduto elevado sobre
  // o rio, roda d'água giratória de 4 pás no pátio, represa e brisa lateral
  // defendendo o green rebaixado.
  // =========================================================================
  {
    id: 1,
    name: 'A Ponte do Moinho Antigo',
    theme: 'meadow',
    archetype: 'ridge',
    par: 4,
    grid: [
      'T##.........',
      '###...###...',
      '..#######...',
      '......###.##',
      '......####C#',
    ],
    chamfers: [
      [2, 0, 'NE'],
      [2, 2, 'SW'],
      [8, 1, 'NE'],
      [6, 4, 'SW'],
    ],
    ramps: [[3, 2, 1, 0, 1.05]],
    boosts: [[2, 2, 1, 0, 14.0]],
    sweepers: [[7, 2, 2.7, 0.78, 4]],
    surfaces: [
      [7, 1, 'water', 0.85],
      [8, 4, 'sand', 0.65],
      [11, 3, 'sand', 0.55],
      [11, 4, 'sand', 0.6],
    ],
    superWalls: [[8.86, 1.4, 8.86, 2.65]],
    fans: [[8, 4, 0, -1, 8.5]],
    bumpers: [[6.45, 3.5, 0.45]],
  },

  // =========================================================================
  // 2 — As Dunas de Oásis Gêmeo (Médio · Par 4 · Desert · Fork)
  // Bifurcação clássica no cânion: a crista norte com turbo, rampa e vento a
  // favor contra o desfiladeiro sul de portão deslizante e tabela elástica,
  // convergindo num green cercado por águas de oásis e dunas de areia.
  // =========================================================================
  {
    id: 2,
    name: 'As Dunas de Oásis Gêmeo',
    theme: 'desert',
    archetype: 'fork',
    par: 4,
    grid: [
      '..#######..',
      'T##.....##.',
      '###.....###',
      '..#.....#C#',
      '..#########',
      '........###',
    ],
    chamfers: [
      [2, 0, 'NW'],
      [8, 0, 'NE'],
      [2, 4, 'SW'],
    ],
    boosts: [[3, 0, 1, 0, 14.5]],
    ramps: [[4, 0, 1, 0, 1.15]],
    fans: [[7, 0, 1, 0, 9.5]],
    movingWalls: [[5.2, 4.5, 0.21, Math.PI / 2, 0, 0.21, 1.55, 0]],
    superWalls: [[8.15, 4.86, 8.86, 4.15]],
    bumpers: [[8.55, 2.45, 0.46]],
    surfaces: [
      [3, 4, 'sand', 0.7],
      [8, 1, 'sand', 0.6],
      [10, 2, 'water', 0.6],
      [8, 5, 'water', 0.6],
      [10, 4, 'sand', 0.55],
    ],
  },

  // =========================================================================
  // 3 — Deriva da Geleira (Médio · Par 4 · Glacier · Dogleg)
  // Descida glacial de baixíssimo atrito: exige controle fino de força, tabelas
  // em 45° no gelo, passagem por um portão congelado e compensação de vento
  // lateral na estreita borda da fenda de água.
  // =========================================================================
  {
    id: 3,
    name: 'Deriva da Geleira',
    theme: 'glacier',
    archetype: 'dogleg',
    par: 4,
    grid: [
      'T#####....',
      '....##....',
      '....####..',
      '......##..',
      '.....####.',
      '.....##C##',
    ],
    chamfers: [
      [5, 0, 'NE'],
      [7, 2, 'NE'],
      [5, 5, 'SW'],
      [8, 4, 'NE'],
    ],
    surfaces: [
      [1, 0, 'ice', 0.18],
      [2, 0, 'ice', 0.18],
      [3, 0, 'ice', 0.18],
      [4, 0, 'ice', 0.18],
      [4, 1, 'water', 0.95],
      [4, 2, 'sand', 0.45],
      [5, 2, 'ice', 0.2],
      [6, 2, 'ice', 0.2],
      [6, 3, 'water', 0.65],
      [6, 4, 'ice', 0.22],
      [5, 5, 'sand', 0.5],
      [9, 5, 'sand', 0.5],
    ],
    fans: [
      [3, 0, 0, 1, 8.0],
      [7, 3, -1, 0, 8.5],
    ],
    movingWalls: [[6.0, 2.5, 0.21, Math.PI / 2, 0, 0.21, 1.35, 0]],
    bumpers: [[8.25, 4.5, 0.46]],
  },

  // =========================================================================
  // 4 — Fábrica de Ricochete (Médio · Par 3 · Candy · Pinball)
  // Arena losangular de fliperama açucarado: um escudo em V super-elástico
  // bloqueia o tiro direto e obriga a jogar pelas galerias — turbo + espelho
  // neon no topo ou estilingue gravitacional embaixo até o santuário do buraco.
  // =========================================================================
  {
    id: 4,
    name: 'Fábrica de Ricochete',
    theme: 'candy',
    archetype: 'pinball',
    par: 3,
    grid: [
      '..######..',
      '.########.',
      'T########C',
      '.########.',
      '..######..',
    ],
    chamfers: [
      [2, 0, 'NW'],
      [7, 0, 'NE'],
      [2, 4, 'SW'],
      [7, 4, 'SE'],
    ],
    walls: [[7.2, 1.65, 7.2, 3.35]],
    superWalls: [
      [2.35, 2.5, 3.25, 1.55],
      [2.35, 2.5, 3.25, 3.45],
      [7.75, 0.25, 7.05, 0.95],
    ],
    boosts: [[4, 0, 1, 0, 15.0]],
    magnets: [[5.1, 3.85, 2.7, 9.5]],
    bumpers: [
      [4.7, 1.45, 0.48],
      [6.15, 1.3, 0.45],
      [3.85, 4.2, 0.44],
      [6.35, 4.15, 0.44],
    ],
    surfaces: [
      [8, 1, 'sand', 0.55],
      [8, 3, 'sand', 0.55],
    ],
  },

  // =========================================================================
  // 5 — Estação Quântica (Médio · Par 3 · Night · Island)
  // Três ilhas flutuantes em triângulo ligadas apenas por portais quânticos.
  // Rota segura via ilha de relé com varredor e atrator gravitacional; atalho
  // oculto atrás de uma antepara para quem domina a tabela de precisão.
  // =========================================================================
  {
    id: 5,
    name: 'Estação Quântica',
    theme: 'night',
    archetype: 'island',
    par: 4,
    grid: [
      'T###....####',
      '####....##C#',
      '####....####',
      '....####....',
      '....####....',
      '....####....',
    ],
    chamfers: [
      [3, 0, 'NE'],
      [11, 0, 'NE'],
      [11, 2, 'SE'],
      [4, 5, 'SW'],
    ],
    walls: [[0.0, 1.55, 2.25, 1.55]],
    portals: [
      [3.25, 2.25, 4.75, 3.6, 0x00e5ff],
      [7.25, 3.6, 8.65, 0.65, 0xffe600],
      [0.75, 2.3, 8.65, 2.35, 0xff40ff],
    ],
    bumpers: [[2.1, 0.85, 0.46]],
    sweepers: [[5, 4, 2.2, 1.0, 2]],
    magnets: [[6.6, 4.6, 2.5, 9.0]],
    movingWalls: [[9.4, 1.5, 0.25, Math.PI / 2, 0, 0.45, 1.35, 0]],
    surfaces: [[11, 1, 'sand', 0.55]],
  },

  // =========================================================================
  // 6 — A Relojoaria do Crepúsculo (Difícil · Par 5 · Sunset · Arena)
  // Praça da torre do relógio ao pôr do sol: duas engrenagens gigantes de 4 pás
  // girando em sentidos opostos, portões de escape sincronizados, ponte turbo
  // central, fossos nos cantos e repulsor guardando a parede sul.
  // =========================================================================
  {
    id: 6,
    name: 'A Relojoaria do Crepúsculo',
    theme: 'sunset',
    archetype: 'arena',
    par: 5,
    grid: [
      'T###........',
      '.###.#####..',
      '.#########..',
      '.###.#######',
      '..########C#',
      '.........###',
    ],
    chamfers: [
      [3, 0, 'NE'],
      [2, 4, 'SW'],
      [11, 3, 'NE'],
      [11, 5, 'SE'],
    ],
    movingWalls: [
      [2.5, 1.5, 0.34, 0, 0.5, 0, 1.65, 0],
      [9.45, 4.2, 0.26, Math.PI / 2, 0, 0.48, 1.5, 1.2],
    ],
    boosts: [[4, 2, 1, 0, 15.5]],
    sweepers: [
      [6, 2, 3.05, 0.85, 4],
      [8, 2, 3.05, -0.85, 4],
    ],
    superWalls: [[5.2, 4.86, 6.5, 4.86]],
    magnets: [[7.5, 3.9, 2.2, -9.5]],
    surfaces: [
      [3, 4, 'sand', 0.55],
      [5, 1, 'water', 0.65],
      [9, 1, 'water', 0.65],
      [9, 5, 'sand', 0.55],
    ],
    bumpers: [
      [11.3, 3.55, 0.44],
      [11.3, 5.4, 0.44],
    ],
  },

  // =========================================================================
  // 7 — A Fenda Abissal (Difícil · Par 5 · Glacier · Ridge)
  // Espinha dorsal congelada entre abismos de água: rampa íngreme, travessia
  // de gelo açoitada por ventos catabáticos laterais, vento contrário no
  // gargalo, portão de gelo e bacia glacial técnica com atrator no fundo.
  // =========================================================================
  {
    id: 7,
    name: 'A Fenda Abissal',
    theme: 'glacier',
    archetype: 'ridge',
    par: 5,
    grid: [
      'T##..........',
      '###...###.###',
      '..#######.#C#',
      '......###.###',
      '........#####',
    ],
    chamfers: [
      [2, 0, 'NE'],
      [2, 2, 'SW'],
      [8, 4, 'SW'],
      [12, 4, 'SE'],
      [12, 1, 'NE'],
    ],
    boosts: [[2, 2, 1, 0, 14.0]],
    ramps: [[3, 2, 1, 0, 1.25]],
    surfaces: [
      [6, 1, 'water', 0.42],
      [8, 1, 'water', 0.42],
      [6, 3, 'water', 0.42],
      [7, 2, 'ice', 0.15],
      [8, 3, 'ice', 0.15],
      [9, 4, 'ice', 0.15],
      [10, 4, 'ice', 0.15],
      [11, 4, 'ice', 0.15],
      [10, 1, 'water', 0.55],
      [12, 1, 'sand', 0.55],
    ],
    sweepers: [[7, 2, 2.5, 0.95, 2]],
    superWalls: [[12.86, 2.2, 12.86, 3.6]],
    fans: [
      [7, 1, 0, 1, 9.5],
      [10, 4, -1, 0, 9.5],
    ],
    movingWalls: [[9.5, 4.5, 0.21, Math.PI / 2, 0, 0.21, 1.7, 0]],
    bumpers: [[11.0, 3.3, 0.44]],
    magnets: [[11.6, 1.5, 2.0, -8.5]],
  },

  // =========================================================================
  // 8 — O Labirinto Gravitacional (Difícil · Par 5 · Night · Pinball)
  // Laboratório orbital de duas alas: poços gravitacionais e repulsores dobram
  // cada trajetória. Escolha entre o atalho pelo portal após o estilingue
  // orbital ou o corredor inferior turbinado com portão deslizante.
  // =========================================================================
  {
    id: 8,
    name: 'O Labirinto Gravitacional',
    theme: 'night',
    archetype: 'pinball',
    par: 5,
    grid: [
      'T####..####',
      '#####..####',
      '#####..##C#',
      '#####..####',
      '#####..####',
      '.##########',
    ],
    chamfers: [
      [4, 0, 'NE'],
      [1, 5, 'SW'],
      [10, 5, 'SE'],
      [10, 0, 'NE'],
    ],
    walls: [
      [2.0, 0.0, 2.0, 2.85],
      [8.0, 1.25, 8.0, 3.55],
    ],
    superWalls: [[4.86, 0.25, 4.86, 1.45]],
    magnets: [
      [1.05, 3.7, 2.5, -10.5],
      [3.5, 2.35, 3.0, 10.5],
      [9.5, 0.9, 2.2, -9.0],
    ],
    portals: [[4.2, 0.8, 7.65, 0.8, 0x00e5ff]],
    bumpers: [[3.35, 1.0, 0.44]],
    boosts: [
      [4, 5, 1, 0, 15.5],
      [10, 4, 0, -1, 13.5],
    ],
    movingWalls: [[6.2, 5.5, 0.21, Math.PI / 2, 0, 0.21, 1.75, 0]],
    sweepers: [[8, 4, 2.15, -1.1, 2]],
    surfaces: [
      [7, 3, 'water', 0.55],
      [10, 2, 'sand', 0.55],
    ],
  },

  // =========================================================================
  // 9 — A Cidadela dos Portais (Difícil · Par 5 · Desert · Island)
  // Fortaleza ancestral em três bastiões desconectados: rampa e portão no
  // pátio externo, aqueduto central com redemoinhos opostos e dois portais
  // de saída (rota segura ou alta precisão) rumo ao santuário real.
  // =========================================================================
  {
    id: 9,
    name: 'A Cidadela dos Portais',
    theme: 'desert',
    archetype: 'island',
    par: 6,
    grid: [
      'T##.#####.###',
      '###.#####.###',
      '###.#####.#C#',
      '###.#####.###',
      '###.#####.###',
      '....#####....',
    ],
    chamfers: [
      [2, 0, 'NE'],
      [4, 5, 'SW'],
      [8, 5, 'SE'],
    ],
    walls: [
      [0.0, 2.0, 1.35, 2.0],
      [10.0, 1.35, 11.2, 1.35],
      [10.0, 3.65, 11.2, 3.65],
    ],
    ramps: [[2, 1, 0, 1, 1.15]],
    movingWalls: [[1.55, 4.5, 0.21, Math.PI / 2, 0, 0.21, 1.65, 0]],
    portals: [
      [0.65, 4.45, 4.7, 4.8, 0xffe600],
      [4.7, 0.7, 10.65, 4.35, 0x00e5ff],
      [8.3, 0.7, 10.65, 0.65, 0xff40ff],
    ],
    surfaces: [
      [2, 4, 'sand', 0.5],
      [5, 2, 'water', 0.35],
      [7, 2, 'water', 0.35],
      [8, 1, 'sand', 0.55],
      [12, 0, 'water', 0.55],
      [12, 4, 'water', 0.55],
    ],
    sweepers: [[6, 2, 2.25, 1.05, 2]],
    fans: [
      [4, 2, 0, 1, 10.0],
      [8, 2, 0, -1, 10.0],
    ],
    bumpers: [
      [7.65, 1.15, 0.44],
      [11.55, 0.85, 0.42],
      [11.55, 4.15, 0.42],
    ],
    superWalls: [[12.86, 1.65, 12.86, 3.35]],
  },

  // =========================================================================
  // 10 — O Grande Coliseu de Jolf (Difícil · Par 6 · Meadow · Fork)
  // A grande final de campeonato: subida inicial de rampa, bifurcação entre a
  // Galeria Congelada ao norte e o Corredor Relojoeiro ao sul, desembocando no
  // Coliseu esmeralda com roda de 4 pás, fosso, pilares e tabela neon no fundo.
  // =========================================================================
  {
    id: 10,
    name: 'O Grande Coliseu de Jolf',
    theme: 'meadow',
    archetype: 'fork',
    par: 6,
    grid: [
      '....######....',
      'T####....####.',
      '....#....#####',
      '....#....###C#',
      '....#....#####',
      '....######....',
    ],
    chamfers: [
      [4, 0, 'NW'],
      [9, 0, 'NE'],
      [4, 5, 'SW'],
      [9, 5, 'SE'],
    ],
    ramps: [[1, 1, 1, 0, 1.2]],
    surfaces: [
      [5, 0, 'ice', 0.16],
      [6, 0, 'ice', 0.16],
      [7, 0, 'ice', 0.16],
      [8, 0, 'ice', 0.16],
      [11, 1, 'water', 0.55],
      [12, 1, 'sand', 0.55],
      [9, 3, 'water', 0.55],
      [13, 2, 'sand', 0.55],
      [13, 4, 'sand', 0.55],
    ],
    fans: [[6, 0, -1, 0, 9.0]],
    boosts: [
      [8, 0, 1, 0, 15.5],
      [5, 5, 1, 0, 14.5],
    ],
    movingWalls: [
      [4.5, 2.6, 0.21, 0, 0.21, 0, 1.55, 0],
      [7.0, 5.5, 0.21, Math.PI / 2, 0, 0.21, 1.75, 0.8],
    ],
    magnets: [[8.5, 5.5, 2.2, 8.5]],
    sweepers: [[10, 3, 2.75, 0.85, 4]],
    bumpers: [
      [11.4, 2.3, 0.44],
      [11.4, 4.7, 0.44],
    ],
    superWalls: [[13.86, 2.55, 13.86, 4.45]],
  },

  // =========================================================================
  // 11 — O Aqueduto dos Ventos (Difícil · Par 5 · Sunset · Ridge)
  // Antigo aqueduto romano sob o crepúsculo: impulso turbo sobre o arco
  // elevado, bifurcação entre a cisterna norte (tabela elástica com vento
  // contrário) e a comporta sul (passarela entre reservatórios sob vento
  // cruzado e portão deslizante) até o santuário do vale.
  // =========================================================================
  {
    id: 11,
    name: 'O Aqueduto dos Ventos',
    theme: 'sunset',
    archetype: 'ridge',
    par: 5,
    grid: [
      '......######.',
      'T###..#....##',
      '...#####...##',
      '......###.###',
      '......####C##',
    ],
    chamfers: [
      [3, 1, 'NE'],
      [3, 2, 'SW'],
      [6, 0, 'NW'],
      [11, 0, 'NE'],
      [12, 4, 'SE'],
    ],
    boosts: [[3, 2, 1, 0, 14.5]],
    ramps: [[4, 2, 1, 0, 1.2]],
    superWalls: [[11.86, 0.2, 11.86, 0.92]],
    fans: [
      [9, 0, -1, 0, 9.0],
      [7, 3, 1, 0, 9.0],
    ],
    movingWalls: [[8.5, 4.5, 0.21, Math.PI / 2, 0, 0.21, 1.65, 0]],
    surfaces: [
      [12, 1, 'water', 0.55],
      [6, 3, 'water', 0.45],
      [8, 3, 'water', 0.45],
      [6, 4, 'sand', 0.5],
      [12, 4, 'sand', 0.5],
    ],
    bumpers: [[11.5, 3.2, 0.44]],
  },

  // =========================================================================
  // 12 — A Confeitaria do Relojoeiro (Difícil · Par 5 · Candy · Arena)
  // Caixa de música açucarada: salão central com dois batedores de 4 pás em
  // contra-rotação, vitrine norte com turbo e espelho neon a 45° para descer
  // direto na câmara do buraco, ou galeria sul com comporta deslizante e
  // repulsor doce protegendo a abordagem.
  // =========================================================================
  {
    id: 12,
    name: 'A Confeitaria do Relojoeiro',
    theme: 'candy',
    archetype: 'arena',
    par: 5,
    grid: [
      '..########..',
      'T#########..',
      '###.####.###',
      '.#######.#C#',
      '..##########',
      '......###...',
    ],
    chamfers: [
      [2, 0, 'NW'],
      [1, 3, 'SW'],
      [11, 2, 'NE'],
      [11, 4, 'SE'],
    ],
    boosts: [[5, 0, 1, 0, 15.0]],
    superWalls: [[9.25, 0.15, 9.85, 0.75]],
    sweepers: [
      [4, 2, 2.6, 0.9, 4],
      [6, 3, 2.6, -0.9, 4],
    ],
    movingWalls: [[8.5, 4.5, 0.21, Math.PI / 2, 0, 0.21, 1.7, 0.4]],
    magnets: [[10.5, 2.2, 2.0, -9.0]],
    surfaces: [
      [1, 3, 'sand', 0.55],
      [2, 4, 'water', 0.65],
      [6, 5, 'water', 0.6],
      [7, 5, 'sand', 0.5],
      [11, 2, 'sand', 0.55],
      [11, 4, 'sand', 0.55],
    ],
    bumpers: [[9.35, 3.9, 0.42]],
  },

  // =========================================================================
  // 13 — O Observatório do Eclipse (Difícil · Par 5 · Night · Island)
  // Quatro plataformas astronômicas suspensas no vazio ligadas apenas por
  // portais: o Anel Norte usa um estilingue gravitacional orbital; o Anel
  // Sul testa controle no gelo com portão deslizante; ambos convergem no
  // Domo do Eclipse, onde um repulsor solar exige orbitar até o buraco.
  // =========================================================================
  {
    id: 13,
    name: 'O Observatório do Eclipse',
    theme: 'night',
    archetype: 'island',
    par: 5,
    grid: [
      '...####......',
      '...####..####',
      'T##......####',
      '###......##C#',
      '...####..####',
      '...####......',
    ],
    chamfers: [
      [6, 1, 'SE'],
      [12, 1, 'NE'],
      [12, 4, 'SE'],
    ],
    walls: [[10.0, 2.2, 10.0, 3.4]],
    superWalls: [[6.86, 1.05, 6.86, 1.85]],
    portals: [
      [2.35, 2.45, 3.65, 1.45, 0x00e5ff],
      [6.35, 0.65, 9.65, 1.55, 0xffe600],
      [2.35, 3.55, 3.65, 4.55, 0xff40ff],
      [6.35, 4.55, 9.65, 4.45, 0x4dff88],
    ],
    magnets: [
      [5.1, 0.75, 2.9, 10.5],
      [10.5, 2.75, 2.1, -9.5],
    ],
    movingWalls: [[5.0, 4.5, 0.22, Math.PI / 2, 0, 0.25, 1.65, 0]],
    surfaces: [
      [4, 4, 'ice', 0.16],
      [5, 4, 'ice', 0.16],
      [4, 5, 'ice', 0.16],
      [5, 5, 'ice', 0.16],
      [6, 5, 'water', 0.55],
      [12, 2, 'sand', 0.55],
      [12, 4, 'sand', 0.55],
    ],
    bumpers: [[11.0, 1.65, 0.44]],
  },

  // =========================================================================
  // 14 — A Catedral de Cristal (Difícil · Par 5 · Glacier · Fork)
  // Planta gótica esculpida em gelo: a Galeria do Órgão ao norte exige
  // precisão no gelo sob ventos cruzados e espelho neon a 45°; a Cripta
  // Congelada ao sul combina turbo, rampa íngreme e portão deslizante,
  // convergindo no coro guardado por um pêndulo giratório.
  // =========================================================================
  {
    id: 14,
    name: 'A Catedral de Cristal',
    theme: 'glacier',
    archetype: 'fork',
    par: 5,
    grid: [
      '...#######...',
      '...#.....#...',
      'T###.....####',
      '.###.....##C#',
      '...#.....####',
      '...#.....#...',
      '...#######...',
    ],
    chamfers: [
      [3, 0, 'NW'],
      [3, 6, 'SW'],
      [9, 6, 'SE'],
      [12, 2, 'NE'],
      [12, 4, 'SE'],
    ],
    superWalls: [[9.25, 0.12, 9.88, 0.75]],
    boosts: [[3, 6, 1, 0, 14.0]],
    ramps: [[4, 6, 1, 0, 1.25]],
    fans: [
      [5, 0, 0, 1, 8.0],
      [7, 0, -1, 0, 8.5],
    ],
    movingWalls: [[8.0, 6.5, 0.21, Math.PI / 2, 0, 0.21, 1.65, 0.5]],
    sweepers: [[10, 3, 2.35, 0.95, 2]],
    surfaces: [
      [4, 0, 'ice', 0.16],
      [5, 0, 'ice', 0.16],
      [6, 0, 'ice', 0.16],
      [7, 0, 'ice', 0.16],
      [8, 0, 'ice', 0.16],
      [9, 1, 'ice', 0.18],
      [10, 2, 'ice', 0.22],
      [10, 4, 'ice', 0.22],
      [12, 2, 'water', 0.55],
      [12, 4, 'water', 0.55],
      [12, 3, 'sand', 0.55],
    ],
    bumpers: [[9.35, 3.5, 0.44]],
  },

  // =========================================================================
  // 15 — As Catacumbas do Faraó (Difícil · Par 5 · Desert · Dogleg)
  // Labirinto ancestral em S: laje de entrada força tabela inicial; um portal
  // dourado oculto recompensa o ricochete cirúrgico na parede neon; a rota
  // principal atravessa a câmara do portão deslizante, o salão das pás e a
  // rampa do sarcófago rumo à câmara do tesouro.
  // =========================================================================
  {
    id: 15,
    name: 'As Catacumbas do Faraó',
    theme: 'desert',
    archetype: 'dogleg',
    par: 5,
    grid: [
      'T####..#####',
      '.####..###C#',
      '...###.###.#',
      '...#######.#',
      '...###..####',
      '...######...',
    ],
    chamfers: [
      [4, 0, 'NE'],
      [3, 5, 'SW'],
      [11, 0, 'NE'],
      [11, 4, 'SE'],
    ],
    walls: [[2.0, 0.0, 2.0, 1.35]],
    superWalls: [[4.86, 0.9, 4.86, 1.7]],
    portals: [[4.35, 0.55, 7.65, 0.55, 0xffe600]],
    movingWalls: [[6.5, 3.5, 0.21, Math.PI / 2, 0, 0.21, 1.7, 0]],
    sweepers: [[8, 3, 2.35, -1.0, 2]],
    ramps: [[8, 4, 1, 0, 1.2]],
    boosts: [[11, 3, 0, -1, 13.5]],
    surfaces: [
      [1, 0, 'sand', 0.45],
      [4, 3, 'water', 0.55],
      [9, 2, 'water', 0.55],
      [5, 5, 'sand', 0.5],
      [7, 0, 'sand', 0.55],
      [11, 0, 'sand', 0.5],
    ],
    bumpers: [[8.5, 1.5, 0.44]],
  },

  // =========================================================================
  // 16 — O Jardim das Comportas (Difícil · Par 5 · Meadow · Dogleg)
  // Terraços botânicos em cascata: duas comportas hidráulicas em fases
  // opostas abrem o corredor do turbo, uma brisa lateral ameaça jogar a bola
  // no canal antes do pátio do chafariz de 4 pás, com parede elástica no
  // fundo do green para tabelas técnicas.
  // =========================================================================
  {
    id: 16,
    name: 'O Jardim das Comportas',
    theme: 'meadow',
    archetype: 'dogleg',
    par: 5,
    grid: [
      'T####........',
      '.####........',
      '...#####.....',
      '......######.',
      '.......######',
      '........###C#',
    ],
    chamfers: [
      [4, 0, 'NE'],
      [3, 2, 'SW'],
      [7, 2, 'NE'],
      [11, 3, 'NE'],
      [12, 4, 'NE'],
      [12, 5, 'SE'],
      [8, 5, 'SW'],
    ],
    movingWalls: [
      [2.5, 0.5, 0.21, Math.PI / 2, 0, 0.21, 1.5, 0],
      [3.5, 1.75, 0.21, 0, 0.21, 0, 1.5, Math.PI],
    ],
    boosts: [[4, 2, 1, 0, 14.5]],
    fans: [[6, 2, 0, 1, 9.5]],
    sweepers: [[9, 4, 2.75, 0.85, 4]],
    superWalls: [[12.86, 4.2, 12.86, 5.4]],
    surfaces: [
      [1, 1, 'water', 0.55],
      [2, 1, 'sand', 0.55],
      [6, 3, 'water', 0.55],
      [7, 4, 'water', 0.55],
      [11, 3, 'water', 0.55],
      [8, 5, 'sand', 0.5],
      [12, 4, 'sand', 0.55],
    ],
    bumpers: [[10.65, 3.65, 0.44]],
  },

  // =========================================================================
  // 17 — O Pinball do Crepúsculo (Difícil · Par 4 · Sunset · Pinball)
  // Mesa de fliperama artesanal no mirante do pôr do sol: anteparas centrais
  // dividem a arena em galerias, lançador turbo no topo, bumerangues neon,
  // núcleo gravitacional no centro curvando trajetórias, postes simétricos
  // nas entradas dos canais e barra deslizante protegendo o dreno inferior.
  // =========================================================================
  {
    id: 17,
    name: 'O Pinball do Crepúsculo',
    theme: 'sunset',
    archetype: 'pinball',
    par: 4,
    grid: [
      '.#########.',
      '###########',
      'T#########C',
      '###########',
      '.#########.',
      '..#######..',
    ],
    chamfers: [
      [1, 0, 'NW'],
      [9, 0, 'NE'],
      [1, 4, 'SW'],
      [9, 4, 'SE'],
      [2, 5, 'SW'],
      [8, 5, 'SE'],
    ],
    walls: [
      [2.2, 1.5, 2.2, 3.5],
      [8.3, 1.65, 8.3, 3.35],
    ],
    superWalls: [
      [4.2, 1.3, 5.2, 0.7],
      [4.2, 3.7, 5.2, 4.3],
      [10.86, 1.25, 10.86, 1.95],
      [10.86, 3.05, 10.86, 3.75],
    ],
    boosts: [[3, 0, 1, 0, 16.0]],
    magnets: [[5.5, 2.5, 3.0, 11.0]],
    movingWalls: [[5.5, 4.65, 0.28, 0, 0.45, 0, 1.85, 0]],
    bumpers: [
      [3.6, 1.6, 0.46],
      [3.6, 3.4, 0.46],
      [7.1, 1.5, 0.46],
      [7.1, 3.5, 0.46],
    ],
    surfaces: [
      [5, 5, 'water', 0.45],
      [3, 5, 'sand', 0.5],
      [7, 5, 'sand', 0.5],
    ],
  },

  // =========================================================================
  // 18 — A Usina de Caramelo (Difícil · Par 5 · Candy · Ridge)
  // Linha de produção suspensa sobre tanques de calda: duas rampas ortogonais
  // (leste e sul) ligadas por um cotovelo refrigerado de gelo sob exaustão,
  // com tubo de entrega (portal) no setor norte acessível via portão
  // deslizante e tabela elástica.
  // =========================================================================
  {
    id: 18,
    name: 'A Usina de Caramelo',
    theme: 'candy',
    archetype: 'ridge',
    par: 5,
    grid: [
      'T##...#####',
      '###.###.###',
      '..#######.#',
      '.......####',
      '.......####',
      '.......####',
      '......###C#',
    ],
    chamfers: [
      [2, 0, 'NE'],
      [2, 2, 'SW'],
      [6, 0, 'NW'],
      [10, 0, 'NE'],
      [6, 6, 'SW'],
      [10, 6, 'SE'],
    ],
    boosts: [[2, 2, 1, 0, 14.5]],
    ramps: [
      [3, 2, 1, 0, 1.15],
      [8, 3, 0, 1, 1.2],
    ],
    portals: [[9.5, 0.5, 6.5, 6.5, 0x00e5ff]],
    movingWalls: [[7.5, 0.5, 0.21, Math.PI / 2, 0, 0.21, 1.75, 0]],
    superWalls: [[10.86, 0.2, 10.86, 0.85]],
    fans: [
      [8, 1, 0, -1, 9.0],
      [10, 4, -1, 0, 9.0],
    ],
    surfaces: [
      [4, 1, 'water', 0.42],
      [6, 1, 'water', 0.42],
      [7, 2, 'ice', 0.16],
      [8, 2, 'ice', 0.16],
      [8, 1, 'ice', 0.16],
      [9, 1, 'ice', 0.16],
      [7, 3, 'water', 0.45],
      [7, 4, 'water', 0.45],
      [9, 3, 'water', 0.42],
      [9, 4, 'water', 0.42],
      [7, 5, 'sand', 0.5],
      [10, 6, 'sand', 0.55],
    ],
    bumpers: [[7.5, 6.5, 0.44]],
  },

  // =========================================================================
  // 19 — A Fortaleza Polar (Difícil · Par 6 · Glacier · Arena)
  // Cidadela ártica em orientação norte-sul ao redor de um lago congelado:
  // repulsor na praça de entrada divide o ataque entre o Bastião Oeste
  // (turbo + rampa), a Passarela Central de alto risco (gelo, vento cruzado
  // e hélice sobre o lago) e o Bastião Leste (gelo, portão deslizante e
  // muralha elástica), todos convergindo na torre sul.
  // =========================================================================
  {
    id: 19,
    name: 'A Fortaleza Polar',
    theme: 'glacier',
    archetype: 'arena',
    par: 6,
    grid: [
      '.....#T#.....',
      '.###########.',
      '###...#...###',
      '###..###..###',
      '###...#...###',
      '.###########.',
      '.....#C#.....',
    ],
    chamfers: [
      [1, 1, 'NW'],
      [11, 1, 'NE'],
      [1, 5, 'SW'],
      [11, 5, 'SE'],
      [5, 6, 'SW'],
      [7, 6, 'SE'],
    ],
    magnets: [[6.5, 1.65, 2.2, -10.5]],
    boosts: [[1, 1, 0, 1, 14.0]],
    ramps: [[1, 2, 0, 1, 1.2]],
    fans: [[6, 2, 1, 0, 8.5]],
    sweepers: [[6, 3, 2.2, 1.1, 2]],
    movingWalls: [[11.0, 3.5, 0.28, 0, 0.5, 0, 1.75, 0]],
    superWalls: [[12.86, 2.2, 12.86, 4.8]],
    surfaces: [
      [3, 1, 'ice', 0.18],
      [4, 1, 'ice', 0.18],
      [8, 1, 'ice', 0.18],
      [9, 1, 'ice', 0.18],
      [6, 2, 'ice', 0.16],
      [6, 3, 'ice', 0.16],
      [6, 4, 'ice', 0.16],
      [5, 3, 'water', 0.45],
      [7, 3, 'water', 0.45],
      [0, 3, 'water', 0.5],
      [2, 3, 'sand', 0.55],
      [10, 3, 'water', 0.55],
      [11, 2, 'ice', 0.16],
      [11, 3, 'ice', 0.16],
      [11, 4, 'ice', 0.16],
      [5, 6, 'sand', 0.55],
      [7, 6, 'sand', 0.55],
    ],
    bumpers: [
      [5.35, 5.55, 0.44],
      [7.65, 5.55, 0.44],
    ],
  },

  // =========================================================================
  // 20 — A Câmara do Infinito (Difícil · Par 6 · Night · Fork)
  // Templo cósmico em três atos: comporta de entrada, escolha entre a Ala
  // das Estrelas (gelo, turbo e portal de dobra direto ao santuário) e a
  // Forja Gravitacional (rampa, vento contrário, tabela elástica e portão),
  // culminando no Santuário do Infinito guardado por hélices gêmeas, repulsor
  // frontal e espelho cósmico atrás do buraco.
  // =========================================================================
  {
    id: 20,
    name: 'A Câmara do Infinito',
    theme: 'night',
    archetype: 'fork',
    par: 6,
    grid: [
      '...######.....',
      '...#....#..###',
      'T###....#..###',
      '.###....####C#',
      '...#....#..###',
      '...#....#..###',
      '...######.....',
    ],
    chamfers: [
      [3, 0, 'NW'],
      [8, 0, 'NE'],
      [3, 6, 'SW'],
      [8, 6, 'SE'],
      [13, 1, 'NE'],
      [13, 5, 'SE'],
    ],
    movingWalls: [
      [2.2, 2.5, 0.22, Math.PI / 2, 0, 0.25, 1.65, 0],
      [8.5, 4.5, 0.21, 0, 0.21, 0, 1.75, 1.1],
    ],
    magnets: [
      [3.5, 1.5, 2.1, 8.5],
      [11.5, 3.5, 1.8, -8.5],
    ],
    boosts: [
      [7, 0, 1, 0, 15.5],
      [9, 3, 1, 0, 14.5],
    ],
    portals: [[8.45, 0.55, 11.55, 1.55, 0x00e5ff]],
    ramps: [[4, 6, 1, 0, 1.25]],
    fans: [[7, 6, -1, 0, 9.0]],
    superWalls: [
      [8.86, 5.15, 8.86, 6.2],
      [13.86, 2.55, 13.86, 4.45],
    ],
    sweepers: [
      [12, 2, 1.85, 1.05, 2],
      [12, 4, 1.85, -1.05, 2],
    ],
    surfaces: [
      [4, 0, 'ice', 0.16],
      [5, 0, 'ice', 0.16],
      [6, 0, 'ice', 0.16],
      [11, 2, 'water', 0.55],
      [11, 4, 'water', 0.55],
      [13, 2, 'sand', 0.55],
      [13, 4, 'sand', 0.55],
    ],
    bumpers: [
      [13.2, 1.55, 0.42],
      [13.2, 5.45, 0.42],
    ],
  },
  ...COURSES_21_40,
];
