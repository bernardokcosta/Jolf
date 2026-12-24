import { describe, expect, it } from 'vitest';
import { heightAt, type Hole } from './hole.js';
import { buildBlueprintHole, COURSES_100 } from './courses.js';
import { BALL_RADIUS, movingWallSegment, simulateShot, WALL_HALF_WIDTH } from './simulate.js';
import type { Point2 } from './types.js';

function baseHole(overrides: Partial<Hole> = {}): Hole {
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

const FULL: Hole = baseHole({
  surfaces: [{ rect: { minX: 0, maxX: 40, minZ: 0, maxZ: 12 }, surface: 'ice' }],
});

describe('simulateShot', () => {
  it('é determinística: mesma entrada, mesma saída', () => {
    const hole = baseHole({
      walls: [{ a: { x: 10, z: 0 }, b: { x: 10, z: 12 } }],
    });
    const a = simulateShot(hole, { x: 2, z: 6 }, 0.3, 0.5);
    const b = simulateShot(hole, { x: 2, z: 6 }, 0.3, 0.5);
    expect(a).toEqual(b);
    expect(a.trajectory[0]).toEqual({ x: 2, z: 6 });
  });

  it('potência zero termina em repouso no tee', () => {
    const r = simulateShot(baseHole(), { x: 2, z: 6 }, 1, 0);
    expect(r.outcome).toBe('rest');
    expect(r.steps).toBe(0);
    expect(r.endPos).toEqual({ x: 2, z: 6 });
  });

  it('rejeita entrada não finita', () => {
    expect(() => simulateShot(baseHole(), { x: 2, z: 6 }, Number.NaN, 0.5)).toThrow();
    expect(() => simulateShot(baseHole(), { x: 2, z: 6 }, 0, Number.POSITIVE_INFINITY)).toThrow();
  });

  it('quica numa parede e volta', () => {
    const hole = baseHole({ walls: [{ a: { x: 10, z: 0 }, b: { x: 10, z: 12 } }] });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.75);
    const maxX = Math.max(...r.trajectory.map((p) => p.x));
    expect(maxX).toBeLessThan(10.3);
    expect(maxX).toBeGreaterThan(9.5);
    expect(r.endPos.x).toBeLessThan(9);
  });

  it('atrito: areia para perto, gelo desliza longe', () => {
    const mk = (surface: 'sand' | 'grass' | 'ice') =>
      baseHole({
        surfaces: [{ rect: FULL.bounds, surface }],
        bounds: { minX: 0, maxX: 60, minZ: 0, maxZ: 12 },
      });
    const sand = simulateShot(mk('sand'), { x: 2, z: 6 }, 0, 0.54);
    const grass = simulateShot(mk('grass'), { x: 2, z: 6 }, 0, 0.54);
    const ice = simulateShot(mk('ice'), { x: 2, z: 6 }, 0, 0.54);
    expect(sand.endPos.x).toBeLessThan(grass.endPos.x);
    expect(ice.endPos.x).toBeGreaterThan(grass.endPos.x + 10);
  });

  it('ventilador empurra a bolinha para o lado', () => {
    const hole = baseHole({
      fans: [
        {
          rect: { minX: 8, maxX: 20, minZ: 0, maxZ: 12 },
          dir: { x: 0, z: -1 },
          force: 14,
        },
      ],
    });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.8);
    expect(r.endPos.z).toBeLessThan(4);
  });

  it('bumper devolve a bola com impulso mínimo', () => {
    const shot = { x: 2, z: 6 };
    const plain = simulateShot(baseHole(), shot, 0, 0.75);
    const withBumper = simulateShot(
      baseHole({ bumpers: [{ pos: { x: 10, z: 6 }, radius: 0.5, power: 10 }] }),
      shot,
      0,
      0.75,
    );
    expect(withBumper.endPos.x).toBeLessThan(plain.endPos.x - 3);
  });

  it('cai no buraco com velocidade baixa', () => {
    const hole = baseHole({ cup: { pos: { x: 8, z: 6 }, radius: 0.45, captureSpeed: 5 } });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.5);
    expect(r.outcome).toBe('holed');
    expect(r.endPos).toEqual({ x: 8, z: 6 });
    // A trajetória sempre termina no endPos (inclusive o centro do cup).
    expect(r.trajectory[r.trajectory.length - 1]).toEqual(r.endPos);
  });

  it('tacada fraca que para dentro do raio do buraco também emboca', () => {
    const hole = baseHole({ cup: { pos: { x: 4, z: 6 }, radius: 0.45, captureSpeed: 5 } });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.27);
    expect(r.outcome).toBe('holed');
  });

  it('passa raspando pelo buraco com velocidade alta (lip-out)', () => {
    const hole = baseHole({ cup: { pos: { x: 8, z: 6 }, radius: 0.45, captureSpeed: 5 } });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.95);
    expect(r.outcome).not.toBe('holed');
    const minCupDist = Math.min(
      ...r.trajectory.map((p) => Math.hypot(p.x - 8, p.z - 6)),
    );
    expect(minCupDist).toBeLessThan(0.35);
    expect(r.endPos.x).toBeGreaterThan(11);
  });

  it('água encerra a tacada na entrada da zona', () => {
    const hole = baseHole({
      surfaces: [
        { rect: { minX: 10, maxX: 12, minZ: 0, maxZ: 12 }, surface: 'water' },
      ],
    });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.8);
    expect(r.outcome).toBe('water');
    expect(r.endPos.x).toBeGreaterThanOrEqual(9.8);
    expect(r.endPos.x).toBeLessThan(11);
  });

  it('rampa: sobe, perde velocidade e volta', () => {
    const hole = baseHole({
      heights: [
        {
          rect: { minX: 6, maxX: 14, minZ: 0, maxZ: 12 },
          height0: 0,
          gradX: 0.5,
          gradZ: 0,
        },
      ],
    });
    expect(heightAt(hole, 10, 6)).toBeCloseTo(2);
    expect(heightAt(hole, 2, 6)).toBe(0);

    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.68);
    const maxX = Math.max(...r.trajectory.map((p) => p.x));
    expect(maxX).toBeGreaterThan(8);
    expect(r.endPos.x).toBeLessThan(6.5);
  });

  it('não atravessa parede nem em potência máxima (anti-tunneling)', () => {
    const hole = baseHole({ walls: [{ a: { x: 10, z: 0 }, b: { x: 10, z: 12 } }] });
    for (let i = 0; i < 50; i++) {
      const startX = 2 + i * 0.00133;
      const r = simulateShot(hole, { x: startX, z: 6 }, 0, 1);
      const maxX = Math.max(...r.trajectory.map((p) => p.x));
      expect(maxX).toBeLessThan(10.25);
      expect(r.endPos.x).toBeLessThan(10);
    }
  });

  it('vento empurrando contra a parede assenta em repouso (sem timeout)', () => {
    const hole = baseHole({
      walls: [{ a: { x: 0, z: 2 }, b: { x: 20, z: 2 } }],
      fans: [
        {
          rect: { minX: 0, maxX: 20, minZ: 0, maxZ: 12 },
          dir: { x: 0, z: -1 },
          force: 14,
        },
      ],
    });
    const r = simulateShot(hole, { x: 10, z: 6 }, -Math.PI / 2, 0.3);
    expect(r.outcome).toBe('rest');
    expect(r.steps).toBeLessThan(3600);
    expect(r.endPos.z).toBeCloseTo(2 + BALL_RADIUS + WALL_HALF_WIDTH, 2);
  });

  it('vale em V: oscilação amortecida assenta no fundo', () => {
    const hole = baseHole({
      heights: [
        { rect: { minX: 0, maxX: 10, minZ: 0, maxZ: 12 }, height0: 4, gradX: -0.4, gradZ: 0 },
        { rect: { minX: 10, maxX: 20, minZ: 0, maxZ: 12 }, height0: 0, gradX: 0.4, gradZ: 0 },
      ],
    });
    const r = simulateShot(hole, { x: 8, z: 6 }, 0, 0.15);
    expect(r.outcome).toBe('rest');
    expect(r.steps).toBeLessThan(3600);
    expect(Math.abs(r.endPos.x - 10)).toBeLessThan(1.2);
    expect(r.trajectory[r.trajectory.length - 1]).toEqual(r.endPos);
  });

  it('rampa suave de gelo: sobe ao ápice e escorrega de volta (sem assentamento falso)', () => {
    const hole = baseHole({
      bounds: { minX: 0, maxX: 40, minZ: 0, maxZ: 12 },
      cup: { pos: { x: 39, z: 11 }, radius: 0.45, captureSpeed: 5 },
      surfaces: [
        { rect: { minX: 0, maxX: 30, minZ: 0, maxZ: 12 }, surface: 'ice' },
      ],
      heights: [
        { rect: { minX: 6, maxX: 30, minZ: 0, maxZ: 12 }, height0: 0, gradX: 0.07, gradZ: 0 },
      ],
    });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.45);
    const maxX = Math.max(...r.trajectory.map((p) => p.x));
    expect(maxX).toBeGreaterThan(15);
    expect(r.outcome).toBe('rest');
    expect(r.endPos.x).toBeLessThan(6);
  });

  it('rampa de grama no limite do assentamento também volta', () => {
    const hole = baseHole({
      bounds: { minX: 0, maxX: 40, minZ: 0, maxZ: 12 },
      cup: { pos: { x: 39, z: 11 }, radius: 0.45, captureSpeed: 5 },
      heights: [
        { rect: { minX: 6, maxX: 30, minZ: 0, maxZ: 12 }, height0: 0, gradX: 0.34, gradZ: 0 },
      ],
    });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 1.0);
    const maxX = Math.max(...r.trajectory.map((p) => p.x));
    expect(maxX).toBeGreaterThan(16);
    expect(r.outcome).toBe('rest');
    expect(r.endPos.x).toBeLessThan(6.5);
  });

  it('varredor bloqueia e reflete a bolinha', () => {
    const hole = baseHole({
      sweepers: [
        {
          center: { x: 10, z: 6 },
          length: 3,
          angle0: Math.PI / 2,
          angularSpeed: 0,
        },
      ],
    });
    const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.8);
    const maxX = Math.max(...r.trajectory.map((p) => p.x));
    expect(maxX).toBeLessThan(10.3);
    expect(r.endPos.x).toBeLessThan(9);
  });

  it('colisão bola-bola empurra a bola do amiguinho e transfere momento', () => {
    const hole = baseHole();
    const res = simulateShot(
      hole,
      { x: 2, z: 5 },
      0,
      0.7,
      [{ userId: 'amigo', pos: { x: 4, z: 5 } }],
    );
    expect(res.otherBalls).toBeDefined();
    const amigo = res.otherBalls!.amigo!;
    expect(amigo.endPos.x).toBeGreaterThan(6);
    expect(amigo.trajectory.length).toBeGreaterThan(5);
    // A bola que bateu perde momento ao colidir de frente com a bola parada.
    expect(res.endPos.x).toBeLessThan(amigo.endPos.x);
  });

  it('boost pad acelera a bola na direção configurada', () => {
    const plain = baseHole();
    const boosted: Hole = baseHole({
      boosts: [{ rect: { minX: 2.5, maxX: 5.5, minZ: 3.5, maxZ: 8.5 }, dir: { x: 1, z: 0 }, speed: 16 }],
    });
    const rPlain = simulateShot(plain, { x: 1.5, z: 6 }, 0, 0.25);
    const rBoost = simulateShot(boosted, { x: 1.5, z: 6 }, 0, 0.25);
    expect(rBoost.endPos.x).toBeGreaterThan(rPlain.endPos.x + 2);
  });

  it('portal teleporta a bola de A para B mantendo o momento', () => {
    const hole: Hole = baseHole({
      portals: [{ a: { x: 4, z: 6 }, b: { x: 14, z: 6 }, radius: 0.7, color: 0x00e5ff }],
    });
    const res = simulateShot(hole, { x: 1.5, z: 6 }, 0, 0.4);
    expect(res.endPos.x).toBeGreaterThan(14.5);
  });

  it('movingWall bloqueia e rebate a bola em sua posição atual no clock', () => {
    const hole: Hole = baseHole({
      movingWalls: [
        {
          center: { x: 6, z: 6 },
          halfLength: 2.0,
          angle: Math.PI / 2,
          axis: { x: 0, z: 0 },
          speed: 1,
          phase: 0,
        },
      ],
    });
    const res = simulateShot(hole, { x: 2, z: 6 }, 0, 0.7);
    expect(res.endPos.x).toBeLessThan(6);
  });

  it('magnet atrator curva nitidamente a trajetória da bola e assenta sem timeout', () => {
    const plain = baseHole();
    const withMagnet = baseHole({
      magnets: [{ pos: { x: 8, z: 4.4 }, radius: 2.8, strength: 10 }],
    });
    const rPlain = simulateShot(plain, { x: 2, z: 6 }, 0, 0.55);
    const rMag = simulateShot(withMagnet, { x: 2, z: 6 }, 0, 0.55);
    expect(rMag.outcome).toBe('rest');
    // A bola deve ser puxada nitidamente na direção do núcleo (z < 5.0 vs z = 6.0 sem magnet).
    expect(rMag.endPos.z).toBeLessThan(rPlain.endPos.z - 0.8);
  });

  it('magnet repulsor desvia nitidamente a bola para fora do raio', () => {
    const plain = baseHole();
    const withRepulsor = baseHole({
      magnets: [{ pos: { x: 8, z: 5.2 }, radius: 2.8, strength: -10 }],
    });
    const rPlain = simulateShot(plain, { x: 2, z: 6 }, 0, 0.55);
    const rRep = simulateShot(withRepulsor, { x: 2, z: 6 }, 0, 0.55);
    expect(rRep.outcome).toBe('rest');
    // O repulsor em z=5.2 empurra a bola (que passa em z=6.0) fortemente para +z.
    expect(rRep.endPos.z).toBeGreaterThan(rPlain.endPos.z + 0.8);
  });

  describe('morros: lateral sólida, frente livre', () => {
    const G = 1 / 4;
    // Sobe em +x (4..8), platô (8..12), desce (12..16); z 4..8. Chão plano em volta.
    const hill = baseHole({
      cup: { pos: { x: 19, z: 11 }, radius: 0.45, captureSpeed: 5 },
      heights: [
        { rect: { minX: 4, maxX: 8, minZ: 4, maxZ: 8 }, height0: 0, gradX: G, gradZ: 0 },
        { rect: { minX: 8, maxX: 12, minZ: 4, maxZ: 8 }, height0: 1, gradX: 0, gradZ: 0 },
        { rect: { minX: 12, maxX: 16, minZ: 4, maxZ: 8 }, height0: 1, gradX: -G, gradZ: 0 },
      ],
    });
    const maxHeight = (r: { trajectory: { x: number; z: number }[] }): number =>
      Math.max(...r.trajectory.map((p) => heightAt(hill, p.x, p.z)));

    it('bola que chega pela lateral quica em vez de escalar', () => {
      for (const power of [0.3, 0.6, 1]) {
        for (const x of [7, 10, 13]) {
          const r = simulateShot(hill, { x, z: 1.5 }, Math.PI / 2, power);
          expect(maxHeight(r), `x=${x} power=${power}`).toBe(0);
          expect(r.endPos.z).toBeLessThan(4);
        }
      }
    });

    it('o mesmo vale com outras bolas em jogo e para a bola empurrada', () => {
      const r = simulateShot(hill, { x: 10, z: 0.5 }, Math.PI / 2, 0.8, [
        { userId: 'amigo', pos: { x: 10, z: 2 } },
      ]);
      expect(maxHeight(r)).toBe(0);
      expect(maxHeight(r.otherBalls!.amigo!)).toBe(0);
    });

    it('subir pela frente da rampa continua funcionando', () => {
      const r = simulateShot(hill, { x: 2, z: 6 }, 0, 0.9);
      expect(maxHeight(r)).toBeCloseTo(1);
      expect(r.endPos.x).toBeGreaterThan(8);
    });

    it('quem está em cima cai livremente pela borda', () => {
      const r = simulateShot(hill, { x: 10, z: 6 }, Math.PI / 2, 0.5);
      expect(r.endPos.z).toBeGreaterThan(8);
      expect(heightAt(hill, r.endPos.x, r.endPos.z)).toBe(0);
    });
  });

  describe('bolas sobrepostas no início da tacada', () => {
    it('só a bola de quem bate se move, em qualquer direção e deslocamento', () => {
      for (const off of [0, 0.18, 0.3]) {
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4;
          const other = { x: 10 + off, z: 6 };
          const alone = simulateShot(baseHole(), { x: 10, z: 6 }, angle, 0.3);
          const r = simulateShot(baseHole(), { x: 10, z: 6 }, angle, 0.3, [
            { userId: 'b', pos: other },
          ]);
          expect(r.otherBalls).toBeUndefined();
          expect(r.endPos.x).toBeCloseTo(alone.endPos.x, 6);
          expect(r.endPos.z).toBeCloseTo(alone.endPos.z, 6);
        }
      }
    });

    it('depois de se separarem, voltam a colidir', () => {
      const hole = baseHole({ walls: [{ a: { x: 12, z: 0 }, b: { x: 12, z: 12 } }] });
      const r = simulateShot(hole, { x: 10, z: 6 }, 0, 0.7, [
        { userId: 'b', pos: { x: 9.9, z: 6 } },
      ]);
      expect(r.otherBalls?.b?.endPos.x).toBeLessThan(9.5);
    });
  });

  describe('contato com peças fixas', () => {
    const TOUCH = BALL_RADIUS + WALL_HALF_WIDTH;
    const segDist = (p: Point2, a: Point2, b: Point2): number => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
    };

    it('a bola nunca entra na espessura desenhada da parede, em nenhuma fase', () => {
      for (const bp of COURSES_100) {
        const { hole } = buildBlueprintHole(bp);
        for (let i = 0; i < 12; i++) {
          const r = simulateShot(hole, hole.tee, (i * Math.PI) / 6 + 0.1, 0.4 + (i % 3) * 0.3, undefined, i);
          for (const p of r.trajectory) {
            for (const w of hole.walls) {
              const d = segDist(p, w.a, w.b);
              if (d < TOUCH - 1e-6) expect.fail(`fase ${bp.id}: ${(TOUCH - d).toFixed(3)} dentro da parede`);
            }
          }
        }
      }
    });

    it('a emenda de paredes alinhadas não desvia a bola', () => {
      const one = baseHole({ walls: [{ a: { x: 0, z: 2 }, b: { x: 20, z: 2 } }] });
      const left = { a: { x: 0, z: 2 }, b: { x: 10, z: 2 } };
      const right = { a: { x: 10, z: 2 }, b: { x: 20, z: 2 } };
      for (const walls of [[left, right], [right, left]]) {
        for (let i = 0; i <= 80; i++) {
          for (const angle of [-0.6, -1, -Math.PI / 2, -2.2]) {
            const start = { x: 9 + i * 0.025 - Math.cos(angle) * 3, z: 2.4 - Math.sin(angle) * 3 };
            const a = simulateShot(one, start, angle, 0.8).endPos;
            const b = simulateShot(baseHole({ walls }), start, angle, 0.8).endPos;
            expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
          }
        }
      }
    });

    it('batida centrada na ponta de uma parede volta na mesma linha', () => {
      const hole = baseHole({ walls: [{ a: { x: 10, z: 6 }, b: { x: 16, z: 6 } }] });
      for (let i = 0; i < 20; i++) {
        const r = simulateShot(hole, { x: 5 + i * 0.013, z: 6 }, 0, 0.8);
        expect(Math.max(...r.trajectory.map((p) => p.x))).toBeLessThanOrEqual(10 - TOUCH + 1e-9);
        expect(r.endPos.z).toBeCloseTo(6, 6);
      }
    });

    it('quina côncava devolve a bola sem prendê-la nem deixá-la sair', () => {
      const hole = baseHole({
        walls: [
          { a: { x: 10, z: 0 }, b: { x: 10, z: 10 } },
          { a: { x: 0, z: 10 }, b: { x: 10, z: 10 } },
        ],
      });
      for (let i = 0; i < 20; i++) {
        const r = simulateShot(hole, { x: 6, z: 6 + i * 0.01 }, Math.PI / 4, 1);
        for (const p of r.trajectory) {
          expect(p.x).toBeLessThanOrEqual(10 - TOUCH + 1e-6);
          expect(p.z).toBeLessThanOrEqual(10 - TOUCH + 1e-6);
        }
        expect(r.endPos.x).toBeLessThan(8);
      }
    });
  });

  it('bola que já parou nesta tacada continua sólida para as outras', () => {
    // 'perto' é empurrada e para; 'longe' quica na parede e volta por cima dela.
    const hole = baseHole({ walls: [{ a: { x: 12, z: 0 }, b: { x: 12, z: 12 } }] });
    for (let i = 0; i < 60; i++) {
      const r = simulateShot(hole, { x: 2, z: 6 }, 0, 0.5 + i * 0.008, [
        { userId: 'perto', pos: { x: 6, z: 6 } },
        { userId: 'longe', pos: { x: 9, z: 6 } },
      ]);
      const all = [r.trajectory, ...Object.values(r.otherBalls ?? {}).map((o) => o.trajectory)];
      for (let k = 0; k < r.trajectory.length - 1; k++) {
        for (let a = 0; a < all.length; a++) {
          for (let b = a + 1; b < all.length; b++) {
            const p = all[a]![k];
            const q = all[b]![k];
            if (p && q) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(BALL_RADIUS * 2 - 0.03);
          }
        }
      }
    }
  });

  it('a bola nunca para no caminho de um portão em movimento', () => {
    const gate = {
      center: { x: 8, z: 6 },
      halfLength: 0.84,
      angle: Math.PI / 2,
      axis: { x: 0, z: 1.8 },
      speed: 1.35,
      phase: 0,
    };
    const hole = baseHole({ movingWalls: [gate] });
    let rests = 0;
    for (let i = 0; i < 80; i++) {
      const r = simulateShot(hole, { x: 3, z: 4 + (i % 8) * 0.5 }, 0, 0.38 + (i % 10) * 0.01, undefined, i * 0.37);
      if (r.outcome !== 'rest') continue;
      rests++;
      for (let t = 0; t < 5; t += 0.02) {
        const seg = movingWallSegment(gate, t);
        const z = Math.max(seg.a.z, Math.min(seg.b.z, r.endPos.z));
        expect(Math.hypot(r.endPos.x - seg.a.x, r.endPos.z - z)).toBeGreaterThan(BALL_RADIUS + 0.16 - 0.01);
      }
    }
    expect(rests).toBeGreaterThan(60);
  });
});
