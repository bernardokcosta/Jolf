import {
  GATE_HALF_WIDTH,
  heightAt,
  LEDGE_MAX_STEP,
  movingWallSegment,
  SWEEPER_ARM_HALF_WIDTH,
  SWEEPER_HUB_RADIUS,
  WALL_HALF_WIDTH,
  type Hole,
  type Point2,
} from '@jolf/engine';
import * as THREE from 'three';

/**
 * Folga visual dos chapéus. O chapéu não faz parte da colisão, mas a aba é mais
 * larga que a bola e atravessava a parede encostada. Cada obstáculo próximo vira
 * um plano vertical entre ele e a bola; o que passaria do plano dobra para cima
 * no shader, como feltro encostado. Como a peça fica inteira do outro lado do
 * plano, nenhuma parte do chapéu aparece dentro ou atrás dela.
 */

export const MAX_HAT_PLANES = 6;
/** Maior raio de chapéu (sombreiro, 0.49) com folga. */
const HAT_REACH = 0.56;
/** Altura da base do chapéu acima do chão (raio da bola + encaixe). */
const HAT_BASE = 0.41;
/** Distância entre o chapéu e a peça, para não haver z-fighting. */
const GAP = 0.012;
/** O plano nunca corta mais fundo que isto (bolas sobrepostas, portais). */
const MIN_PLANE_DIST = 0.1;

/** Altura da parede desenhada acima do piso e da tampa sobre ela. */
export const WALL_HEIGHT = 0.68;
export const WALL_CAP_HEIGHT = 0.1;
/** Quanto a tampa da parede sobra para cada lado. */
export const WALL_CAP_OVERHANG = 0.03;

export interface HatPlanes {
  /** (nx, nz, d): o chapéu vive onde dot(n, p - bola) >= -d, com n da peça para a bola. */
  planes: THREE.Vector3[];
  count: number;
}

export function createHatPlanes(): HatPlanes {
  return { planes: Array.from({ length: MAX_HAT_PLANES }, () => new THREE.Vector3()), count: 0 };
}

/** Outra bola com chapéu; as duas abas dividem o espaço entre elas. */
export interface HatNeighbor {
  x: number;
  z: number;
  /** Altura do ponto mais baixo da bola. */
  bottomY: number;
}

/** Planos que limitam o chapéu da bola em (x, z), com a base da bola em `bottomY`. */
export function collectHatPlanes(
  hole: Hole,
  x: number,
  z: number,
  bottomY: number,
  time: number,
  neighbors: readonly HatNeighbor[],
  out: HatPlanes,
): void {
  out.count = 0;
  const hatY = bottomY + HAT_BASE;

  /** Peça de raio `radius` em torno de (cx, cz), com topo em `topY`. */
  const add = (cx: number, cz: number, radius: number, topY: number): void => {
    const dx = x - cx;
    const dz = z - cz;
    // Roda dezenas de vezes por quadro, e o Math.hypot aloca a cada chamada.
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 1e-4) return;
    // Peça mais baixa que o chapéu: o plano recua aos poucos, sem salto visível.
    const relax = Math.max(0, hatY - (topY - 0.1)) * 4;
    const d = Math.max(MIN_PLANE_DIST, dist - radius - GAP) + relax;
    if (d >= HAT_REACH) return;
    let slot = out.count;
    if (slot === MAX_HAT_PLANES) {
      // Cheio: troca o mais distante, que é o que menos aparece.
      slot = 0;
      for (let i = 1; i < MAX_HAT_PLANES; i++) {
        if (out.planes[i]!.z > out.planes[slot]!.z) slot = i;
      }
      if (out.planes[slot]!.z <= d) return;
    } else {
      out.count++;
    }
    out.planes[slot]!.set(dx / dist, dz / dist, d);
  };

  const addSegment = (a: Point2, b: Point2, radius: number, topY: number): void => {
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    const raw = len2 === 0 ? 0 : ((x - a.x) * abx + (z - a.z) * abz) / len2;
    const t = Math.max(0, Math.min(1, raw));
    add(a.x + abx * t, a.z + abz * t, radius, topY);
  };

  for (const w of hole.walls) {
    const base = Math.max(heightAt(hole, w.a.x, w.a.z), heightAt(hole, w.b.x, w.b.z));
    addSegment(w.a, w.b, WALL_HALF_WIDTH, base + WALL_HEIGHT + WALL_CAP_HEIGHT);
  }
  for (const b of hole.bumpers) {
    add(b.pos.x, b.pos.z, b.radius * 1.06, heightAt(hole, b.pos.x, b.pos.z) + 0.75);
  }
  for (const s of hole.sweepers) {
    if (s.length <= 0) continue;
    const y = heightAt(hole, s.center.x, s.center.z);
    add(s.center.x, s.center.z, SWEEPER_HUB_RADIUS - 0.06, y + 0.71);
    const blades = s.blades ?? 1;
    for (let i = 0; i < blades; i++) {
      const angle = s.angle0 + s.angularSpeed * time + (i * Math.PI * 2) / blades;
      const tip = { x: s.center.x + Math.cos(angle) * s.length, z: s.center.z + Math.sin(angle) * s.length };
      addSegment(s.center, tip, SWEEPER_ARM_HALF_WIDTH + 0.02, y + 0.48);
    }
  }
  for (const mw of hole.movingWalls ?? []) {
    const seg = movingWallSegment(mw, time);
    addSegment(seg.a, seg.b, GATE_HALF_WIDTH, heightAt(hole, seg.center.x, seg.center.z) + 0.665);
  }
  for (const p of hole.heights) {
    const cx = Math.max(p.rect.minX, Math.min(p.rect.maxX, x));
    const cz = Math.max(p.rect.minZ, Math.min(p.rect.maxZ, z));
    const top = p.height0 + p.gradX * (cx - p.rect.minX) + p.gradZ * (cz - p.rect.minZ);
    // Só a lateral de quem está embaixo; 0.03 é o friso claro da borda.
    if (top - bottomY > LEDGE_MAX_STEP) add(cx, cz, 0.03, top + 0.04);
  }
  for (const n of neighbors) {
    const dist = Math.hypot(n.x - x, n.z - z);
    // Bolas empilhadas (tee) não têm espaço a dividir.
    if (dist < 0.36 || Math.abs(n.bottomY - bottomY) > 0.5) continue;
    add((x + n.x) / 2, (z + n.z) / 2, 0, Infinity);
  }
}

