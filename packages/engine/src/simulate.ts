import {
  heightAt,
  LEDGE_MAX_STEP,
  rectContains,
  slopeAt,
  surfaceAt,
  type Hole,
  type MovingWall,
  type SurfaceKind,
  type Sweeper,
} from './hole.js';
import type { Point2, Vec2 } from './types.js';

/**
 * Simulação determinística de UMA tacada a partir do repouso.
 *
 * Determinismo: passo fixo (SIM_DT) com subpassos de colisão quando a bola
 * está rápida (anti-tunneling), nenhuma fonte de aleatoriedade, tempo só
 * entra como step*SIM_DT (varredor). Servidor e clientes rodam o mesmo código;
 * o servidor é a autoridade — o cliente anima a trajetória e corrige para o
 * `endPos` do snapshot ao final. (Math.cos/sin/hypot são aproximações por
 * especificação: microdiferenças entre motores são absorvidas por essa
 * correção, não decidem o resultado.)
 *
 * Convenção de ângulo: radianos no plano XZ, 0 = +X, positivo rumo a +Z.
 * O relógio do varredor é POR TACADA (t=0 na batida): o renderer deve usar
 * o mesmo relógio durante a animação da tacada (M5).
 */

export const BALL_RADIUS = 0.22;
export const SIM_DT = 1 / 120;
export const MAX_SHOT_SPEED = 15;
/** Teto de segurança para velocidade dentro da simulação (bumper/vento). */
export const SPEED_CAP = 48;
export const DEFAULT_WALL_RESTITUTION = 0.72;
export const SWEEPER_RESTITUTION = 0.85;
/**
 * Meias larguras do que é DESENHADO: a colisão usa a mesma medida, senão a bola
 * (e o chapéu) entra na peça. O renderer importa estas constantes.
 */
export const WALL_HALF_WIDTH = 0.14;
export const GATE_HALF_WIDTH = 0.16;
/** Meia largura do braço do varredor (contato e zona em que a bola não pode repousar). */
export const SWEEPER_ARM_HALF_WIDTH = 0.14;
/** Raio de contato do cubo central do varredor (poste + base). */
export const SWEEPER_HUB_RADIUS = 0.3;
export const BALL_RESTITUTION = 0.88;
/** Gravidade efetiva sobre slopes: aceleração = -SLOPE_GRAVITY * gradiente. */
export const SLOPE_GRAVITY = 12;
/** Tracks a cada quantos passos entram na trajetória (120Hz -> 60 pontos/s). */
export const TRAJECTORY_STRIDE = 2;
export const MAX_STEPS = 30 * 120;
/** Repouso por assentamento: janela de passos e deslocamento máximo nela. */
const SETTLE_WINDOW_STEPS = 120;
const SETTLE_RANGE = 0.08;
/** Bola presa no alcance de um obstáculo móvel sem sair do lugar por 8 s: aceita o repouso. */
const HAZARD_WAIT_STEPS = 8 * 120;
/** Contatos fixos resolvidos por subpasso (quina côncava usa 2 ou 3). */
const MAX_CONTACT_ITERATIONS = 8;
/** Aproximação mínima (u/s) para acordar uma bola que já parou nesta tacada. */
const WAKE_SPEED = 0.35;
/** Subpassos: nenhum deslocamento de colisão passa de BALL_RADIUS/2. */
const MAX_SUBSTEPS = 16;

export interface SurfaceParams {
  /** Desaceleração de rolamento (u/s²). */
  decel: number;
}

export const SURFACE_PARAMS: Record<SurfaceKind, SurfaceParams> = {
  grass: { decel: 4 },
  grassAlt: { decel: 4 },
  sand: { decel: 12 },
  ice: { decel: 0.6 },
  water: { decel: 4 },
};

export type ShotOutcome = 'rest' | 'holed' | 'water' | 'timeout';

export interface OtherBallInput {
  userId: string;
  pos: Point2;
}

export interface OtherBallResult {
  outcome: ShotOutcome;
  endPos: Point2;
  /** Trajetória alinhada aos mesmos frames (60 pontos/s) da tacada principal. */
  trajectory: Point2[];
}

export interface ShotResult {
  outcome: ShotOutcome;
  /** Posição final (no repouso, no buraco ou na entrada da água). */
  endPos: Point2;
  /** Trajetória amostrada; o último ponto é sempre o `endPos`. */
  trajectory: Point2[];
  /** Passos de simulação executados. */
  steps: number;
  /** Outras bolas que foram empurradas/colididas durante esta tacada. */
  otherBalls?: Record<string, OtherBallResult>;
}

const CUP_LIP_DECEL = 8;

function closestPointOnSegment(p: Point2, a: Point2, b: Point2): Point2 {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  if (len2 === 0) return { x: a.x, z: a.z };
  let t = ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: a.x + abx * t, z: a.z + abz * t };
}

/** Contato com uma peça fixa: ponto mais próximo dela e a distância mínima do centro da bola. */
interface StaticContact {
  x: number;
  z: number;
  minDist: number;
  restitution: number;
  /** Contato com um ponto (ponta de parede, canto, cubo) em vez de uma face reta. */
  round: boolean;
  /** Normal usada só quando o centro da bola está exatamente sobre a peça. */
  fallbackX: number;
  fallbackZ: number;
}

/**
 * O contato fixo mais PROFUNDO em `pos` (paredes, cubos de varredor e laterais
 * de morro), ou null. Resolver o mais fundo primeiro evita a "quina fantasma": na
 * emenda de duas paredes alinhadas, a ponta da vizinha desviava a bola.
 *
 * Laterais de morros/rampas/platôs são sólidas só para quem está embaixo. Quem
 * está em cima passa livre e cai pela borda; a frente da rampa não tem degrau.
 */
