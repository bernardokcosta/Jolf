import { BALL_RADIUS, buildBlueprintHole, COURSES_100, simulateShot, WALL_HALF_WIDTH, type Hole, type Point2 } from '@jolf/engine';
import { describe, expect, it } from 'vitest';
import { collectHatPlanes, createHatPlanes, MAX_HAT_PLANES, type HatPlanes } from './hatClearance';

function mkHole(overrides: Partial<Hole> = {}): Hole {
  return {
    bounds: { minX: 0, maxX: 20, minZ: 0, maxZ: 12 },
    tee: { x: 2, z: 6 },
    cup: { pos: { x: 18, z: 6 }, radius: 0.45, captureSpeed: 5 },
    walls: [],
    bumpers: [],
    fans: [],
    surfaces: [],
    heights: [],
    sweepers: [],
    ...overrides,
  };
}

const TOUCH = BALL_RADIUS + WALL_HALF_WIDTH;

/** Um ponto do chapéu, relativo à bola, é permitido por todos os planos? */
function allowed(p: HatPlanes, x: number, z: number): boolean {
  for (let i = 0; i < p.count; i++) {
    const pl = p.planes[i]!;
    if (pl.x * x + pl.y * z < -pl.z) return false;
  }
  return true;
}

function segDist(p: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

describe('collectHatPlanes', () => {
  it('bola encostada limita o chapéu à face da parede; longe não limita nada', () => {
    const hole = mkHole({ walls: [{ a: { x: 10, z: 0 }, b: { x: 10, z: 12 } }] });
    const out = createHatPlanes();
    collectHatPlanes(hole, 10 - TOUCH, 6, 0, 0, [], out);
    expect(out.count).toBe(1);
    expect(out.planes[0]!.x).toBeCloseTo(-1);
    expect(out.planes[0]!.z).toBeLessThan(BALL_RADIUS);
    expect(out.planes[0]!.z).toBeGreaterThan(BALL_RADIUS - 0.03);
    collectHatPlanes(hole, 8, 6, 0, 0, [], out);
    expect(out.count).toBe(0);
  });

  it('chapéu que passa por cima da parede não é dobrado', () => {
    const hole = mkHole({ walls: [{ a: { x: 10, z: 0 }, b: { x: 10, z: 12 } }] });
    const out = createHatPlanes();
    collectHatPlanes(hole, 10 - TOUCH, 6, 1, 0, [], out);
    expect(out.count).toBe(0);
  });

  it('chapéus vizinhos dividem o espaço, mas bolas empilhadas não se esmagam', () => {
    const out = createHatPlanes();
    collectHatPlanes(mkHole(), 5, 5, 0, 0, [{ x: 5.44, z: 5, bottomY: 0 }], out);
    expect(out.count).toBe(1);
    expect(out.planes[0]!.z).toBeLessThan(0.22);
    collectHatPlanes(mkHole(), 5, 5, 0, 0, [{ x: 5.18, z: 5, bottomY: 0 }], out);
    expect(out.count).toBe(0);
  });

  it('em todas as fases, nenhum ponto permitido do chapéu cai dentro de uma parede', () => {
    const out = createHatPlanes();
    let near = 0;
    for (const bp of COURSES_100) {
      const { hole } = buildBlueprintHole(bp);
      for (let s = 0; s < 8; s++) {
        const r = simulateShot(hole, hole.tee, s * 0.79 + 0.1, 0.8, undefined, s);
        for (let k = 0; k < r.trajectory.length; k += 3) {
          const ball = r.trajectory[k]!;
          const walls = hole.walls.filter((w) => segDist(ball, w.a, w.b) < 0.65);
          if (walls.length === 0) continue;
          near++;
          // Base bem baixa: paredes são sempre mais altas que o chapéu.
          collectHatPlanes(hole, ball.x, ball.z, 0, s + k / 60, [], out);
          expect(out.count).toBeLessThanOrEqual(MAX_HAT_PLANES);
          for (let a = 0; a < 24; a++) {
            for (const rad of [0.25, 0.36, 0.49]) {
              const dx = Math.cos((a * Math.PI) / 12) * rad;
              const dz = Math.sin((a * Math.PI) / 12) * rad;
              if (!allowed(out, dx, dz)) continue;
              for (const w of walls) {
                const d = segDist({ x: ball.x + dx, z: ball.z + dz }, w.a, w.b);
                if (d < WALL_HALF_WIDTH) expect.fail(`fase ${bp.id}: chapéu dentro da parede`);
              }
            }
          }
        }
      }
    }
    expect(near).toBeGreaterThan(500);
  });
});
