import { heightAt, LEDGE_MAX_STEP, type Hole, type Rect } from '@jolf/engine';
import * as THREE from 'three';

/** Acima das superfícies (areia/gelo, +0.022) e abaixo da água (+0.032). */
const SHADE_Y = 0.028;

/**
 * Oclusão de contato "assada": faixas escuras em degradê no pé das paredes e
 * dos morros. Dá o volume de um SSAO com uma única malha e custo ~zero.
 */
export function buildContactShade(hole: Hole, floorRects: readonly Rect[], wallT: number): THREE.Mesh {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const onFloor = (x: number, z: number): boolean =>
    floorRects.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);

  /** Faixa ao longo de A->B, do lado (nx,nz), de `off` até `off+width`. */
  const strip = (
    ax: number, az: number, bx: number, bz: number,
    nx: number, nz: number, off: number, width: number, alphaA: number, alphaB: number,
  ): void => {
    const e = off + 0.02;
    const yA = heightAt(hole, ax + nx * e, az + nz * e) + SHADE_Y;
    const yB = heightAt(hole, bx + nx * e, bz + nz * e) + SHADE_Y;
    const far = off + width;
    const base = pos.length / 3;
    pos.push(
      ax + nx * off, yA, az + nz * off,
      bx + nx * off, yB, bz + nz * off,
      bx + nx * far, yB, bz + nz * far,
      ax + nx * far, yA, az + nz * far,
    );
    col.push(0, 0, 0, alphaA, 0, 0, 0, alphaB, 0, 0, 0, 0, 0, 0, 0, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (const w of hole.walls) {
    const dx = w.b.x - w.a.x;
    const dz = w.b.z - w.a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const ux = dx / len;
    const uz = dz / len;
    const parts = Math.max(1, Math.ceil(len / 2));
    for (const side of [1, -1]) {
      const nx = -uz * side;
      const nz = ux * side;
      for (let i = 0; i < parts; i++) {
        const s0 = (len * i) / parts;
        const s1 = (len * (i + 1)) / parts;
        const mid = (s0 + s1) / 2;
        const probe = wallT / 2 + 0.3;
        if (!onFloor(w.a.x + ux * mid + nx * probe, w.a.z + uz * mid + nz * probe)) continue;
        // Encurta 1 mm nas pontas: a altura é lida do lado certo da borda.
        const a = s0 + 1e-3;
        const b = s1 - 1e-3;
        strip(
          w.a.x + ux * a, w.a.z + uz * a, w.a.x + ux * b, w.a.z + uz * b,
          nx, nz, wallT / 2 - 0.02, 0.62, 0.42, 0.42,
        );
      }
    }
  }

  forEachLedge(hole, (l) => {
    const alpha = (step: number): number => Math.min(0.5, Math.max(0, step) * 0.5);
    strip(l.ax, l.az, l.bx, l.bz, l.nx, l.nz, 0, 0.75, alpha(l.stepA), alpha(l.stepB));
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
  );
  mesh.renderOrder = -1;
  return mesh;
}

/** Friso claro na borda dos morros: mostra de longe onde há degrau. */
export function buildLedgeTrim(hole: Hole, material: THREE.Material): THREE.Mesh | null {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const quad = (p: number[], n: [number, number, number]): void => {
    const base = pos.length / 3;
    pos.push(...p);
    for (let i = 0; i < 4; i++) nor.push(...n);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const IN = 0.13;
  const UP = 0.04;
  const OUT = 0.03;
  const DROP = 0.13;
  forEachLedge(hole, (l) => {
    const yA = l.topA + UP;
    const yB = l.topB + UP;
    const ox = l.nx * OUT;
    const oz = l.nz * OUT;
    const ix = -l.nx * IN;
    const iz = -l.nz * IN;
    // Ordem dos vértices escolhida para a face apontar para fora/para cima.
    quad(
      [
        l.ax + ox, yA, l.az + oz, l.bx + ox, yB, l.bz + oz,
        l.bx + ix, yB, l.bz + iz, l.ax + ix, yA, l.az + iz,
      ],
      [0, 1, 0],
    );
    quad(
      [
        l.ax + ox, yA - DROP, l.az + oz, l.bx + ox, yB - DROP, l.bz + oz,
        l.bx + ox, yB, l.bz + oz, l.ax + ox, yA, l.az + oz,
      ],
      [l.nx, 0, l.nz],
    );
  });
  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

interface Ledge {
  ax: number; az: number; bx: number; bz: number;
  /** Normal para fora do morro. */
  nx: number; nz: number;
  topA: number; topB: number;
  stepA: number; stepB: number;
}

/** Percorre as bordas de patches com desnível, com A->B orientado para a face apontar para fora. */
function forEachLedge(hole: Hole, visit: (l: Ledge) => void): void {
  const floors = hole.floorRects ?? [hole.bounds];
  const EPS = 1e-3;
  for (const p of hole.heights) {
    const { minX, maxX, minZ, maxZ } = p.rect;
    const top = (x: number, z: number): number =>
      p.height0 + p.gradX * (x - minX) + p.gradZ * (z - minZ);
    const edges: [number, number, number, number, number, number][] = [
      [maxX, minZ, minX, minZ, 0, -1],
      [minX, maxZ, maxX, maxZ, 0, 1],
      [minX, minZ, minX, maxZ, -1, 0],
      [maxX, maxZ, maxX, minZ, 1, 0],
    ];
    for (const [ax, az, bx, bz, nx, nz] of edges) {
      const mx = (ax + bx) / 2 + nx * 0.05;
      const mz = (az + bz) / 2 + nz * 0.05;
      // Só bordas voltadas para piso jogável (as externas já têm parede).
      if (!floors.some((r) => mx > r.minX && mx < r.maxX && mz > r.minZ && mz < r.maxZ)) continue;
      const tx = Math.sign(bx - ax) * EPS;
      const tz = Math.sign(bz - az) * EPS;
      const topA = top(ax, az);
      const topB = top(bx, bz);
      const stepA = topA - heightAt(hole, ax + tx + nx * EPS, az + tz + nz * EPS);
      const stepB = topB - heightAt(hole, bx - tx + nx * EPS, bz - tz + nz * EPS);
      if (Math.max(stepA, stepB) <= LEDGE_MAX_STEP) continue;
      visit({ ax, az, bx, bz, nx, nz, topA, topB, stepA, stepB });
    }
  }
}