function deepestStaticContact(hole: Hole, pos: Point2): StaticContact | null {
  let best: StaticContact | null = null;
  let bestDepth = 1e-9;

  for (const wall of hole.walls) {
    const abx = wall.b.x - wall.a.x;
    const abz = wall.b.z - wall.a.z;
    const len2 = abx * abx + abz * abz;
    const raw = len2 === 0 ? 0 : ((pos.x - wall.a.x) * abx + (pos.z - wall.a.z) * abz) / len2;
    const t = Math.max(0, Math.min(1, raw));
    const x = wall.a.x + abx * t;
    const z = wall.a.z + abz * t;
    const minDist = BALL_RADIUS + WALL_HALF_WIDTH;
    const depth = minDist - Math.hypot(pos.x - x, pos.z - z);
    if (depth <= bestDepth) continue;
    const len = Math.sqrt(len2) || 1;
    bestDepth = depth;
    best = {
      x,
      z,
      minDist,
      restitution: wall.restitution ?? DEFAULT_WALL_RESTITUTION,
      round: raw <= 0 || raw >= 1,
      fallbackX: -abz / len,
      fallbackZ: abx / len,
    };
  }

  for (const sweeper of hole.sweepers) {
    if (sweeper.length <= 0) continue;
    const minDist = BALL_RADIUS + SWEEPER_HUB_RADIUS;
    const depth = minDist - Math.hypot(pos.x - sweeper.center.x, pos.z - sweeper.center.z);
    if (depth <= bestDepth) continue;
    bestDepth = depth;
    best = {
      x: sweeper.center.x,
      z: sweeper.center.z,
      minDist,
      restitution: DEFAULT_WALL_RESTITUTION,
      round: true,
      fallbackX: 1,
      fallbackZ: 0,
    };
  }

  for (const patch of hole.heights) {
    const r = patch.rect;
    const x = Math.max(r.minX, Math.min(r.maxX, pos.x));
    const z = Math.max(r.minZ, Math.min(r.maxZ, pos.z));
    const dx = pos.x - x;
    const dz = pos.z - z;
    const dist = Math.hypot(dx, dz);
    // dist ~0: o centro já está sobre o patch (a bola está em cima dele).
    if (dist < 1e-9 || BALL_RADIUS - dist <= bestDepth) continue;
    const top = patch.height0 + patch.gradX * (x - r.minX) + patch.gradZ * (z - r.minZ);
    const below = heightAt(hole, x + (dx / dist) * 1e-3, z + (dz / dist) * 1e-3);
    if (top - below <= LEDGE_MAX_STEP) continue;
    bestDepth = BALL_RADIUS - dist;
    best = {
      x,
      z,
      minDist: BALL_RADIUS,
      restitution: DEFAULT_WALL_RESTITUTION,
      round: dx !== 0 && dz !== 0,
      fallbackX: 1,
      fallbackZ: 0,
    };
  }

  return best;
}

/**
 * Resolve todos os contatos com peças fixas (pos/vel mutáveis); devolve true se
 * houve algum. A bola volta ao instante exato do toque antes de refletir e então
 * percorre o tempo que sobrou: sem isso, a normal numa quina saía de uma posição
 * já afundada e o quique mudava conforme o alinhamento dos passos.
 */
function collideStatic(hole: Hole, pos: Point2, vel: Vec2, dt: number): boolean {
  let budget = dt;
  for (let i = 0; i < MAX_CONTACT_ITERATIONS; i++) {
    const c = deepestStaticContact(hole, pos);
    if (!c) return i > 0;

    let nx = pos.x - c.x;
    let nz = pos.z - c.z;
    let dist = Math.hypot(nx, nz);
    if (dist > 1e-9) {
      nx /= dist;
      nz /= dist;
    } else {
      const side = vel.x * c.fallbackX + vel.z * c.fallbackZ > 0 ? -1 : 1;
      nx = c.fallbackX * side;
      nz = c.fallbackZ * side;
      dist = 0;
    }

    let back = 0;
    let vn = vel.x * nx + vel.z * nz;
    if (vn < 0) {
      if (c.round) {
        // |p - v·t - c| = minDist, raiz positiva (o centro está dentro do círculo).
        const px = pos.x - c.x;
        const pz = pos.z - c.z;
        const a = vel.x * vel.x + vel.z * vel.z;
        const b = px * vel.x + pz * vel.z;
        const k = px * px + pz * pz - c.minDist * c.minDist;
        back = (b + Math.sqrt(Math.max(0, b * b - a * k))) / a;
      } else {
        back = (c.minDist - dist) / -vn;
      }
      // Penetração que a própria velocidade não explica (empurrão): só separa.
      if (!(back <= budget)) back = 0;
      if (back > 0 && c.round) {
        nx = (pos.x - vel.x * back - c.x) / c.minDist;
        nz = (pos.z - vel.z * back - c.z) / c.minDist;
        vn = vel.x * nx + vel.z * nz;
      }
    }

    if (back > 0) {
      pos.x -= vel.x * back;
      pos.z -= vel.z * back;
      budget = back;
    } else {
      pos.x = c.x + nx * c.minDist;
      pos.z = c.z + nz * c.minDist;
    }
    if (vn < 0) {
      vel.x -= (1 + c.restitution) * vn * nx;
      vel.z -= (1 + c.restitution) * vn * nz;
    }
    pos.x += vel.x * back;
    pos.z += vel.z * back;
  }
  return true;
}

