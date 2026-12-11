import { describe, expect, it } from 'vitest';
import { SeededRng, hashSeed } from './rng.js';

describe('SeededRng', () => {
  it('produz a mesma sequência para a mesma seed', () => {
    const a = new SeededRng('julf-hole-1');
    const b = new SeededRng('julf-hole-1');
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produz sequências diferentes para seeds diferentes', () => {
    const a = new SeededRng(1);
    const b = new SeededRng(2);
    expect(a.next()).not.toBe(b.next());
  });

  it('next() fica em [0, 1)', () => {
    const rng = new SeededRng(42);
    for (let i = 0; i < 1000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int() respeita os limites inclusivos', () => {
    const rng = new SeededRng('bounds');
    for (let i = 0; i < 1000; i++) {
      const v = rng.int(3, 7);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
    }
  });

  it('confere com o mulberry32 de referência ao longo de muitas chamadas', () => {
    // Referência canônica com truncate de 32 bits a cada soma.
    let a = 42 >>> 0;
    const reference = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const rng = new SeededRng(42);
    for (let i = 0; i < 10000; i++) {
      expect(rng.next()).toBe(reference());
    }
  });

  it('hashSeed é estável e normaliza números', () => {
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
    expect(hashSeed(-5)).toBe(5);
  });
});
