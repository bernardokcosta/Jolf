import { describe, expect, it } from 'vitest';
import {
  generateHole,
  gridSizeForIndex,
  trapCountForIndex,
  validateHolePath,
} from './generator.js';
import { heightAt, surfaceAt } from './hole.js';

describe('generateHole', () => {
  it('é determinística: mesma seed + índice = mesmo buraco', () => {
    for (const seed of ['seed-42', 'alpha', 'beta']) {
      for (const index of [1, 3, 6]) {
        const a = generateHole(seed, index);
        const b = generateHole(seed, index);
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      }
    }
  });

  it('par varia entre seeds (fórmula não satura numa constante)', () => {
    const pars = new Set<string>();
    for (let i = 0; i < 40; i++) pars.add(String(generateHole(`par-${i}`, 3).par));
    expect(pars.size).toBeGreaterThanOrEqual(3);
  });

  it('cup nunca nasce sobre armadilha ou bloco de altura', () => {
    for (const seed of ['cup-1', 'cup-2', 'cup-3', 'cup-4', 'cup-5']) {
      for (const index of [1, 4, 6, 8]) {
        const { hole } = generateHole(seed, index);
        expect(heightAt(hole, hole.cup.pos.x, hole.cup.pos.z)).toBe(0);
        expect(surfaceAt(hole, hole.cup.pos.x, hole.cup.pos.z)).not.toBe('water');
      }
    }
  });

  it('seeds diferentes geram buracos diferentes', () => {
    const layouts = new Set(
      ['alpha', 'beta', 'gamma', 'delta'].map((s) =>
        JSON.stringify(generateHole(s, 2).hole),
      ),
    );
    expect(layouts.size).toBeGreaterThan(1);
  });

  it('gera buracos válidos (tee/cup dentro, caminho BFS existe, par 2..12)', () => {
    for (const seed of ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']) {
      for (const index of [1, 2, 3, 5, 8]) {
        const { hole, par } = generateHole(seed, index);
        expect(validateHolePath(hole)).toBe(true);
        expect(hole.tee.x).toBeGreaterThanOrEqual(hole.bounds.minX);
        expect(hole.tee.x).toBeLessThanOrEqual(hole.bounds.maxX);
        expect(hole.cup.pos.x).toBeGreaterThanOrEqual(hole.bounds.minX);
        expect(hole.cup.pos.x).toBeLessThanOrEqual(hole.bounds.maxX);
        expect(hole.cup.pos).not.toEqual(hole.tee);
        expect(par).toBeGreaterThanOrEqual(2);
        expect(par).toBeLessThanOrEqual(9);
        // Perímetro fechado pelas 4 paredes externas.
        expect(hole.walls.length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('armadilhas respeitam a curva de dificuldade por índice', () => {
    expect(trapCountForIndex(1)).toBe(1);
    expect(trapCountForIndex(3)).toBe(2);
    expect(trapCountForIndex(5)).toBe(3);
    expect(trapCountForIndex(20)).toBe(3);
    const late = generateHole('dif-1', 6);
    expect(late.trapTypes.length).toBeGreaterThanOrEqual(1);
    // Índices altos não ficam menores que o índice 1 em grade+trapas somados.
    expect(gridSizeForIndex(6).width).toBeGreaterThanOrEqual(gridSizeForIndex(1).width);
  });

  it('trapTypes correspondem às estruturas no Hole', () => {
    for (const seed of ['c1', 'c2', 'c3', 'c4']) {
      for (const index of [1, 3, 6]) {
        const { hole, trapTypes } = generateHole(seed, index);
        const count = (k: string) => trapTypes.filter((t) => t === k).length;
        expect(hole.bumpers.length).toBe(count('bumper'));
        expect(hole.fans.length).toBe(count('fan'));
        expect(hole.sweepers.length).toBe(count('sweeper'));
        const surfaces = hole.surfaces.map((s) => s.surface);
        expect(surfaces.filter((s) => s === 'sand').length).toBe(count('sand'));
        expect(surfaces.filter((s) => s === 'ice').length).toBe(count('ice'));
        expect(surfaces.filter((s) => s === 'water').length).toBe(count('water'));
        if (count('ramp') > 0) {
          expect(hole.heights.length).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('buraco gerado é simulável pela engine até um desfecho', () => {
    const { hole } = generateHole('sim-1', 2);
    // Import dinâmico para não criar ciclo de imports no arquivo de teste.
    return import('./simulate.js').then(({ simulateShot }) => {
      const r = simulateShot(hole, hole.tee, 0.4, 0.5);
      expect(['rest', 'holed', 'water', 'timeout']).toContain(r.outcome);
      expect(r.trajectory.length).toBeGreaterThan(1);
    });
  });
});