export function movingWallSegment(
  mw: MovingWall,
  time: number,
): { a: Point2; b: Point2; vel: Vec2; center: Point2 } {
  const s = Math.sin(mw.phase + mw.speed * time);
  const c = Math.cos(mw.phase + mw.speed * time);
  const cx = mw.center.x + mw.axis.x * s;
  const cz = mw.center.z + mw.axis.z * s;
  const dx = Math.cos(mw.angle) * mw.halfLength;
  const dz = Math.sin(mw.angle) * mw.halfLength;
  return {
    center: { x: cx, z: cz },
    a: { x: cx - dx, z: cz - dz },
    b: { x: cx + dx, z: cz + dz },
    vel: { x: mw.axis.x * mw.speed * c, z: mw.axis.z * mw.speed * c },
  };
}

function collideMovingWall(
  pos: Point2,
  vel: Vec2,
  mw: MovingWall,
  time: number,
  restitution: number,
): boolean {
  const seg = movingWallSegment(mw, time);
  const closest = closestPointOnSegment(pos, seg.a, seg.b);
  let nx = pos.x - closest.x;
  let nz = pos.z - closest.z;
  const dist = Math.hypot(nx, nz);
  const minDist = BALL_RADIUS + GATE_HALF_WIDTH;
  if (dist >= minDist) return false;
  if (dist > 1e-9) {
    nx /= dist;
    nz /= dist;
  } else {
    const abx = seg.b.x - seg.a.x;
    const abz = seg.b.z - seg.a.z;
    const len = Math.hypot(abx, abz) || 1;
    nx = -abz / len;
    nz = abx / len;
    if (seg.vel.x * nx + seg.vel.z * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
  }
  pos.x = closest.x + nx * minDist;
  pos.z = closest.z + nz * minDist;
  const rvx = vel.x - seg.vel.x;
  const rvz = vel.z - seg.vel.z;
  const rvn = rvx * nx + rvz * nz;
  if (rvn < 0) {
    vel.x -= (1 + restitution) * rvn * nx;
    vel.z -= (1 + restitution) * rvn * nz;
  }
  return true;
}

function applyPortalCheck(hole: Hole, pos: Point2, vel: Vec2, cooldown: number): number {
  if (cooldown > 0 || !hole.portals || hole.portals.length === 0) return cooldown;
  for (const portal of hole.portals) {
    const dA = Math.hypot(pos.x - portal.a.x, pos.z - portal.a.z);
    if (dA <= portal.radius) {
      const spd = Math.hypot(vel.x, vel.z);
      const nx = spd > 1e-4 ? vel.x / spd : 0;
      const nz = spd > 1e-4 ? vel.z / spd : 0;
      pos.x = portal.b.x + nx * (portal.radius * 0.35);
      pos.z = portal.b.z + nz * (portal.radius * 0.35);
      return 0.4;
    }
    const dB = Math.hypot(pos.x - portal.b.x, pos.z - portal.b.z);
    if (dB <= portal.radius) {
      const spd = Math.hypot(vel.x, vel.z);
      const nx = spd > 1e-4 ? vel.x / spd : 0;
      const nz = spd > 1e-4 ? vel.z / spd : 0;
      pos.x = portal.a.x + nx * (portal.radius * 0.35);
      pos.z = portal.a.z + nz * (portal.radius * 0.35);
      return 0.4;
    }
  }
  return cooldown;
}

/** Distância até a área varrida por um portão (paralelogramo centro ± barra ± amplitude). */
function distToGateSweep(mw: MovingWall, pos: Point2): number {
  const ux = Math.cos(mw.angle) * mw.halfLength;
  const uz = Math.sin(mw.angle) * mw.halfLength;
  const { x: vx, z: vz } = mw.axis;
  const px = pos.x - mw.center.x;
  const pz = pos.z - mw.center.z;
  const det = ux * vz - uz * vx;
  if (Math.abs(det) > 1e-9) {
    const s = (px * vz - pz * vx) / det;
    const t = (ux * pz - uz * px) / det;
    if (Math.abs(s) <= 1 && Math.abs(t) <= 1) return 0;
  }
  const p = { x: px, z: pz };
  const corners: Point2[] = [
    { x: -ux - vx, z: -uz - vz },
    { x: ux - vx, z: uz - vz },
    { x: ux + vx, z: uz + vz },
    { x: -ux + vx, z: -uz + vz },
  ];
  let best = Infinity;
  for (let i = 0; i < 4; i++) {
    const c = closestPointOnSegment(p, corners[i]!, corners[(i + 1) % 4]!);
    best = Math.min(best, Math.hypot(p.x - c.x, p.z - c.z));
  }
  return best;
}

/**
 * No caminho de um varredor ou portão em movimento: parar aqui faria a peça
 * atravessar a bola depois da tacada, então a simulação espera o golpe.
 */
function isInMovingHazardReach(hole: Hole, pos: Point2): boolean {
  for (const mw of hole.movingWalls ?? []) {
    if (Math.abs(mw.speed) < 1e-4 || Math.hypot(mw.axis.x, mw.axis.z) < 1e-4) continue;
    // 1 mm de folga: no fim do curso o portão deixa a bola exatamente no limite.
    if (distToGateSweep(mw, pos) < BALL_RADIUS + GATE_HALF_WIDTH - 1e-3) return true;
  }
  for (const sw of hole.sweepers) {
    if (sw.length <= 0 || Math.abs(sw.angularSpeed) < 1e-4) continue;
    const dist = Math.hypot(pos.x - sw.center.x, pos.z - sw.center.z);
    // Exatamente o alcance do contato: com folga extra, a bola parada logo além da
    // ponta esperava um golpe que nunca vinha e a tacada durava 30 s.
    if (dist < sw.length + BALL_RADIUS + SWEEPER_ARM_HALF_WIDTH) return true;
  }
  return false;
}

/** Colide a bola com todas as pás do varredor/porta giratória (1, 2 ou 4 pás). */
function collideSweeper(
  pos: Point2,
  vel: Vec2,
  sweeper: Sweeper,
  time: number,
  restitution: number,
): boolean {
  const blades = sweeper.blades ?? 1;
  const baseAngle = sweeper.angle0 + sweeper.angularSpeed * time;
  const minDist = BALL_RADIUS + SWEEPER_ARM_HALF_WIDTH;
  let hitAny = false;

  for (let b = 0; b < blades; b++) {
    const angle = baseAngle + (b * Math.PI * 2) / blades;
    const segA = sweeper.center;
    const segB = {
      x: sweeper.center.x + Math.cos(angle) * sweeper.length,
      z: sweeper.center.z + Math.sin(angle) * sweeper.length,
    };
    const closest = closestPointOnSegment(pos, segA, segB);
    let nx = pos.x - closest.x;
    let nz = pos.z - closest.z;
    const dist = Math.hypot(nx, nz);
    if (dist >= minDist) continue;

    const rx = closest.x - sweeper.center.x;
    const rz = closest.z - sweeper.center.z;
    const armVx = -sweeper.angularSpeed * rz;
    const armVz = sweeper.angularSpeed * rx;

    if (dist > 1e-9) {
      nx /= dist;
      nz /= dist;
    } else {
      const abx = segB.x - segA.x;
      const abz = segB.z - segA.z;
      const len = Math.hypot(abx, abz) || 1;
      nx = -abz / len;
      nz = abx / len;
      if (armVx * nx + armVz * nz < 0) {
        nx = -nx;
        nz = -nz;
      }
    }

    pos.x = closest.x + nx * minDist;
    pos.z = closest.z + nz * minDist;

    const rvx = vel.x - armVx;
    const rvz = vel.z - armVz;
    const rvn = rvx * nx + rvz * nz;
    if (rvn < 0) {
      vel.x -= (1 + restitution) * rvn * nx;
      vel.z -= (1 + restitution) * rvn * nz;
    }
    hitAny = true;
  }
  return hitAny;
}

function addMagnetAccel(hole: Hole, pos: Point2): Vec2 {
  if (!hole.magnets || hole.magnets.length === 0) return { x: 0, z: 0 };
  let ax = 0;
  let az = 0;
  for (const m of hole.magnets) {
    const dx = m.pos.x - pos.x;
    const dz = m.pos.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= m.radius) continue;
    const falloff = 1 - dist / m.radius;
    if (m.strength >= 0) {
      // Atrator (poço gravitacional): curva forte de estilingue na borda e assenta limpo no núcleo.
      if (dist < 1e-4) continue;
      const coreScale = dist < 0.35 ? dist / 0.35 : 1;
      const mag = m.strength * 2.4 * (0.45 + 0.75 * falloff) * coreScale;
      ax += (dx / dist) * mag;
      az += (dz / dist) * mag;
    } else {
      // Repulsor (campo de força): empurrão nítido para fora em todo o raio (nunca trava no centro).
      const nx = dist > 1e-4 ? dx / dist : -1;
      const nz = dist > 1e-4 ? dz / dist : 0;
      const mag = m.strength * 2.6 * (0.55 + 0.75 * falloff);
      ax += nx * mag;
      az += nz * mag;
    }
  }
  return { x: ax, z: az };
}

