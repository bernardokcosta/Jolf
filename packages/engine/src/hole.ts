import type { Point2, Vec2 } from './types.js';

/**
 * Modelo de dados de um buraco (mundo 2.5D no plano XZ).
 * O gerador procedural (M3) produz exatamente esta estrutura a partir de uma
 * seed; o renderer (M5) constrói a cena 3D a partir dela. Nada aqui depende
 * de DOM/render — é dado puro compartilhado servidor<->cliente.
 */

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WallSegment {
  a: Point2;
  b: Point2;
  /** Restituição do quique (0..1). Default: DEFAULT_WALL_RESTITUTION. */
  restitution?: number;
}

export interface Bumper {
  pos: Point2;
  radius: number;
  /** Velocidade mínima de saída ao ser atingido. */
  power: number;
}

export interface FanZone {
  rect: Rect;
  /** Direção do vento, normalizada. */
  dir: Vec2;
  /** Aceleração aplicada à bolinha dentro da zona (unidades/s²). */
  force: number;
}

export type SurfaceKind = 'grass' | 'grassAlt' | 'sand' | 'ice' | 'water';

export interface SurfaceZone {
  rect: Rect;
  surface: SurfaceKind;
}

/**
 * Patch plano de altura: h(x,z) = height0 + gradX*(x-minX) + gradZ*(z-minZ)
 * dentro do retângulo; fora dele, a altura é 0. Rampas são patches com
 * gradiente; platôs/ pontes são patches com gradiente 0 e height0 > 0.
 */
export interface HeightPatch {
  rect: Rect;
  height0: number;
  gradX: number;
  gradZ: number;
}

/** Braço giratório (varredor / porta giratória): 1, 2 ou 4 pás em torno do centro. */
export interface Sweeper {
  center: Point2;
  length: number;
  /** Ângulo inicial (rad). */
  angle0: number;
  /** Velocidade angular (rad/s, com sinal). */
  angularSpeed: number;
  /** Quantidade de pás (1 = cancela simples, 2 = hélice dupla, 4 = porta giratória em cruz). */
  blades?: 1 | 2 | 4;
}

/** Campo magnético / poço gravitacional circular (strength > 0 atrai/curva, strength < 0 repele). */
export interface MagnetZone {
  pos: Point2;
  radius: number;
  /** Força radial (u/s²). Positivo = atrator/estilingue gravitacional; negativo = repulsor. */
  strength: number;
}

/** Faixa turbo: acelera a bola rapidamente na direção indicada. */
export interface BoostPad {
  rect: Rect;
  /** Direção do turbo, normalizada. */
  dir: Vec2;
  /** Velocidade alvo do turbo (u/s). */
  speed: number;
}

/** Par de portais bidirecionais (entrou em A, sai em B mantendo a velocidade). */
export interface PortalPair {
  a: Point2;
  b: Point2;
  radius: number;
  /** Cor identificadora (hex) para diferenciar múltiplos pares. */
  color?: number;
}

/** Portão / bloco deslizante que oscila senoidalmente no relógio contínuo do buraco. */
export interface MovingWall {
  center: Point2;
  halfLength: number;
  /** Orientação da barra (rad). */
  angle: number;
  /** Vetor de amplitude máxima do movimento a partir do centro. */
  axis: Vec2;
  /** Frequência angular (rad/s). */
  speed: number;
  /** Fase inicial (rad). */
  phase: number;
}

export interface Cup {
  pos: Point2;
  radius: number;
  /** Velocidade máxima (u/s) para a bola cair. Acima disso, escorrega pela borda. */
  captureSpeed: number;
}

export type HoleTheme = 'meadow' | 'desert' | 'glacier' | 'sunset' | 'candy' | 'night';

export type HoleArchetype = 'dogleg' | 'arena' | 'fork' | 'island' | 'pinball' | 'ridge';

export interface Hole {
  /** Área jogável (bounding box geral). */
  bounds: Rect;
  /** Nome da fase artesanal (ex.: "Ponte do Lago"). */
  name?: string;
  /** ID da fase no catálogo (1..100). */
  courseId?: number;
  /** Tema visual do buraco (paleta, céu, materiais das paredes). */
  theme?: HoleTheme;
  /** Arquétipo estrutural do buraco (formato do campo). */
  archetype?: HoleArchetype;
  /**
   * Retângulos que formam o piso da ilha jogável (permite campos em L, S,
   * bifurcações e ilhas em vez de sempre um retângulo cheio). Quando omitido,
   * usa `bounds` inteiro.
   */
  floorRects?: Rect[];
  tee: Point2;
  cup: Cup;
  walls: WallSegment[];
  bumpers: Bumper[];
  fans: FanZone[];
  surfaces: SurfaceZone[];
  heights: HeightPatch[];
  sweepers: Sweeper[];
  boosts?: BoostPad[];
  portals?: PortalPair[];
  movingWalls?: MovingWall[];
  magnets?: MagnetZone[];
}

export function rectContains(rect: Rect, p: Point2): boolean {
  return p.x >= rect.minX && p.x <= rect.maxX && p.z >= rect.minZ && p.z <= rect.maxZ;
}

/** Altura do terreno em (x,z): primeiro patch que contém o ponto; 0 fora de todos. */
export function heightAt(hole: Hole, x: number, z: number): number {
  for (const patch of hole.heights) {
    if (x >= patch.rect.minX && x <= patch.rect.maxX && z >= patch.rect.minZ && z <= patch.rect.maxZ) {
      return patch.height0 + patch.gradX * (x - patch.rect.minX) + patch.gradZ * (z - patch.rect.minZ);
    }
  }
  return 0;
}

/** Gradiente (dh/dx, dh/dz) do patch que contém o ponto; (0,0) fora de patches. */
export function slopeAt(hole: Hole, x: number, z: number): Vec2 {
  for (const patch of hole.heights) {
    if (x >= patch.rect.minX && x <= patch.rect.maxX && z >= patch.rect.minZ && z <= patch.rect.maxZ) {
      return { x: patch.gradX, z: patch.gradZ };
    }
  }
  return { x: 0, z: 0 };
}

/**
 * Desnível máximo que a bola vence rolando. Acima disso a lateral do morro,
 * rampa ou platô é um degrau: sólido para quem vem de baixo, livre para cair.
 */
export const LEDGE_MAX_STEP = 0.1;

/**
 * Sonda (em grade) se ir de `fromHeight` para `toHeight` exige escalar um
 * degrau. `maxRise` é a maior subida legítima de rampa no passo da grade.
 */
export function isLedgeClimb(fromHeight: number, toHeight: number, maxRise: number): boolean {
  return toHeight - fromHeight > maxRise;
}

/**
 * Superfície em (x,z). Zonas são avaliadas na ordem inversa: a última zona
 * que contém o ponto vence (permite pintar detalhes sobre o fundo 'grass').
 */
export function surfaceAt(hole: Hole, x: number, z: number): SurfaceKind {
  for (let i = hole.surfaces.length - 1; i >= 0; i--) {
    const zone = hole.surfaces[i]!;
    if (rectContains(zone.rect, { x, z })) return zone.surface;
  }
  return 'grass';
}
