import {
  heightAt,
  SeededRng,
  type Hole,
  type Rect,
  type Sweeper,
} from '@julf/engine';
import * as THREE from 'three';

/**
 * Constrói a cena 3D de um buraco a partir dos dados da engine.
 * Toda a geometria deriva do Hole (mesma fonte da física): paredes,
 * zonas, patches de altura, ventiladores, bumpers, varredores e cup.
 * Texturas/sprites vêm de public/assets (pacote M0).
 */

const ASSET = (p: string) => `./assets/${p}`;

const textureCache = new Map<string, THREE.Texture>();

function loadTex(path: string, repeatX = 1, repeatY = 1): THREE.Texture {
  const key = `${path}|${repeatX}|${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const base = textureCache.get(path);
  let tex: THREE.Texture;
  if (base) {
    tex = base.clone();
    tex.needsUpdate = true;
  } else {
    tex = new THREE.TextureLoader().load(ASSET(path));
    textureCache.set(path, tex);
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

function stdMat(opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0, ...opts });
}

export interface CourseScene {
  group: THREE.Group;
  /** Grupos das hélices (girar em .rotation.y). */
  bladeGroups: THREE.Group[];
  /** Braços dos varredores (girar conforme o relógio da tacada/animação). */
  sweepers: { group: THREE.Group; sweeper: Sweeper }[];
  /** Texturas de água (animar offset). */
  waterTextures: THREE.Texture[];
  /** Faixas de vento decorativas por zona de ventilador. */
  windStreaks: { mesh: THREE.Mesh; rect: Rect; dir: { x: number; z: number }; offset: number }[];
  flagGroup: THREE.Group | null;
}

const SURFACE_TEXTURE: Record<string, string> = {
  sand: 'textures/sand_tile.png',
  ice: 'textures/ice_tile.png',
  water: 'textures/water_tile.png',
  grassAlt: 'textures/grass_tile_alt.png',
};

function patchHeightAt(hole: Hole, patchIndex: number, x: number, z: number): number {
  const patch = hole.heights[patchIndex]!;
  return (
    patch.height0 +
    patch.gradX * (x - patch.rect.minX) +
    patch.gradZ * (z - patch.rect.minZ)
  );
}

function buildHeightPatch(hole: Hole, patchIndex: number): THREE.Group {
  const patch = hole.heights[patchIndex]!;
  const w = patch.rect.maxX - patch.rect.minX;
  const d = patch.rect.maxZ - patch.rect.minZ;
  const cx = (patch.rect.minX + patch.rect.maxX) / 2;
  const cz = (patch.rect.minZ + patch.rect.maxZ) / 2;
  const group = new THREE.Group();

  // Topo inclinado (plano do patch), levemente elevado p/ não brigar com o chão.
  const topGeo = new THREE.PlaneGeometry(w, d, 4, 4);
  topGeo.rotateX(-Math.PI / 2);
  const pos = topGeo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    pos.setY(i, patchHeightAt(hole, patchIndex, cx + lx, cz + lz) + 0.015);
  }
  topGeo.computeVertexNormals();
  const top = new THREE.Mesh(
    topGeo,
    stdMat({ map: loadTex('textures/grass_tile.png', w / 4, d / 4) }),
  );
  top.position.set(cx, 0, cz);
  top.receiveShadow = true;
  group.add(top);

  // Saia de terra nas 4 bordas, do topo do patch até abaixo do chão vizinho.
  const corners: [number, number][] = [
    [patch.rect.minX, patch.rect.minZ],
    [patch.rect.maxX, patch.rect.minZ],
    [patch.rect.maxX, patch.rect.maxZ],
    [patch.rect.minX, patch.rect.maxZ],
  ];
  const skirtPos: number[] = [];
  const skirtIdx: number[] = [];
  let vi = 0;
  for (let e = 0; e < 4; e++) {
    const [x1, z1] = corners[e]!;
    const [x2, z2] = corners[(e + 1) % 4]!;
    const h1 = patchHeightAt(hole, patchIndex, x1, z1);
    const h2 = patchHeightAt(hole, patchIndex, x2, z2);
    skirtPos.push(x1, h1, z1, x2, h2, z2, x2, -0.06, z2, x1, -0.06, z1);
    skirtIdx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setIndex(skirtIdx);
  // UV simples para a textura de terra não deformar a contagem.
  const uv: number[] = [];
  for (let i = 0; i < vi; i++) uv.push((i % 4) * 0.5, i % 4 < 2 ? 1 : 0);
  skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(
    skirtGeo,
    stdMat({ map: loadTex('textures/dirt_side.png', 2, 1), side: THREE.DoubleSide }),
  );
  skirt.receiveShadow = true;
  skirt.castShadow = true;
  group.add(skirt);
  return group;
}

function crossedPlanes(
  texturePath: string,
  width: number,
  height: number,
): THREE.Group {
  const group = new THREE.Group();
  const mat = stdMat({
    map: loadTex(texturePath),
    transparent: true,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  for (const rotY of [0, Math.PI / 2]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    plane.rotation.y = rotY;
    plane.position.y = height / 2;
    plane.castShadow = true;
    group.add(plane);
  }
  return group;
}

export function buildCourse(hole: Hole): CourseScene {
  const group = new THREE.Group();
  const bladeGroups: THREE.Group[] = [];
  const sweepers: CourseScene['sweepers'] = [];
  const waterTextures: THREE.Texture[] = [];
  const windStreaks: CourseScene['windStreaks'] = [];
  let flagGroup: THREE.Group | null = null;

  const bw = hole.bounds.maxX - hole.bounds.minX;
  const bd = hole.bounds.maxZ - hole.bounds.minZ;
  const bcx = (hole.bounds.minX + hole.bounds.maxX) / 2;
  const bcz = (hole.bounds.minZ + hole.bounds.maxZ) / 2;

  // Ilha: laje com margem de grama ao redor da área jogável.
  const MARGIN = 3;
  const slabW = bw + MARGIN * 2;
  const slabD = bd + MARGIN * 2;
  const dirtTexSide = loadTex('textures/dirt_side.png', Math.max(slabW, slabD) / 4, 1);
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(slabW, 1.4, slabD),
    [
      stdMat({ map: dirtTexSide }),
      stdMat({ map: dirtTexSide }),
      stdMat({ map: loadTex('textures/grass_tile.png', slabW / 4, slabD / 4) }),
      stdMat({ color: 0x5b4632 }),
      stdMat({ map: dirtTexSide }),
      stdMat({ map: dirtTexSide }),
    ],
  );
  slab.position.set(bcx, -0.7, bcz);
  slab.receiveShadow = true;
  group.add(slab);

  // Zonas de superfície (desenham sobre o chão; água animada via offset).
  for (const zone of hole.surfaces) {
    const zw = zone.rect.maxX - zone.rect.minX;
    const zd = zone.rect.maxZ - zone.rect.minZ;
    const texPath = SURFACE_TEXTURE[zone.surface] ?? 'textures/grass_tile.png';
    const tex = loadTex(texPath, Math.max(1, zw / 4), Math.max(1, zd / 4));
    if (zone.surface === 'water') waterTextures.push(tex);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(zw, zd),
      stdMat({ map: tex, roughness: zone.surface === 'ice' ? 0.35 : 0.92 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(
      (zone.rect.minX + zone.rect.maxX) / 2,
      zone.surface === 'water' ? 0.03 : 0.02,
      (zone.rect.minZ + zone.rect.maxZ) / 2,
    );
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Patches de altura (rampas/platôs).
  hole.heights.forEach((_, i) => group.add(buildHeightPatch(hole, i)));

  // Paredes.
  const wallMat = stdMat({ map: loadTex('textures/stone_wall.png', 2, 1) });
  for (const wall of hole.walls) {
    const dx = wall.b.x - wall.a.x;
    const dz = wall.b.z - wall.a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const baseY = Math.min(heightAt(hole, wall.a.x, wall.a.z), heightAt(hole, wall.b.x, wall.b.z)) - 0.25;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len + 0.36, 1.5, 0.36), wallMat);
    mesh.position.set((wall.a.x + wall.b.x) / 2, baseY + 0.75, (wall.a.z + wall.b.z) / 2);
    mesh.rotation.y = -Math.atan2(dz, dx);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Bumpers.
  for (const bumper of hole.bumpers) {
    const y = heightAt(hole, bumper.pos.x, bumper.pos.z);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(bumper.radius, bumper.radius, 0.85, 28),
      [
        stdMat({ map: loadTex('textures/bumper_texture.png', 2, 1), roughness: 0.35 }),
        stdMat({ color: 0xe23b3b, roughness: 0.4 }),
        stdMat({ color: 0xe23b3b, roughness: 0.4 }),
      ],
    );
    body.position.set(bumper.pos.x, y + 0.425, bumper.pos.z);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(bumper.radius * 0.55, 20, 14),
      stdMat({ color: 0xfff3f3, roughness: 0.3 }),
    );
    knob.scale.y = 0.55;
    knob.position.set(bumper.pos.x, y + 0.9, bumper.pos.z);
    knob.castShadow = true;
    group.add(knob);
  }

  // Ventiladores: base + hélice girando + faixas de vento na zona.
  for (const fan of hole.fans) {
    const cx = (fan.rect.minX + fan.rect.maxX) / 2;
    const cz = (fan.rect.minZ + fan.rect.maxZ) / 2;
    const cy = heightAt(hole, cx, cz);
    const fanGroup = new THREE.Group();
    fanGroup.position.set(cx, cy, cz);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 1.0, 0.5, 24),
      stdMat({ color: 0x54677c, roughness: 0.5, metalness: 0.35 }),
    );
    base.position.y = 0.25;
    base.castShadow = true;
    fanGroup.add(base);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.34, 16),
      stdMat({ color: 0x9fb4c8, roughness: 0.35, metalness: 0.5 }),
    );
    hub.position.y = 0.6;
    fanGroup.add(hub);
    const blades = new THREE.Group();
    const bladeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.65),
      stdMat({
        map: loadTex('sprites/fan_blades.png'),
        transparent: true,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
      }),
    );
    bladeMesh.rotation.x = -Math.PI / 2;
    blades.add(bladeMesh);
    blades.position.y = 0.78;
    fanGroup.add(blades);
    bladeGroups.push(blades);
    group.add(fanGroup);

    // Faixas de vento deslizando pela zona (animadas no GameCanvas).
    for (let i = 0; i < 5; i++) {
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 0.55),
        new THREE.MeshBasicMaterial({
          map: loadTex('sprites/wind_streak.png'),
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
        }),
      );
      streak.rotation.x = -Math.PI / 2;
      streak.rotation.z = -Math.atan2(fan.dir.z, fan.dir.x);
      streak.position.set(cx, cy + 0.45, cz);
      group.add(streak);
      windStreaks.push({
        mesh: streak,
        rect: fan.rect,
        dir: fan.dir,
        offset: i * 0.23,
      });
    }
  }

  // Varredores: grupo girando em torno do centro.
  for (const sweeper of hole.sweepers) {
    const y = heightAt(hole, sweeper.center.x, sweeper.center.z);
    const pivot = new THREE.Group();
    pivot.position.set(sweeper.center.x, y, sweeper.center.z);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 1.0, 14),
      stdMat({ color: 0xffb03a, roughness: 0.45 }),
    );
    post.position.y = 0.5;
    post.castShadow = true;
    pivot.add(post);
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(sweeper.length, 0.42, 0.3),
      stdMat({ color: 0xff7847, roughness: 0.5 }),
    );
    arm.position.set(sweeper.length / 2, 0.62, 0);
    arm.castShadow = true;
    pivot.add(arm);
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 12),
      stdMat({ color: 0xfff1d6, roughness: 0.35 }),
    );
    tip.position.set(sweeper.length, 0.62, 0);
    pivot.add(tip);
    group.add(pivot);
    sweepers.push({ group: pivot, sweeper });
  }

  // Cup + bandeira.
  {
    const cupY = heightAt(hole, hole.cup.pos.x, hole.cup.pos.z);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(hole.cup.radius, hole.cup.radius, 0.06, 28),
      stdMat({ color: 0xf5f5f5, roughness: 0.4 }),
    );
    rim.position.set(hole.cup.pos.x, cupY + 0.03, hole.cup.pos.z);
    group.add(rim);
    const holeDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(hole.cup.radius * 0.82, hole.cup.radius * 0.82, 0.08, 28),
      stdMat({ color: 0x050505, roughness: 1 }),
    );
    holeDisc.position.set(hole.cup.pos.x, cupY + 0.045, hole.cup.pos.z);
    group.add(holeDisc);

    flagGroup = new THREE.Group();
    const poleX = hole.cup.pos.x;
    const poleZ = hole.cup.pos.z - hole.cup.radius - 0.1;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 2.3, 10),
      stdMat({ color: 0xffffff, roughness: 0.35 }),
    );
    pole.position.set(poleX, cupY + 1.15, poleZ);
    pole.castShadow = true;
    flagGroup.add(pole);
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, 0, 1.05, -0.2, 0, 0, -0.45, 0],
        3,
      ),
    );
    flagGeo.computeVertexNormals();
    const flag = new THREE.Mesh(
      flagGeo,
      stdMat({ color: 0xe23b3b, side: THREE.DoubleSide, roughness: 0.6 }),
    );
    flag.position.set(poleX, cupY + 2.28, poleZ);
    flag.castShadow = true;
    flagGroup.add(flag);
    group.add(flagGroup);
  }

  // Tee: anel branco.
  {
    const teeY = heightAt(hole, hole.tee.x, hole.tee.z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.95, 32),
      stdMat({ color: 0xffffff, roughness: 0.6 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hole.tee.x, teeY + 0.025, hole.tee.z);
    group.add(ring);
  }

  // Decorações na margem da ilha (fora da área jogável) + nuvens.
  const decoRng = new SeededRng(
    `deco:${hole.tee.x},${hole.tee.z}->${hole.cup.pos.x},${hole.cup.pos.z}:${bw}x${bd}`,
  );
  const decoSprites: [string, number, number][] = [
    ['sprites/tree_pine.png', 3.0, 4.0],
    ['sprites/tree_round.png', 2.8, 3.6],
    ['sprites/bush.png', 1.9, 1.4],
    ['sprites/flowers.png', 1.5, 1.1],
    ['sprites/rock.png', 1.7, 1.3],
  ];
  for (let i = 0; i < 26; i++) {
    const [path, w, h] = decoSprites[decoRng.int(0, decoSprites.length - 1)]!;
    // Ponto na margem: sorteia na borda externa da laje e empurra para dentro.
    let x = hole.bounds.minX + decoRng.range(-MARGIN + 0.5, bw + MARGIN - 0.5);
    let z = hole.bounds.minZ + decoRng.range(-MARGIN + 0.5, bd + MARGIN - 0.5);
    if (x > hole.bounds.minX - 0.4 && x < hole.bounds.maxX + 0.4) {
      z = decoRng.chance(0.5)
        ? hole.bounds.minZ - decoRng.range(0.6, MARGIN - 0.5)
        : hole.bounds.maxZ + decoRng.range(0.6, MARGIN - 0.5);
    } else if (z > hole.bounds.minZ - 0.4 && z < hole.bounds.maxZ + 0.4) {
      x = decoRng.chance(0.5)
        ? hole.bounds.minX - decoRng.range(0.6, MARGIN - 0.5)
        : hole.bounds.maxX + decoRng.range(0.6, MARGIN - 0.5);
    }
    const deco = crossedPlanes(path, w, h);
    deco.position.set(x, 0, z);
    deco.rotation.y = decoRng.range(0, Math.PI);
    group.add(deco);
  }
  for (let i = 0; i < 5; i++) {
    const cloud = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: loadTex('sprites/cloud.png'),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    cloud.scale.set(7, 3.4, 1);
    // Nuvens só fora do campo (anel externo) para não cobrir o cup.
    const cloudAngle = decoRng.range(0, Math.PI * 2);
    const cloudRadius = Math.max(bw, bd) * decoRng.range(0.85, 1.3);
    cloud.position.set(
      bcx + Math.cos(cloudAngle) * cloudRadius,
      decoRng.range(9, 14),
      bcz + Math.sin(cloudAngle) * cloudRadius * 0.7,
    );
    group.add(cloud);
  }

  return { group, bladeGroups, sweepers, waterTextures, windStreaks, flagGroup };
}