function isCapturedByCup(hole: Hole, pos: Point2, speed: number): boolean {
  const distToCup = Math.hypot(pos.x - hole.cup.pos.x, pos.z - hole.cup.pos.z);
  if (distToCup <= hole.cup.radius * 0.42 && speed <= hole.cup.captureSpeed * 1.15) return true;
  if (distToCup <= hole.cup.radius * 0.78 && speed <= hole.cup.captureSpeed) return true;
  return false;
}

export function simulateShot(
  hole: Hole,
  start: Point2,
  angleRad: number,
  power: number,
  otherBalls?: readonly OtherBallInput[],
  sweeperTime0 = 0,
): ShotResult {
  if (!Number.isFinite(angleRad) || !Number.isFinite(power)) {
    throw new Error('simulateShot: ângulo/potência não finitos');
  }
  if (otherBalls && otherBalls.length > 0) {
    return simulateMultiBallShot(hole, start, angleRad, power, otherBalls, sweeperTime0);
  }
  const clampedPower = Math.max(0, Math.min(1, power));
  const speed0 = clampedPower * MAX_SHOT_SPEED;

  const pos: Point2 = { x: start.x, z: start.z };
  const vel: Vec2 = { x: Math.cos(angleRad) * speed0, z: Math.sin(angleRad) * speed0 };
  const trajectory: Point2[] = [{ ...pos }];
  const stepPositions: Point2[] = [{ ...pos }];
  // Motivos para aceitar "assentamento": contato recente ou 2+ reversões (oscilação).
  let lastContactStep = -Infinity;
  const reversalSteps: number[] = [];
  let prevAccelSign = 0;
  let portalCooldown = 0;
  let anchor: Point2 = { ...pos };
  let anchorStep = 0;

  const finish = (outcome: ShotOutcome, endPos: Point2, step: number): ShotResult => {
    const last = trajectory[trajectory.length - 1];
    if (!last || last.x !== endPos.x || last.z !== endPos.z) {
      trajectory.push({ ...endPos });
    }
    return { outcome, endPos: { ...endPos }, trajectory, steps: step };
  };

  // Tacada sem força: repouso imediato no tee.
  if (speed0 === 0) {
    return finish('rest', pos, 0);
  }

  for (let step = 1; step <= MAX_STEPS; step++) {
    // Acelerações: ventiladores (zonas) + boost pads + slope do terreno.
    let ax = 0;
    let az = 0;
    for (const fan of hole.fans) {
      if (rectContains(fan.rect, pos)) {
        ax += fan.dir.x * fan.force;
        az += fan.dir.z * fan.force;
      }
    }
    if (hole.boosts) {
      for (const boost of hole.boosts) {
        if (rectContains(boost.rect, pos)) {
          const along = vel.x * boost.dir.x + vel.z * boost.dir.z;
          if (along < boost.speed) {
            ax += boost.dir.x * 42;
            az += boost.dir.z * 42;
          }
        }
      }
    }
    const magAcc = addMagnetAccel(hole, pos);
    ax += magAcc.x;
    az += magAcc.z;
    const slope = slopeAt(hole, pos.x, pos.z);
    ax += -SLOPE_GRAVITY * slope.x;
    az += -SLOPE_GRAVITY * slope.z;

    vel.x += ax * SIM_DT;
    vel.z += az * SIM_DT;

    // Fricção de rolamento da superfície (+ arrasto da borda do buraco).
    const surface = surfaceAt(hole, pos.x, pos.z);
    let decel = SURFACE_PARAMS[surface].decel;
    const cupDistBefore = Math.hypot(pos.x - hole.cup.pos.x, pos.z - hole.cup.pos.z);
    if (cupDistBefore < hole.cup.radius) decel += CUP_LIP_DECEL;
    let speed = Math.hypot(vel.x, vel.z);
    if (speed > 0) {
      const capped = Math.min(speed, SPEED_CAP);
      const newSpeed = Math.max(0, capped - decel * SIM_DT);
      const scale = newSpeed / speed;
      vel.x *= scale;
      vel.z *= scale;
      speed = newSpeed;
    }

    // Movimento em subpassos: garante < BALL_RADIUS/2 por subpasso em
    // qualquer velocidade (sem túnel através de paredes finas). Ordem de
    // colisão por subpasso: bumpers, varredores, paredes por último —
    // um empurrão nunca termina dentro de uma parede.
    const travel = speed * SIM_DT;
    const substeps = Math.max(
      1,
      Math.min(MAX_SUBSTEPS, Math.ceil(travel / (BALL_RADIUS / 2)) || 1),
    );
    const subDt = SIM_DT / substeps;
    let early: ShotResult | null = null;

    for (let sub = 1; sub <= substeps; sub++) {
      pos.x += vel.x * subDt;
      pos.z += vel.z * subDt;
      const subTime = sweeperTime0 + (step - 1) * SIM_DT + sub * subDt;

      for (const bumper of hole.bumpers) {
        const dx = pos.x - bumper.pos.x;
        const dz = pos.z - bumper.pos.z;
        const dist = Math.hypot(dx, dz);
        const minDist = BALL_RADIUS + bumper.radius;
        if (dist > 1e-9 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          pos.x = bumper.pos.x + nx * minDist;
          pos.z = bumper.pos.z + nz * minDist;
          const vn = vel.x * nx + vel.z * nz;
          if (vn < 0) {
            lastContactStep = step;
            vel.x -= 2 * vn * nx;
            vel.z -= 2 * vn * nz;
            const outSpeed = vel.x * nx + vel.z * nz;
            const target = Math.min(bumper.power, SPEED_CAP);
            if (outSpeed < target) {
              vel.x += nx * (target - outSpeed);
              vel.z += nz * (target - outSpeed);
            }
          }
        }
      }

      for (const sweeper of hole.sweepers) {
        if (sweeper.length <= 0) continue;
        if (collideSweeper(pos, vel, sweeper, subTime, SWEEPER_RESTITUTION)) {
          lastContactStep = step;
        }
      }

      if (hole.movingWalls) {
        for (const mw of hole.movingWalls) {
          if (collideMovingWall(pos, vel, mw, subTime, SWEEPER_RESTITUTION)) {
            lastContactStep = step;
          }
        }
      }

      if (portalCooldown > 0) portalCooldown = Math.max(0, portalCooldown - subDt);
      const nextCd = applyPortalCheck(hole, pos, vel, portalCooldown);
      if (nextCd > portalCooldown) {
        portalCooldown = nextCd;
        lastContactStep = step;
      }

      if (collideStatic(hole, pos, vel, subDt)) lastContactStep = step;

      // Água: encerra na entrada da zona.
      if (surfaceAt(hole, pos.x, pos.z) === 'water') {
        early = finish('water', pos, step);
        break;
      }

      // Buraco: captura suave (um pouquinho mais generosa no centro exato, sem ficar roubada).
      const subSpeed = Math.hypot(vel.x, vel.z);
      if (isCapturedByCup(hole, pos, subSpeed)) {
        early = finish('holed', hole.cup.pos, step);
        break;
      }
    }
    if (early) return early;

    if (step % TRAJECTORY_STRIDE === 0) trajectory.push({ ...pos });
    stepPositions.push({ ...pos });

    // Assentamento: quase sem se mover por uma janela longa E com motivo
    // para estar presa — contato recente (parede/varredor/bumper) ou 2+
    // reversões velocidade×aceleração na janela (oscilação amortecendo).
    // Sem o motivo, uma bola lenta no ápice de uma rampa suave seria dada
    // como parada em vez de escorregar de volta (no ápice há só 1 reversão).
    if (Math.hypot(ax, az) > 1e-6 && Math.hypot(vel.x, vel.z) > 0.05) {
      const sign = vel.x * ax + vel.z * az >= 0 ? 1 : -1;
      if (prevAccelSign !== 0 && sign !== prevAccelSign) reversalSteps.push(step);
      prevAccelSign = sign;
    }
    let settled = false;
    if (step > SETTLE_WINDOW_STEPS) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = stepPositions.length - 1 - SETTLE_WINDOW_STEPS; i < stepPositions.length; i++) {
        const p = stepPositions[i]!;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      const rangeSmall = maxX - minX < SETTLE_RANGE && maxZ - minZ < SETTLE_RANGE;
      const windowStart = step - SETTLE_WINDOW_STEPS;
      const contactRecent = lastContactStep >= windowStart;
      const reversalsRecent = reversalSteps.filter((s) => s >= windowStart).length;
      settled = rangeSmall && (contactRecent || reversalsRecent >= 2);
    }

    const speedAfter = Math.hypot(vel.x, vel.z);
    const distToCup = Math.hypot(pos.x - hole.cup.pos.x, pos.z - hole.cup.pos.z);

    // Parou (ou assentou) com o centro dentro do raio do buraco: conta como
    // embocada — inclusive a tacada fraca que morre no anel da borda.
    if (distToCup <= hole.cup.radius && (speedAfter === 0 || settled)) {
      return finish('holed', hole.cup.pos, step);
    }

    if (Math.hypot(pos.x - anchor.x, pos.z - anchor.z) > SETTLE_RANGE) {
      anchor = { ...pos };
      anchorStep = step;
    }
    const inHazard = isInMovingHazardReach(hole, pos);

    // Repouso: velocidade zerada pela fricção E a aceleração aplicada
    // (slope/ventilador) não vence a fricção E não está parada no caminho de um
    // varredor ou portão (senão a peça atravessaria a bola parada depois!).
    if (
      speedAfter === 0 &&
      Math.hypot(ax, az) <= decel + 1e-9 &&
      !inHazard
    ) {
      return finish('rest', pos, step);
    }

    if ((settled && !inHazard) || step - anchorStep >= HAZARD_WAIT_STEPS) {
      return finish('rest', pos, step);
    }
  }

  return finish('timeout', pos, MAX_STEPS);
}

