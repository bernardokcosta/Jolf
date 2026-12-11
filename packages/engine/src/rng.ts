/**
 * RNG determinística com seed (mulberry32). A física e o gerador de buracos
 * dependem disto: mesma seed -> mesma sequência, no servidor e no cliente.
 * Nunca usar Math.random na engine.
 */

export function hashSeed(input: string | number): number {
  if (typeof input === 'number') {
    return normalizeSeed(input);
  }
  // FNV-1a 32-bit sobre os code units da string.
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function normalizeSeed(seed: number): number {
  return Math.floor(Math.abs(seed)) % 0x100000000;
}

export class SeededRng {
  private state: number;

  constructor(seed: string | number) {
    this.state = hashSeed(seed) || 0x9e3779b9;
  }

  /** Próximo número em [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Inteiro em [min, max], inclusivo. */
  int(min: number, max: number): number {
    if (max < min) throw new Error(`int: max ${max} < min ${min}`);
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** Número em [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** true com a probabilidade dada, em [0, 1]. */
  chance(probability: number): boolean {
    return this.next() < probability;
  }

  /** Elemento aleatório (determinístico) de uma lista não vazia. */
  pick<T>(items: readonly T[]): T {
    const item = items[this.int(0, items.length - 1)];
    if (item === undefined) throw new Error('pick: lista vazia');
    return item;
  }
}
