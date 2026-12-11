/** Tipos base da engine do JULF (física 2.5D no plano XZ). */

export type PlayerId = string;

/** Limites de jogadores por sala (contrato com o manifest.json). */
export const JULF_MIN_PLAYERS = 2;
export const JULF_MAX_PLAYERS = 6;

export interface Point2 {
  /** Eixo X do mundo. */
  x: number;
  /** Eixo Z do mundo (profundidade no plano). */
  z: number;
}

export interface Vec2 {
  x: number;
  z: number;
}