interface SimBall {
  userId: string;
  isShooter: boolean;
  pos: Point2;
  vel: Vec2;
  touched: boolean;
  done: boolean;
  outcome: ShotOutcome;
  endPos: Point2;
  trajectory: Point2[];
  stepPositions: Point2[];
  lastContactStep: number;
  reversalSteps: number[];
  prevAccelSign: number;
  portalCooldown: number;
  /** Último ponto de onde a bola se afastou de verdade, e quando. */
  anchor: Point2;
  anchorStep: number;
}

function simulateMultiBallShot(
  hole: Hole,
  start: Point2,
  angleRad: number,
  power: number,
  otherBalls: readonly OtherBallInput[],
  sweeperTime0 = 0,
): ShotResult {
  const clampedPower = Math.max(0, Math.min(1, power));
  const speed0 = clampedPower * MAX_SHOT_SPEED;

  const shooter: SimBall = {
    userId: '__shooter__',
    isShooter: true,
    pos: { x: start.x, z: start.z },
    vel: { x: Math.cos(angleRad) * speed0, z: Math.sin(angleRad) * speed0 },
    touched: true,
    done: speed0 === 0,
    outcome: 'rest',
    endPos: { x: start.x, z: start.z },
    trajectory: [{ x: start.x, z: start.z }],
    stepPositions: [{ x: start.x, z: start.z }],
    lastContactStep: -Infinity,
    reversalSteps: [],
    prevAccelSign: 0,
    portalCooldown: 0,
    anchor: { x: start.x, z: start.z },
    anchorStep: 0,
  };

  const balls: SimBall[] = [
    shooter,
    ...otherBalls.map((ob) => ({
      userId: ob.userId,
      isShooter: false,
      pos: { x: ob.pos.x, z: ob.pos.z },
      vel: { x: 0, z: 0 },
      touched: false,
      done: false,
      outcome: 'rest' as ShotOutcome,
      endPos: { x: ob.pos.x, z: ob.pos.z },
      trajectory: [{ x: ob.pos.x, z: ob.pos.z }],
      stepPositions: [{ x: ob.pos.x, z: ob.pos.z }],
      lastContactStep: -Infinity,
      reversalSteps: [] as number[],
      prevAccelSign: 0,
      portalCooldown: 0,
      anchor: { x: ob.pos.x, z: ob.pos.z },
      anchorStep: 0,
    })),
  ];

  const buildResult = (steps: number): ShotResult => {
    const last = shooter.trajectory[shooter.trajectory.length - 1];
    if (!last || last.x !== shooter.endPos.x || last.z !== shooter.endPos.z) {
      shooter.trajectory.push({ ...shooter.endPos });
    }
    const displaced: Record<string, OtherBallResult> = {};
    let anyDisplaced = false;
    for (let i = 1; i < balls.length; i++) {
      const b = balls[i]!;
      if (!b.touched) continue;
      anyDisplaced = true;
      const bLast = b.trajectory[b.trajectory.length - 1];
      if (!bLast || bLast.x !== b.endPos.x || bLast.z !== b.endPos.z) {
        b.trajectory.push({ ...b.endPos });
      }
      displaced[b.userId] = {
        outcome: b.outcome,
        endPos: { ...b.endPos },
        trajectory: b.trajectory,
      };
    }
    return {
      outcome: shooter.outcome,
      endPos: { ...shooter.endPos },
      trajectory: shooter.trajectory,
      steps,
      ...(anyDisplaced ? { otherBalls: displaced } : {}),
    };
  };

  if (speed0 === 0) return buildResult(0);

  // Bolas que já começam sobrepostas (todas no tee, ou devolvidas ao mesmo ponto
  // pela água) não colidem até se separarem: senão a tacada de um jogador era
  // transferida inteira para a bola do outro.
  const minBallDist = BALL_RADIUS * 2;
  const ghostPairs = new Set<number>();
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i]!.pos;
      const b = balls[j]!.pos;
      if (Math.hypot(b.x - a.x, b.z - a.z) < minBallDist) ghostPairs.add(i * balls.length + j);
    }
  }

  let finalStep = MAX_STEPS;
  for (let step = 1; step <= MAX_STEPS; step++) {
    let maxSpeed = 0;
    const accels: Vec2[] = balls.map(() => ({ x: 0, z: 0 }));
    const decels: number[] = balls.map(() => 4);

    // 1. Aceleração (vento + rampa) e fricção para bolas ativas em movimento.
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i]!;
      if (b.done || !b.touched) continue;
      let ax = 0;
      let az = 0;
      for (const fan of hole.fans) {
        if (rectContains(fan.rect, b.pos)) {
          ax += fan.dir.x * fan.force;
          az += fan.dir.z * fan.force;
        }
      }
      if (hole.boosts) {
        for (const boost of hole.boosts) {
          if (rectContains(boost.rect, b.pos)) {
            const along = b.vel.x * boost.dir.x + b.vel.z * boost.dir.z;
            if (along < boost.speed) {
              ax += boost.dir.x * 42;
              az += boost.dir.z * 42;
            }
          }
        }
      }
      const magAcc = addMagnetAccel(hole, b.pos);
      ax += magAcc.x;
      az += magAcc.z;
      const slope = slopeAt(hole, b.pos.x, b.pos.z);
      ax += -SLOPE_GRAVITY * slope.x;
      az += -SLOPE_GRAVITY * slope.z;
      accels[i] = { x: ax, z: az };

      b.vel.x += ax * SIM_DT;
      b.vel.z += az * SIM_DT;

      const surface = surfaceAt(hole, b.pos.x, b.pos.z);
      let decel = SURFACE_PARAMS[surface].decel;
      const cupDistBefore = Math.hypot(b.pos.x - hole.cup.pos.x, b.pos.z - hole.cup.pos.z);
      if (cupDistBefore < hole.cup.radius) decel += CUP_LIP_DECEL;
      decels[i] = decel;

      let speed = Math.hypot(b.vel.x, b.vel.z);
      if (speed > 0) {
        const capped = Math.min(speed, SPEED_CAP);
        const newSpeed = Math.max(0, capped - decel * SIM_DT);
        const scale = newSpeed / speed;
        b.vel.x *= scale;
        b.vel.z *= scale;
        speed = newSpeed;
      }
      if (speed > maxSpeed) maxSpeed = speed;
    }

    // 2. Subpassos de movimento + colisão bola-bola + obstáculos.
    const travel = maxSpeed * SIM_DT;
    const substeps = Math.max(
      1,
      Math.min(MAX_SUBSTEPS, Math.ceil(travel / (BALL_RADIUS / 2)) || 1),
    );
    const subDt = SIM_DT / substeps;

    for (let sub = 1; sub <= substeps; sub++) {
      const subTime = sweeperTime0 + (step - 1) * SIM_DT + sub * subDt;

      for (const b of balls) {
        if (b.done || !b.touched) continue;
        b.pos.x += b.vel.x * subDt;
        b.pos.z += b.vel.z * subDt;
      }

      // Colisão elástica bola x bola (permite empurrar o amiguinho!)
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i]!;
        if (a.done && a.outcome !== 'rest') continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j]!;
          if (b.done && b.outcome !== 'rest') continue;
          if ((a.done || !a.touched) && (b.done || !b.touched)) continue;
          const dx = b.pos.x - a.pos.x;
          const dz = b.pos.z - a.pos.z;
          const dist = Math.hypot(dx, dz);
          const pairKey = i * balls.length + j;
          if (dist >= minBallDist) {
            ghostPairs.delete(pairKey);
          } else if (
            !ghostPairs.has(pairKey) &&
            // Uma em cima do morro e outra embaixo não se tocam.
            Math.abs(heightAt(hole, a.pos.x, a.pos.z) - heightAt(hole, b.pos.x, b.pos.z)) < minBallDist
          ) {
            const nx = dist > 1e-9 ? dx / dist : 1;
            const nz = dist > 1e-9 ? dz / dist : 0;
            const rvx = b.vel.x - a.vel.x;
            const rvz = b.vel.z - a.vel.z;
            const vn = rvx * nx + rvz * nz;

            // Bola que já parou nesta tacada continua sólida: uma batida a acorda;
            // um encosto leve a trata como fixa (senão o monte nunca assentaria).
            const wake = vn < -WAKE_SPEED;
            for (const s of [a, b]) {
              if (!s.done || !wake) continue;
              s.done = false;
              s.stepPositions = [{ ...s.pos }];
              s.reversalSteps = [];
              s.prevAccelSign = 0;
              s.anchor = { ...s.pos };
              s.anchorStep = step;
            }
            const shareA = a.done ? 0 : b.done ? 1 : 0.5;
            const shareB = 1 - shareA;
            const overlap = minBallDist - dist;
            a.pos.x -= nx * overlap * shareA;
            a.pos.z -= nz * overlap * shareA;
            b.pos.x += nx * overlap * shareB;
            b.pos.z += nz * overlap * shareB;
            if (vn < 0) {
              const imp = -(1 + BALL_RESTITUTION) * vn;
              a.vel.x -= imp * nx * shareA;
              a.vel.z -= imp * nz * shareA;
              b.vel.x += imp * nx * shareB;
              b.vel.z += imp * nz * shareB;
            }
            if (!a.touched) a.anchorStep = step;
            if (!b.touched) b.anchorStep = step;
            a.touched = true;
            b.touched = true;
            a.lastContactStep = step;
            b.lastContactStep = step;
          }
        }
      }

      // Bumpers, varredores, paredes, água e buraco para cada bola ativa.
      for (const b of balls) {
        if (b.done || !b.touched) continue;

        for (const bumper of hole.bumpers) {
          const dx = b.pos.x - bumper.pos.x;
          const dz = b.pos.z - bumper.pos.z;
          const dist = Math.hypot(dx, dz);
          const minDist = BALL_RADIUS + bumper.radius;
          if (dist > 1e-9 && dist < minDist) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.pos.x = bumper.pos.x + nx * minDist;
            b.pos.z = bumper.pos.z + nz * minDist;
            const vn = b.vel.x * nx + b.vel.z * nz;
            if (vn < 0) {
              b.lastContactStep = step;
              b.vel.x -= 2 * vn * nx;
              b.vel.z -= 2 * vn * nz;
              const outSpeed = b.vel.x * nx + b.vel.z * nz;
              const target = Math.min(bumper.power, SPEED_CAP);
              if (outSpeed < target) {
                b.vel.x += nx * (target - outSpeed);
                b.vel.z += nz * (target - outSpeed);
              }
            }
          }
        }

        for (const sweeper of hole.sweepers) {
          if (sweeper.length <= 0) continue;
          if (collideSweeper(b.pos, b.vel, sweeper, subTime, SWEEPER_RESTITUTION)) {
            b.lastContactStep = step;
          }
        }

        if (hole.movingWalls) {
          for (const mw of hole.movingWalls) {
            if (collideMovingWall(b.pos, b.vel, mw, subTime, SWEEPER_RESTITUTION)) {
              b.lastContactStep = step;
            }
          }
        }

        if (b.portalCooldown > 0) b.portalCooldown = Math.max(0, b.portalCooldown - subDt);
        const nextCd = applyPortalCheck(hole, b.pos, b.vel, b.portalCooldown);
        if (nextCd > b.portalCooldown) {
          b.portalCooldown = nextCd;
          b.lastContactStep = step;
        }

        if (collideStatic(hole, b.pos, b.vel, subDt)) b.lastContactStep = step;

        if (surfaceAt(hole, b.pos.x, b.pos.z) === 'water') {
          b.done = true;
          b.outcome = 'water';
          b.endPos = { ...b.pos };
          b.vel.x = 0;
          b.vel.z = 0;
          continue;
        }

        const subSpeed = Math.hypot(b.vel.x, b.vel.z);
        if (isCapturedByCup(hole, b.pos, subSpeed)) {
          b.done = true;
          b.outcome = 'holed';
          b.endPos = { ...hole.cup.pos };
          b.pos = { ...hole.cup.pos };
          b.vel.x = 0;
          b.vel.z = 0;
        }
      }
    }

    // 3. Registra trajetórias e checa repouso de cada bola tocada.
    let anyActive = false;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i]!;
      if (step % TRAJECTORY_STRIDE === 0) {
        b.trajectory.push({ ...(b.done ? b.endPos : b.pos) });
      }
      if (b.done || !b.touched) continue;

      b.stepPositions.push({ ...b.pos });
      const { x: ax, z: az } = accels[i]!;
      const decel = decels[i]!;

      if (Math.hypot(ax, az) > 1e-6 && Math.hypot(b.vel.x, b.vel.z) > 0.05) {
        const sign = b.vel.x * ax + b.vel.z * az >= 0 ? 1 : -1;
        if (b.prevAccelSign !== 0 && sign !== b.prevAccelSign) b.reversalSteps.push(step);
        b.prevAccelSign = sign;
      }

      let settled = false;
      if (b.stepPositions.length > SETTLE_WINDOW_STEPS) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (
          let k = b.stepPositions.length - 1 - SETTLE_WINDOW_STEPS;
          k < b.stepPositions.length;
          k++
        ) {
          const p = b.stepPositions[k]!;
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
        }
        const rangeSmall = maxX - minX < SETTLE_RANGE && maxZ - minZ < SETTLE_RANGE;
        const windowStart = step - SETTLE_WINDOW_STEPS;
        const contactRecent = b.lastContactStep >= windowStart;
        const reversalsRecent = b.reversalSteps.filter((s) => s >= windowStart).length;
        settled = rangeSmall && (contactRecent || reversalsRecent >= 2);
      }

      const speedAfter = Math.hypot(b.vel.x, b.vel.z);
      const distToCup = Math.hypot(b.pos.x - hole.cup.pos.x, b.pos.z - hole.cup.pos.z);
      if (Math.hypot(b.pos.x - b.anchor.x, b.pos.z - b.anchor.z) > SETTLE_RANGE) {
        b.anchor = { ...b.pos };
        b.anchorStep = step;
      }
      const inHazard = isInMovingHazardReach(hole, b.pos);

      if (distToCup <= hole.cup.radius && (speedAfter === 0 || settled)) {
        b.done = true;
        b.outcome = 'holed';
        b.endPos = { ...hole.cup.pos };
      } else if (
        (speedAfter === 0 &&
          Math.hypot(ax, az) <= decel + 1e-9 &&
          !inHazard) ||
        (settled && !inHazard) ||
        step - b.anchorStep >= HAZARD_WAIT_STEPS
      ) {
        b.done = true;
        b.outcome = 'rest';
        b.endPos = { ...b.pos };
      } else {
        anyActive = true;
      }
    }

    if (!anyActive) {
      finalStep = step;
      break;
    }
  }

  for (const b of balls) {
    if (!b.done && b.touched) {
      b.outcome = 'timeout';
      b.endPos = { ...b.pos };
    }
  }

  return buildResult(finalStep);
}