interface HatUniforms {
  uHatPlanes: { value: THREE.Vector3[] };
  uHatPlaneCount: { value: number };
  /** Base do chapéu no mundo. */
  uHatOrigin: { value: THREE.Vector3 };
}

export interface HatClearance extends HatPlanes {
  uniforms: HatUniforms;
  depthMaterial: THREE.MeshDepthMaterial;
}

const PARS = /* glsl */ `
uniform vec3 uHatPlanes[${MAX_HAT_PLANES}];
uniform int uHatPlaneCount;
uniform vec3 uHatOrigin;
`;

// Duas passadas: em quina fechada, resolver um plano pode reentrar no outro.
const FOLD = /* glsl */ `
#include <begin_vertex>
if (uHatPlaneCount > 0) {
  vec3 hatFrom = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vec3 hatPos = hatFrom;
  for (int pass = 0; pass < 2; pass++) {
    for (int i = 0; i < ${MAX_HAT_PLANES}; i++) {
      if (i >= uHatPlaneCount) break;
      vec3 plane = uHatPlanes[i];
      float over = -plane.z - dot(plane.xy, hatPos.xz - uHatOrigin.xz);
      if (over > 0.0) {
        // A dobra guarda um pouco da espessura, senão as camadas ficam coplanares.
        float layer = clamp(hatPos.y - uHatOrigin.y, 0.0, 0.1) * 0.3 * smoothstep(0.0, 0.06, over);
        hatPos.y += over * 0.55;
        hatPos.xz += plane.xy * (over + layer);
      }
      // Perto do topo, a tampa da parede sobra para fora da face.
      float cap = ${(WALL_CAP_OVERHANG + 0.005).toFixed(3)} * smoothstep(0.14, 0.22, hatPos.y - uHatOrigin.y);
      over = cap - plane.z - dot(plane.xy, hatPos.xz - uHatOrigin.xz);
      if (over > 0.0) hatPos.xz += plane.xy * over;
    }
  }
  transformed += inverse(mat3(modelMatrix)) * (hatPos - hatFrom);
}
`;

function patchMaterial(mat: THREE.Material, uniforms: HatUniforms): void {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = PARS + shader.vertexShader.replace('#include <begin_vertex>', FOLD);
  };
  mat.customProgramCacheKey = () => 'jolf-hat-clearance';
}

/** Prepara um chapéu recém-criado (materiais só dele) para respeitar os planos. */
export function attachHatClearance(hat: THREE.Group): HatClearance {
  const { planes } = createHatPlanes();
  const uniforms: HatUniforms = {
    uHatPlanes: { value: planes },
    uHatPlaneCount: { value: 0 },
    uHatOrigin: { value: new THREE.Vector3() },
  };
  // A sombra usa a mesma dobra, senão a aba reta apareceria do outro lado.
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchMaterial(depthMaterial, uniforms);
  hat.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      patchMaterial(m, uniforms);
    }
    mesh.customDepthMaterial = depthMaterial;
  });
  return { planes, count: 0, uniforms, depthMaterial };
}

/** Atualiza os planos do chapéu já posicionado sobre a bola. */
export function updateHatClearance(
  clearance: HatClearance,
  hat: THREE.Group,
  hole: Hole,
  bottomY: number,
  time: number,
  neighbors: readonly HatNeighbor[],
): void {
  collectHatPlanes(hole, hat.position.x, hat.position.z, bottomY, time, neighbors, clearance);
  clearance.uniforms.uHatPlaneCount.value = clearance.count;
  clearance.uniforms.uHatOrigin.value.copy(hat.position);
}
