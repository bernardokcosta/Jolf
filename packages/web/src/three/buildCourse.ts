import {
  CELL,
  heightAt,
  movingWallSegment,
  SeededRng,
  WALL_HALF_WIDTH,
  type Hole,
  type HoleTheme,
  type MovingWall,
  type Rect,
  type Sweeper,
} from '@jolf/engine';
import * as THREE from 'three';
import { batchStaticMeshes } from './batchStatic';
import { buildContactShade, buildLedgeTrim } from './groundDetail';
import { WALL_CAP_HEIGHT, WALL_CAP_OVERHANG, WALL_HEIGHT } from './hatClearance';
import { getPbrTextureSet, preloadPbrTextures, type PbrSurfaceId } from './proceduralTextures';

/**
 * Constrói a cena 3D de um buraco a partir dos dados da engine.
 * - Piso moldado em ilhas/corredores (`hole.floorRects`) com grama xadrez suave.
 * - 6 temas visuais (meadow, sunset, glacier, desert, candy, night).
 * - Bordas baixas estilo mini-golfe com trilho superior colorido e postes de quina.
 * - Bandeira pivoteada no mastro (sem orbitar a origem!) com pano ondulando.
 * - Árvores, pedras e arbustos 3D low-poly estilizados ao redor da ilha.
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

const PRELOAD_SPRITES = [
  'sprites/fan_blades.webp',
  'sprites/arrow_chevron.webp',
  'sprites/wind_streak.webp',
  'sprites/dust_puff.webp',
  'sprites/splash.webp',
  'sprites/sparkle.webp',
] as const;

let preloaded = false;
/** Pré-carrega sprites leves (~40KB) e pré-gera as texturas PBR procedurais (0KB de rede). */
export function preloadCourseTextures(): void {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;
  for (const p of PRELOAD_SPRITES) {
    loadTex(p, 1, 1);
  }
  preloadPbrTextures();
}

/**
 * Peça plana vista dos dois lados. Sem `forceSinglePass`, o three desenha a
 * transparente duas vezes e recalcula o shader dela em todo quadro.
 */
const FLAT_TWO_SIDED = { side: THREE.DoubleSide, forceSinglePass: true } as const;

function stdMat(opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02, ...opts });
}

function pbrStdMat(
  surface: PbrSurfaceId,
  repeatX: number,
  repeatY: number,
  normalScale: number,
  opts: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const pbr = getPbrTextureSet(surface, repeatX, repeatY);
  return new THREE.MeshStandardMaterial({
    roughness: 1.0,
    metalness: 0.02,
    ...(pbr
      ? {
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(normalScale, normalScale),
          roughnessMap: pbr.roughnessMap,
        }
      : {}),
    ...opts,
  });
}

function pbrPhysMat(
  surface: PbrSurfaceId,
  repeatX: number,
  repeatY: number,
  normalScale: number,
  opts: THREE.MeshPhysicalMaterialParameters,
): THREE.MeshPhysicalMaterial {
  const pbr = getPbrTextureSet(surface, repeatX, repeatY);
  return new THREE.MeshPhysicalMaterial({
    roughness: 1.0,
    metalness: 0.04,
    ...(pbr
      ? {
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(normalScale, normalScale),
          roughnessMap: pbr.roughnessMap,
        }
      : {}),
    ...opts,
  });
}

export interface ThemePalette {
  skyTop: number;
  skyBottom: number;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  grassA: number;
  grassB: number;
  skirtColor: number;
  wallSurface: PbrSurfaceId;
  wallTint: number;
  railCap: number;
  railEmissive: number;
  flagColor: number;
  treePrimary: number;
  treeSecondary: number;
  trunkColor: number;
  rockColor: number;
  waterTint: number;
  cloudColor: number;
  isNight: boolean;
}

export const THEME_PALETTES: Record<HoleTheme, ThemePalette> = {
  meadow: {
    skyTop: 0x5ab2ff,
    skyBottom: 0xd4efff,
    fog: 0xcbe8ff,
    sunColor: 0xfff6e0,
    sunIntensity: 1.9,
    hemiSky: 0xd8f0ff,
    hemiGround: 0x4f7f44,
    grassA: 0x7be06c,
    grassB: 0x62ca59,
    skirtColor: 0x8a6443,
    wallSurface: 'woodPlanks',
    wallTint: 0xdeb07e,
    railCap: 0xfff4df,
    railEmissive: 0x000000,
    flagColor: 0xff4252,
    treePrimary: 0x2f9e52,
    treeSecondary: 0x4bc469,
    trunkColor: 0x6b4428,
    rockColor: 0x9aa4ad,
    waterTint: 0x4ec5ff,
    cloudColor: 0xffffff,
    isNight: false,
  },
  sunset: {
    skyTop: 0x5c4b99,
    skyBottom: 0xffb27d,
    fog: 0xffc699,
    sunColor: 0xffc98a,
    sunIntensity: 2.0,
    hemiSky: 0xffcfb0,
    hemiGround: 0x634b42,
    grassA: 0x6fd17d,
    grassB: 0x57b86a,
    skirtColor: 0x995843,
    wallSurface: 'pastelWall',
    wallTint: 0xffcfb8,
    railCap: 0xff8a65,
    railEmissive: 0x1a0700,
    flagColor: 0xffd54f,
    treePrimary: 0x2f7d57,
    treeSecondary: 0xe67e45,
    trunkColor: 0x59342a,
    rockColor: 0x9c7b75,
    waterTint: 0x6cb8e8,
    cloudColor: 0xffe0cc,
    isNight: false,
  },
  glacier: {
    skyTop: 0x4f8bd6,
    skyBottom: 0xdcf4ff,
    fog: 0xd4f0ff,
    sunColor: 0xf2faff,
    sunIntensity: 1.85,
    hemiSky: 0xe3f6ff,
    hemiGround: 0x5c8099,
    grassA: 0x8fe6d8,
    grassB: 0x72d1c4,
    skirtColor: 0x6b92b5,
    wallSurface: 'ice',
    wallTint: 0xd6f4ff,
    railCap: 0xffffff,
    railEmissive: 0x082030,
    flagColor: 0xff5a7a,
    treePrimary: 0x3b8c8c,
    treeSecondary: 0xc2eff5,
    trunkColor: 0x594d4a,
    rockColor: 0x9fb8cc,
    waterTint: 0x3bb8f5,
    cloudColor: 0xf5fbff,
    isNight: false,
  },
  desert: {
    skyTop: 0x5ca4e6,
    skyBottom: 0xfce0b0,
    fog: 0xf7dcb0,
    sunColor: 0xffe7b3,
    sunIntensity: 2.1,
    hemiSky: 0xfff0d1,
    hemiGround: 0x9c7a49,
    grassA: 0xa4d169,
    grassB: 0x8ebd57,
    skirtColor: 0xc48a52,
    wallSurface: 'sand',
    wallTint: 0xf2c58a,
    railCap: 0xd97343,
    railEmissive: 0x000000,
    flagColor: 0x29b6f6,
    treePrimary: 0x4b9950,
    treeSecondary: 0x74b85e,
    trunkColor: 0x8c5a32,
    rockColor: 0xc9966b,
    waterTint: 0x36c7d9,
    cloudColor: 0xfff7e6,
    isNight: false,
  },
  candy: {
    skyTop: 0x9c7cff,
    skyBottom: 0xffd1eb,
    fog: 0xffd9ef,
    sunColor: 0xfff5fa,
    sunIntensity: 1.85,
    hemiSky: 0xffe6f5,
    hemiGround: 0x8f6294,
    grassA: 0x7ef0c4,
    grassB: 0x64dbb2,
    skirtColor: 0xd47ca8,
    wallSurface: 'pastelWall',
    wallTint: 0xffb3d9,
    railCap: 0xfff3a1,
    railEmissive: 0x100510,
    flagColor: 0xff3d8b,
    treePrimary: 0xff7eb6,
    treeSecondary: 0x9c7cff,
    trunkColor: 0x9e6958,
    rockColor: 0xd6b8e8,
    waterTint: 0x6ee2ff,
    cloudColor: 0xfff0f8,
    isNight: false,
  },
  night: {
    skyTop: 0x131d42,
    skyBottom: 0x2b3f7a,
    fog: 0x233568,
    sunColor: 0xdcecff,
    sunIntensity: 2.05,
    hemiSky: 0x99bef7,
    hemiGround: 0x3b6369,
    grassA: 0x45bd99,
    grassB: 0x359e80,
    skirtColor: 0x333f63,
    wallSurface: 'stoneWall',
    wallTint: 0x5d6d9e,
    railCap: 0x45f7d6,
    railEmissive: 0x1a7a68,
    flagColor: 0xff528b,
    treePrimary: 0x277a70,
    treeSecondary: 0x389c8c,
    trunkColor: 0x4a3b47,
    rockColor: 0x5c6d99,
    waterTint: 0x2994c7,
    cloudColor: 0x4d63a1,
    isNight: true,
  },
};

export interface CourseScene {
  group: THREE.Group;
  palette: ThemePalette;
  /** Grupos das hélices (girar em .rotation.y). */
  bladeGroups: THREE.Group[];
  /** Braços dos varredores (girar conforme o relógio da tacada/animação). */
  sweepers: { group: THREE.Group; sweeper: Sweeper }[];
  /** Portões deslizantes sincronizados com o relógio contínuo do buraco. */
  movingWalls: { mesh: THREE.Group; wall: MovingWall }[];
  /** Discos giratórios de portais. */
  portalDiscs: THREE.Mesh[];
  /** Anéis pulsantes de campos magnéticos / poços gravitacionais. */
  magnetRings: { mesh: THREE.Mesh; attract: boolean; phase: number }[];
  /** Texturas de faixas turbo (animar offset.x para efeito de velocidade), só deste campo. */
  boostTextures: THREE.Texture[];
  /** Texturas de água (animar offset). */
  waterTextures: THREE.Texture[];
  /** Normal maps de água (animar em contra-fluxo para ondulação realista). */
  waterNormalTextures: THREE.Texture[];
  /** Uniforme de tempo compartilhado pelos shaders de água animada (custo O(1) na CPU). */
  waterTimeUniform: { value: number };
  /** Faixas de vento decorativas por zona de ventilador. */
  windStreaks: { mesh: THREE.Mesh; rect: Rect; dir: { x: number; z: number }; offset: number }[];
  /** Grupo da bandeira pivoteado no mastro (posição fixa na borda do cup). */
  flagGroup: THREE.Group | null;
  /** Malha do pano da bandeira (ondula em torno do mastro). */
  flagCloth: THREE.Mesh | null;
  /** Pás dos moinhos decorativos (giram lentamente). */
  windmillSails: THREE.Group[];
  /** Pilones/cristais flutuantes decorativos (giram e flutuam). */
  floatingPylons: THREE.Object3D[];
}

let cachedBoostTex: THREE.CanvasTexture | null = null;
function buildBoostTexture(): THREE.CanvasTexture | null {
  if (cachedBoostTex) return cachedBoostTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#041221');
  bg.addColorStop(0.5, '#0a2740');
  bg.addColorStop(1, '#041221');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle tech scanlines
  ctx.fillStyle = 'rgba(0, 245, 212, 0.06)';
  for (let y = 16; y < 240; y += 16) ctx.fillRect(0, y, 256, 3);
  // Bordas neon com brilho
  ctx.fillStyle = '#00f5d4';
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillRect(0, 242, 256, 14);
  // Dois chevrons brilhantes com camada de glow apontando para +X
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [col, w] of [['rgba(0, 245, 212, 0.35)', 34], ['#00f5d4', 20], ['#e0fffa', 8]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    for (const ox of [44, 162]) {
      ctx.beginPath();
      ctx.moveTo(ox, 54);
      ctx.lineTo(ox + 54, 128);
      ctx.lineTo(ox, 202);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedBoostTex = tex;
  return tex;
}

const portalTexCache = new Map<number, THREE.CanvasTexture>();
function buildPortalTexture(hexColor: number): THREE.CanvasTexture | null {
  const cached = portalTexCache.get(hexColor);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const col = new THREE.Color(hexColor);
  const css = `#${col.getHexString()}`;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, css);
  grad.addColorStop(0.72, 'rgba(12,20,42,0.88)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Espiral de vórtice luminosa de 4 braços
  ctx.lineCap = 'round';
  for (const [colStr, w] of [['rgba(255,255,255,0.28)', 12], ['rgba(255,255,255,0.85)', 5]] as const) {
    ctx.strokeStyle = colStr;
    ctx.lineWidth = w;
    for (let arm = 0; arm < 4; arm++) {
      ctx.beginPath();
      const base = (arm * Math.PI * 2) / 4;
      for (let t = 0; t < 28; t++) {
        const a = base + t * 0.22;
        const r = 10 + t * 3.8;
        const x = 128 + Math.cos(a) * r;
        const y = 128 + Math.sin(a) * r;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  portalTexCache.set(hexColor, tex);
  return tex;
}

let cachedHazardTex: THREE.CanvasTexture | null = null;
function buildHazardStripeTexture(): THREE.CanvasTexture | null {
  if (cachedHazardTex) return cachedHazardTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#18181b';
  for (let x = -128; x < 384; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 32, 128);
    ctx.lineTo(x - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle top/bottom bevel shading
  const bev = ctx.createLinearGradient(0, 0, 0, 128);
  bev.addColorStop(0, 'rgba(255,255,255,0.2)');
  bev.addColorStop(0.15, 'rgba(255,255,255,0)');
  bev.addColorStop(0.85, 'rgba(0,0,0,0)');
  bev.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = bev;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedHazardTex = tex;
  return tex;
}

let cachedBarrierTex: THREE.CanvasTexture | null = null;
function buildBarrierStripeTexture(): THREE.CanvasTexture | null {
  if (cachedBarrierTex) return cachedBarrierTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#ef4444';
  for (let x = -128; x < 384; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 32, 128);
    ctx.lineTo(x - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  const bev = ctx.createLinearGradient(0, 0, 0, 128);
  bev.addColorStop(0, 'rgba(255,255,255,0.22)');
  bev.addColorStop(0.18, 'rgba(255,255,255,0)');
  bev.addColorStop(0.82, 'rgba(0,0,0,0)');
  bev.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = bev;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedBarrierTex = tex;
  return tex;
}

const SURFACE_PBR: Record<string, PbrSurfaceId> = {
  sand: 'sand',
  ice: 'ice',
  water: 'water',
  grassAlt: 'grassB',
};

function patchHeightAt(hole: Hole, patchIndex: number, x: number, z: number): number {
  const patch = hole.heights[patchIndex]!;
  return (
    patch.height0 +
    patch.gradX * (x - patch.rect.minX) +
    patch.gradZ * (z - patch.rect.minZ)
  );
}

interface HillMaterials {
  flatA: THREE.Material;
  flatB: THREE.Material;
  slopeA: THREE.Material;
  slopeB: THREE.Material;
  skirt: THREE.Material;
}

/** Relevo mais claro que o piso (e rampa entre os dois) para a altura ser legível de cima. */
function buildHillMaterials(palette: ThemePalette): HillMaterials {
  const grass = (id: 'grassA' | 'grassB', hex: number, light: number): THREE.Material =>
    pbrStdMat(id, 2, 2, 0.28, {
      color: new THREE.Color(hex).lerp(new THREE.Color(0xfff6c8), light),
      metalness: 0,
      envMapIntensity: 0.22,
    });
  return {
    flatA: grass('grassA', palette.grassA, 0.34),
    flatB: grass('grassB', palette.grassB, 0.34),
    slopeA: grass('grassA', palette.grassA, 0.16),
    slopeB: grass('grassB', palette.grassB, 0.16),
    skirt: pbrStdMat('dirtSide', 2, 1, 0.55, {
      color: palette.skirtColor,
      metalness: 0,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide,
    }),
  };
}

function buildHeightPatch(hole: Hole, patchIndex: number, mats: HillMaterials): THREE.Group {
  const patch = hole.heights[patchIndex]!;
  const w = patch.rect.maxX - patch.rect.minX;
  const d = patch.rect.maxZ - patch.rect.minZ;
  const cx = (patch.rect.minX + patch.rect.maxX) / 2;
  const cz = (patch.rect.minZ + patch.rect.maxZ) / 2;
  const group = new THREE.Group();

  const topGeo = new THREE.PlaneGeometry(w, d, 4, 4);
  topGeo.rotateX(-Math.PI / 2);
  const pos = topGeo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    pos.setY(i, patchHeightAt(hole, patchIndex, cx + lx, cz + lz) + 0.015);
  }
  topGeo.computeVertexNormals();
  const checker = (Math.round(patch.rect.minX / CELL) + Math.round(patch.rect.minZ / CELL)) % 2 === 0;
  const isFlat = patch.gradX === 0 && patch.gradZ === 0;
  const top = new THREE.Mesh(
    topGeo,
    isFlat ? (checker ? mats.flatA : mats.flatB) : checker ? mats.slopeA : mats.slopeB,
  );
  top.position.set(cx, 0, cz);
  top.receiveShadow = true;
  group.add(top);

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
  const uv: number[] = [];
  for (let i = 0; i < vi; i++) uv.push((i % 4) * 0.5, i % 4 < 2 ? 1 : 0);
  skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeo, mats.skirt);
  skirt.receiveShadow = true;
  skirt.castShadow = true;
  group.add(skirt);
  return group;
}

/**
 * Cria um MeshPhysicalMaterial de água com shader animado na GPU:
 * - Ondulação 3D suave nos vértices (com fade nas bordas para nunca cortar o piso);
 * - Cáusticas luminosas e reflexos cintilantes fluindo continuamente;
 * - Espuma suave e animada nas margens das poças (`edgeFoam = true`).
 */
function createAnimatedWaterMaterial(opts: {
  pbr: ReturnType<typeof getPbrTextureSet>;
  waterTint: number;
  timeUniform: { value: number };
  edgeFoam: boolean;
  transparent?: boolean;
  opacity?: number;
}): THREE.MeshPhysicalMaterial {
  const { pbr, waterTint, timeUniform, edgeFoam, transparent = false, opacity = 1 } = opts;
  const mat = new THREE.MeshPhysicalMaterial({
    ...(pbr
      ? {
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughnessMap: pbr.roughnessMap,
        }
      : {}),
    color: waterTint,
    roughness: 0.12,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
    transparent,
    opacity,
  });

  mat.customProgramCacheKey = () => (edgeFoam ? 'jolf-water-puddle-v1' : 'jolf-water-basin-v1');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = timeUniform;
    shader.uniforms.uEdgeFoam = { value: edgeFoam ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        uniform float uEdgeFoam;
        varying vec3 vWaterWorldPos;
        varying vec2 vWaterUv;
        varying float vWaveHeight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWaterUv = uv;
        vec4 wPos4 = modelMatrix * vec4(transformed, 1.0);
        float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        float edgeMask = mix(1.0, smoothstep(0.0, 0.14, edgeDist), uEdgeFoam);
        float w1 = sin(wPos4.x * 2.1 + uWaterTime * 2.4) * 0.5;
        float w2 = cos(wPos4.z * 2.5 - uWaterTime * 2.0) * 0.5;
        float w3 = sin((wPos4.x + wPos4.z) * 3.2 + uWaterTime * 3.1) * 0.35;
        float waveH = (w1 + w2 + w3) * 0.022 * edgeMask;
        transformed.z += waveH;
        vWaveHeight = waveH;
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        uniform float uEdgeFoam;
        varying vec3 vWaterWorldPos;
        varying vec2 vWaterUv;
        varying float vWaveHeight;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 wp = vWaterWorldPos.xz;
        float t = uWaterTime;
        // Camadas duplas de cáusticas/ondulações em contra-fluxo
        float r1 = sin(wp.x * 3.6 + t * 2.1 + cos(wp.y * 2.9 - t * 1.6) * 0.85);
        float r2 = cos(wp.y * 4.1 - t * 1.85 + sin(wp.x * 3.2 + t * 2.3) * 0.85);
        float caustic = pow(clamp((r1 * r2) * 0.5 + 0.5, 0.0, 1.0), 3.0);
        float glint = pow(clamp(sin((wp.x - wp.y) * 5.2 + t * 3.4) * 0.5 + 0.5, 0.0, 1.0), 6.0) * 0.32;
        float crest = smoothstep(0.006, 0.024, vWaveHeight) * 0.24;

        // Gradiente sutil de profundidade + espuma viva nas margens da poça
        float edgeD = min(min(vWaterUv.x, 1.0 - vWaterUv.x), min(vWaterUv.y, 1.0 - vWaterUv.y));
        float waveEdge = edgeD + sin(wp.x * 5.0 + wp.y * 5.0 + t * 2.8) * 0.018;
        float shoreFoam = uEdgeFoam * (1.0 - smoothstep(0.01, 0.09, waveEdge));
        float innerDepth = mix(1.0, 0.86 + 0.14 * (1.0 - smoothstep(0.0, 0.38, edgeD)), uEdgeFoam);

        diffuseColor.rgb *= innerDepth;
        diffuseColor.rgb += vec3(0.45, 0.78, 0.92) * (caustic * 0.28 + crest);
        diffuseColor.rgb += vec3(0.88, 0.97, 1.0) * glint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.98, 1.0), clamp(shoreFoam * 0.58, 0.0, 0.65));`,
      );
  };

  return mat;
}

interface DecoSharedResources {
  barkMat: THREE.MeshStandardMaterial;
  foliagePrimaryMat: THREE.MeshStandardMaterial;
  foliageSecondaryMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  cloudMat: THREE.MeshStandardMaterial;
  unitCyl: THREE.CylinderGeometry;
  unitCone: THREE.ConeGeometry;
  unitDodeca: THREE.DodecahedronGeometry;
  unitSphere: THREE.SphereGeometry;
}

/** Árvore pinheiro 3D low-poly estilizada com casca e folhagem PBR (geometrias e materiais compartilhados). */
function buildPineTree(shared: DecoSharedResources, scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(shared.unitCyl, shared.barkMat);
  trunk.scale.set(0.17 * scale, 0.9 * scale, 0.17 * scale);
  trunk.position.y = 0.45 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const layers = [
    { r: 0.95, h: 1.3, y: 1.3, mat: shared.foliagePrimaryMat },
    { r: 0.72, h: 1.15, y: 2.0, mat: shared.foliageSecondaryMat },
    { r: 0.46, h: 0.95, y: 2.6, mat: shared.foliagePrimaryMat },
  ];
  for (const l of layers) {
    const cone = new THREE.Mesh(shared.unitCone, l.mat);
    cone.scale.set(l.r * scale, l.h * scale, l.r * scale);
    cone.position.y = l.y * scale;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  }
  return g;
}

/** Árvore de copa redonda 3D estilizada com casca e folhagem PBR. */
function buildRoundTree(shared: DecoSharedResources, scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(shared.unitCyl, shared.barkMat);
  trunk.scale.set(0.18 * scale, 1.1 * scale, 0.18 * scale);
  trunk.position.y = 0.55 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const crown = new THREE.Mesh(shared.unitDodeca, shared.foliageSecondaryMat);
  crown.scale.setScalar(0.95 * scale);
  crown.position.y = 1.65 * scale;
  crown.castShadow = true;
  crown.receiveShadow = true;
  g.add(crown);

  const puff = new THREE.Mesh(shared.unitDodeca, shared.foliagePrimaryMat);
  puff.scale.setScalar(0.62 * scale);
  puff.position.set(0.45 * scale, 1.35 * scale, 0.3 * scale);
  puff.castShadow = true;
  g.add(puff);
  return g;
}

/** Pedra estilizada 3D com relevo mineral PBR. */
function buildRock(shared: DecoSharedResources, scale: number): THREE.Mesh {
  const rock = new THREE.Mesh(shared.unitDodeca, shared.rockMat);
  rock.scale.set(0.55 * 1.2 * scale, 0.55 * 0.72 * scale, 0.55 * 0.95 * scale);
  rock.position.y = 0.3 * scale;
  rock.castShadow = true;
  rock.receiveShadow = true;
  return rock;
}

/** Nuvem 3D fofinha (aglomerado de esferas suaves com geometria/material compartilhados). */
function buildCloud(shared: DecoSharedResources, scale: number): THREE.Group {
  const g = new THREE.Group();
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 1.15],
    [-1.0, -0.15, 0.1, 0.85],
    [1.05, -0.12, -0.1, 0.9],
    [0.35, 0.4, 0.25, 0.78],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(shared.unitSphere, shared.cloudMat);
    m.scale.setScalar(r * scale);
    m.position.set(x * scale, y * scale, z * scale);
    g.add(m);
  }
  return g;
}

/** Cria uma cúpula de céu com gradiente vertical suave + disco solar/lunar + estrelas à noite. */
function buildSkyDome(palette: ThemePalette): THREE.Group {
  const skyGroup = new THREE.Group();
  const geo = new THREE.SphereGeometry(190, 28, 18);
  const pos = geo.attributes.position!;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color(palette.skyTop);
  const bot = new THREE.Color(palette.skyBottom);
  // A câmera olha para baixo: é a parte de BAIXO da cúpula que aparece no jogo.
  // Ela escurece com a profundidade, senão o fundo vira um cinza chapado.
  const deep = top.clone().lerp(bot, 0.22).multiplyScalar(0.82);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y >= -30) {
      c.copy(bot).lerp(top, Math.pow(Math.min(1, (y + 30) / 140), 0.75));
    } else {
      c.copy(bot).lerp(deep, Math.pow(Math.min(1, (-30 - y) / 125), 0.8));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  skyGroup.add(new THREE.Mesh(geo, mat));

  // Disco solar ou lunar estilizado na direção da luz principal
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(palette.isNight ? 6.5 : 8.5, 16, 12),
    new THREE.MeshBasicMaterial({
      color: palette.isNight ? 0xe0f2fe : palette.sunColor,
      fog: false,
    }),
  );
  orb.position.set(78, 86, 54);
  skyGroup.add(orb);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(palette.isNight ? 11 : 15, 16, 12),
    new THREE.MeshBasicMaterial({
      color: palette.isNight ? 0x93c5fd : palette.sunColor,
      transparent: true,
      opacity: palette.isNight ? 0.16 : 0.22,
      depthWrite: false,
      fog: false,
    }),
  );
  halo.position.copy(orb.position);
  skyGroup.add(halo);

  // Estrelas leves no céu noturno
  if (palette.isNight) {
    const starCount = 140;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const phi = Math.acos(0.18 + ((i * 73) % 100) / 125);
      const theta = ((i * 137.508) % 360) * (Math.PI / 180);
      const r = 175;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 1.8, fog: false, depthWrite: false }),
    );
    skyGroup.add(stars);
  }

  return skyGroup;
}

export function buildCourse(hole: Hole): CourseScene {
  const group = new THREE.Group();
  const palette = THEME_PALETTES[hole.theme ?? 'meadow'];
  const bladeGroups: THREE.Group[] = [];
  const sweepers: CourseScene['sweepers'] = [];
  const movingWalls: CourseScene['movingWalls'] = [];
  const portalDiscs: THREE.Mesh[] = [];
  const magnetRings: CourseScene['magnetRings'] = [];
  const boostTextures: THREE.Texture[] = [];
  const waterTextures: THREE.Texture[] = [];
  const waterNormalTextures: THREE.Texture[] = [];
  const waterTimeUniform = { value: 0 };
  const windStreaks: CourseScene['windStreaks'] = [];
  const windmillSails: THREE.Group[] = [];
  const floatingPylons: THREE.Object3D[] = [];
  let flagGroup: THREE.Group | null = null;
  let flagCloth: THREE.Mesh | null = null;

  const bw = hole.bounds.maxX - hole.bounds.minX;
  const bd = hole.bounds.maxZ - hole.bounds.minZ;
  const bcx = (hole.bounds.minX + hole.bounds.maxX) / 2;
  const bcz = (hole.bounds.minZ + hole.bounds.maxZ) / 2;

  // Cúpula de céu temática centrada no campo.
  const skyDome = buildSkyDome(palette);
  skyDome.position.set(bcx, 0, bcz);
  group.add(skyDome);

  // Piso moldado por `floorRects` (campos em L, S, ilhas, bifurcações) com grama PBR aveludada!
  const floorRects = hole.floorRects && hole.floorRects.length > 0 ? hole.floorRects : [hole.bounds];
  const matGrassA = pbrStdMat('grassA', 2, 2, 0.28, {
    color: palette.grassA,
    metalness: 0,
    envMapIntensity: 0.22,
  });
  const matGrassB = pbrStdMat('grassB', 2, 2, 0.28, {
    color: palette.grassB,
    metalness: 0,
    envMapIntensity: 0.22,
  });
  const matSkirt = pbrStdMat('dirtSide', 1, 1, 0.55, {
    color: palette.skirtColor,
    metalness: 0,
    envMapIntensity: 0.22,
  });
  const matBottom = stdMat({ color: 0x3b2c1e, roughness: 1, metalness: 0, envMapIntensity: 0.15 });
  const matUnder = pbrStdMat('rock', 1, 1, 0.55, {
    color: palette.skirtColor,
    metalness: 0,
    envMapIntensity: 0.22,
  });

  const SLAB_H = 1.6;
  const stdSlabGeo = new THREE.BoxGeometry(CELL, SLAB_H, CELL);
  const stdUnderGeo = new THREE.BoxGeometry(CELL * 0.84, 0.85, CELL * 0.84);
  const slabMatsA = [matSkirt, matSkirt, matGrassA, matBottom, matSkirt, matSkirt];
  const slabMatsB = [matSkirt, matSkirt, matGrassB, matBottom, matSkirt, matSkirt];
  for (const r of floorRects) {
    const rw = r.maxX - r.minX;
    const rd = r.maxZ - r.minZ;
    const rcx = (r.minX + r.maxX) / 2;
    const rcz = (r.minZ + r.maxZ) / 2;
    const checker = (Math.round(r.minX / CELL) + Math.round(r.minZ / CELL)) % 2 === 0;
    const isStdCell = Math.abs(rw - CELL) < 1e-4 && Math.abs(rd - CELL) < 1e-4;
    // Dimensões exatas (sem +0.02) eliminam Z-fighting nas costuras entre células!
    const slab = new THREE.Mesh(
      isStdCell ? stdSlabGeo : new THREE.BoxGeometry(rw, SLAB_H, rd),
      checker ? slabMatsA : slabMatsB,
    );
    slab.position.set(rcx, -SLAB_H / 2, rcz);
    slab.receiveShadow = true;
    slab.castShadow = true;
    group.add(slab);

    // Base rochosa embaixo da ilha para dar visual flutuante limpo.
    const under = new THREE.Mesh(
      isStdCell ? stdUnderGeo : new THREE.BoxGeometry(rw * 0.84, 0.85, rd * 0.84),
      matUnder,
    );
    under.position.set(rcx, -SLAB_H - 0.425, rcz);
    group.add(under);
  }

  // Para arquétipos com vão interno (island / fork), preenche SOMENTE as células
  // vazias cercadas pelo campo (lagoas/fossos internos) com bacia sólida embaixo —
  // nunca água flutuando no ar nos cantos externos!
  if (hole.archetype === 'island' || hole.archetype === 'fork') {
    const floorSet = new Set<string>();
    const minCX = Math.round(hole.bounds.minX / CELL);
    const maxCX = Math.round(hole.bounds.maxX / CELL) - 1;
    const minCZ = Math.round(hole.bounds.minZ / CELL);
    const maxCZ = Math.round(hole.bounds.maxZ / CELL) - 1;
    for (const r of floorRects) {
      floorSet.add(`${Math.round(r.minX / CELL)},${Math.round(r.minZ / CELL)}`);
    }

    const hasFloorInDir = (cx: number, cz: number, dx: number, dz: number): boolean => {
      for (let x = cx + dx, z = cz + dz; x >= minCX && x <= maxCX && z >= minCZ && z <= maxCZ; x += dx, z += dz) {
        if (floorSet.has(`${x},${z}`)) return true;
      }
      return false;
    };

    const basinCells: { cx: number; cz: number }[] = [];
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        if (floorSet.has(`${cx},${cz}`)) continue;
        // Só coloca lagoa em células totalmente cercadas (X e Z), nunca água flutuando entre ilhas desconectadas!
        const enclosedX = hasFloorInDir(cx, cz, -1, 0) && hasFloorInDir(cx, cz, 1, 0);
        const enclosedZ = hasFloorInDir(cx, cz, 0, -1) && hasFloorInDir(cx, cz, 0, 1);
        if (enclosedX && enclosedZ) {
          basinCells.push({ cx, cz });
        }
      }
    }

    if (basinCells.length > 0) {
      const lakePbr = getPbrTextureSet('water', 1, 1);
      if (lakePbr) {
        waterTextures.push(lakePbr.map);
        waterNormalTextures.push(lakePbr.normalMap);
      }
      const waterMat = createAnimatedWaterMaterial({
        pbr: lakePbr,
        waterTint: palette.waterTint,
        timeUniform: waterTimeUniform,
        edgeFoam: false,
        transparent: true,
        opacity: 0.9,
      });
      const basinBedMat = stdMat({ color: palette.skirtColor, roughness: 0.96 });
      const basinInnerMat = stdMat({ color: 0x1b3c4b, roughness: 0.9 });
      const basinBedMats = [basinBedMat, basinBedMat, basinInnerMat, matBottom, basinBedMat, basinBedMat];
      const basinBedGeo = new THREE.BoxGeometry(CELL, SLAB_H - 0.52, CELL);
      const basinWaterGeo = new THREE.PlaneGeometry(CELL, CELL, 10, 10);

      for (const { cx, cz } of basinCells) {
        const wx = (cx + 0.5) * CELL;
        const wz = (cz + 0.5) * CELL;
        // Base sólida da bacia (mesma profundidade da ilha, zero água flutuando!).
        const bed = new THREE.Mesh(basinBedGeo, basinBedMats);
        bed.position.set(wx, -0.52 - (SLAB_H - 0.52) / 2, wz);
        bed.receiveShadow = true;
        group.add(bed);

        const waterTop = new THREE.Mesh(basinWaterGeo, waterMat);
        waterTop.userData.noBatch = true;
        waterTop.rotation.x = -Math.PI / 2;
        waterTop.position.set(wx, -0.42, wz);
        waterTop.receiveShadow = true;
        group.add(waterTop);
      }
    }
  }

  // Zonas de superfície (areia, gelo, água) acompanhando a altura do terreno.
  for (const zone of hole.surfaces) {
    const zw = zone.rect.maxX - zone.rect.minX;
    const zd = zone.rect.maxZ - zone.rect.minZ;
    const zcx = (zone.rect.minX + zone.rect.maxX) / 2;
    const zcz = (zone.rect.minZ + zone.rect.maxZ) / 2;
    const zy = heightAt(hole, zcx, zcz);
    const pbrId = SURFACE_PBR[zone.surface] ?? 'grassA';
    const repX = Math.max(1, zw / 3.5);
    const repY = Math.max(1, zd / 3.5);
    const pbr = getPbrTextureSet(pbrId, repX, repY);
    if (zone.surface === 'water' && pbr) {
      waterTextures.push(pbr.map);
      waterNormalTextures.push(pbr.normalMap);
    }
    const isWater = zone.surface === 'water';
    const segX = isWater ? Math.max(6, Math.min(24, Math.round(zw * 2.5))) : 1;
    const segZ = isWater ? Math.max(6, Math.min(24, Math.round(zd * 2.5))) : 1;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(zw, zd, segX, segZ),
      isWater
        ? createAnimatedWaterMaterial({
            pbr,
            waterTint: palette.waterTint,
            timeUniform: waterTimeUniform,
            // Célula inteira de água emenda na vizinha: espuma marcaria a costura.
            edgeFoam: zw < CELL - 0.01,
          })
        : zone.surface === 'ice'
          ? new THREE.MeshPhysicalMaterial({
              ...(pbr
                ? {
                    map: pbr.map,
                    normalMap: pbr.normalMap,
                    normalScale: new THREE.Vector2(0.8, 0.8),
                    roughnessMap: pbr.roughnessMap,
                  }
                : {}),
              color: 0xffffff,
              roughness: 0.55,
              metalness: 0.08,
              clearcoat: 0.92,
              clearcoatRoughness: 0.08,
              envMapIntensity: 1.2,
            })
          : pbrStdMat(pbrId, repX, repY, zone.surface === 'sand' ? 0.65 : 0.28, {
              color: 0xffffff,
              metalness: 0,
              envMapIntensity: 0.25,
            }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(zcx, zy + (isWater ? 0.032 : 0.022), zcz);
    mesh.userData.noBatch = isWater;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Patches de altura (rampas/platôs).
  if (hole.heights.length > 0) {
    const hillMats = buildHillMaterials(palette);
    hole.heights.forEach((_, i) => group.add(buildHeightPatch(hole, i, hillMats)));
  }

  // Paredes estilo trilho de mini-golfe com materiais PBR (normal + roughness + clearcoat).
  const WALL_H = WALL_HEIGHT;
  // Mesma espessura da colisão: a bola encosta na face, sem entrar nem flutuar.
  const WALL_T = WALL_HALF_WIDTH * 2;
  const isGlazedWall = palette.wallSurface === 'pastelWall' || palette.wallSurface === 'ice';
  const wallMat = isGlazedWall
    ? pbrPhysMat(palette.wallSurface, 2, 1, 0.95, {
        color: palette.wallTint,
        clearcoat: palette.wallSurface === 'ice' ? 0.85 : 0.45,
        clearcoatRoughness: 0.16,
      })
    : pbrStdMat(palette.wallSurface, 2, 1, 1.05, {
        color: palette.wallTint,
      });
  const capMat = new THREE.MeshPhysicalMaterial({
    color: palette.railCap,
    emissive: palette.railEmissive,
    roughness: 0.34,
    metalness: 0.1,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
  });
  const superWallMat = stdMat({
    color: 0x3b0764,
    emissive: 0x9333ea,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.35,
  });
  const superCapMat = stdMat({
    color: 0xff2bd6,
    emissive: 0xff2bd6,
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.2,
  });

  const postHeights = new Map<string, { x: number; z: number; minY: number; maxY: number }>();
  for (const wall of hole.walls) {
    const isSuper = (wall.restitution ?? 0) > 1.0;
    const dx = wall.b.x - wall.a.x;
    const dz = wall.b.z - wall.a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const hA = heightAt(hole, wall.a.x, wall.a.z);
    const hB = heightAt(hole, wall.b.x, wall.b.z);
    const maxH = Math.max(hA, hB);
    // Ancoragem fixa no piso (-0.15) evita qualquer fresta escura embaixo de paredes em rampas/platôs!
    const baseY = -0.15;
    const topY = maxH + WALL_H;
    const totalH = topY - baseY;
    const angle = -Math.atan2(dz, dx);
    const mx = (wall.a.x + wall.b.x) / 2;
    const mz = (wall.a.z + wall.b.z) / 2;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(len, totalH, WALL_T),
      isSuper ? superWallMat : wallMat,
    );
    body.position.set(mx, baseY + totalH / 2, mz);
    body.rotation.y = angle;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(len, WALL_CAP_HEIGHT, WALL_T + WALL_CAP_OVERHANG * 2),
      isSuper ? superCapMat : capMat,
    );
    cap.position.set(mx, topY + WALL_CAP_HEIGHT / 2, mz);
    cap.rotation.y = angle;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    for (const pt of [wall.a, wall.b]) {
      const pk = `${Math.round(pt.x * 4)},${Math.round(pt.z * 4)}`;
      const existing = postHeights.get(pk);
      if (existing) {
        existing.minY = Math.min(existing.minY, baseY);
        existing.maxY = Math.max(existing.maxY, topY);
      } else {
        postHeights.set(pk, { x: pt.x, z: pt.z, minY: baseY, maxY: topY });
      }
    }

    // Se for um chanfro 45° de quina (|dx| ≈ |dz| ≈ 1.4), preenche o triângulo
    // da quina com um bloco sólido e tampa superior — sem triângulo oco feio!
    if (Math.abs(Math.abs(dx) - 1.4) < 0.2 && Math.abs(Math.abs(dz) - 1.4) < 0.2) {
      const cxA = Math.round(wall.a.x / CELL) * CELL;
      const czA = Math.round(wall.a.z / CELL) * CELL;
      const cxB = Math.round(wall.b.x / CELL) * CELL;
      const czB = Math.round(wall.b.z / CELL) * CELL;
      const cornerX = Math.abs(wall.a.x - cxA) < 0.05 ? cxA : cxB;
      const cornerZ = Math.abs(wall.a.z - czA) < 0.05 ? czA : czB;

      const shape = new THREE.Shape();
      // THREE.Shape está em XY; ao rotacionar X em +PI/2, Y vira Z (então usamos -z).
      shape.moveTo(wall.a.x, -wall.a.z);
      shape.lineTo(wall.b.x, -wall.b.z);
      shape.lineTo(cornerX, -cornerZ);
      shape.closePath();

      const wedgeCap = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }),
        capMat,
      );
      wedgeCap.rotation.x = -Math.PI / 2;
      wedgeCap.position.y = topY + 0.002;
      wedgeCap.castShadow = true;
      wedgeCap.receiveShadow = true;
      group.add(wedgeCap);

      const wedgeBody = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth: totalH, bevelEnabled: false }),
        wallMat,
      );
      wedgeBody.rotation.x = -Math.PI / 2;
      wedgeBody.position.y = baseY;
      wedgeBody.castShadow = true;
      wedgeBody.receiveShadow = true;
      group.add(wedgeBody);
    }
  }

  if (postHeights.size > 0) {
    // Fuste rente à face da parede (é a ponta arredondada que a bola toca); só o
    // colar, na altura da tampa, sobra para fora.
    const unitPostGeo = new THREE.CylinderGeometry(WALL_HALF_WIDTH, WALL_HALF_WIDTH, 1, 20);
    const collarGeo = new THREE.CylinderGeometry(WALL_T * 0.62, WALL_T * 0.62, 0.14, 14);
    const finialGeo = new THREE.SphereGeometry(WALL_T * 0.63, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const postInfo of postHeights.values()) {
      // Postes 0.04u mais altos que a tampa evitam qualquer Z-fighting nas quinas.
      const postH = postInfo.maxY - postInfo.minY + 0.14;
      const post = new THREE.Mesh(unitPostGeo, capMat);
      post.scale.y = postH;
      post.position.set(postInfo.x, postInfo.minY + postH / 2, postInfo.z);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);

      const collar = new THREE.Mesh(collarGeo, capMat);
      collar.position.set(postInfo.x, postInfo.maxY + 0.07, postInfo.z);
      collar.castShadow = true;
      collar.receiveShadow = true;
      group.add(collar);

      // Tampa arredondada suave no topo de cada poste de quina
      const finialCap = new THREE.Mesh(finialGeo, capMat);
      finialCap.scale.y = 0.55;
      finialCap.position.set(postInfo.x, postInfo.minY + postH, postInfo.z);
      group.add(finialCap);
    }
  }

  const ledgeTrim = buildLedgeTrim(hole, capMat);
  if (ledgeTrim) group.add(ledgeTrim);
  group.add(buildContactShade(hole, floorRects, WALL_T));

  // Bumpers estilizados com anel metálico, colar luminoso e cúpula brilhante.
  if (hole.bumpers.length > 0) {
    const bumperChromeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.88,
      roughness: 0.18,
      clearcoat: 0.5,
    });
    const bumperRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: palette.isNight ? 0.9 : 0.35,
      roughness: 0.2,
      metalness: 0.3,
    });
    const bumperBodyMats = [
      pbrPhysMat('bumper', 2, 1, 0.8, {
        roughness: 0.6,
        metalness: 0.12,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      }),
      new THREE.MeshPhysicalMaterial({
        color: 0xff4757,
        roughness: 0.2,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        emissive: palette.isNight ? 0x550814 : 0x000000,
      }),
      stdMat({ color: 0xff4757, roughness: 0.4 }),
    ];
    const bumperKnobMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
    });
    for (const bumper of hole.bumpers) {
      const y = heightAt(hole, bumper.pos.x, bumper.pos.z);
      // Anel cromado na base
      const baseRing = new THREE.Mesh(
        new THREE.TorusGeometry(bumper.radius * 1.05, 0.055, 10, 28),
        bumperChromeMat,
      );
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.set(bumper.pos.x, y + 0.055, bumper.pos.z);
      group.add(baseRing);

      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(bumper.radius, bumper.radius * 1.06, 0.75, 28),
        bumperBodyMats,
      );
      body.position.set(bumper.pos.x, y + 0.375, bumper.pos.z);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const topCollar = new THREE.Mesh(
        new THREE.TorusGeometry(bumper.radius * 0.96, 0.045, 10, 28),
        bumperRingMat,
      );
      topCollar.rotation.x = Math.PI / 2;
      topCollar.position.set(bumper.pos.x, y + 0.75, bumper.pos.z);
      group.add(topCollar);

      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(bumper.radius * 0.54, 22, 14),
        bumperKnobMat,
      );
      knob.scale.y = 0.52;
      knob.position.set(bumper.pos.x, y + 0.77, bumper.pos.z);
      knob.castShadow = true;
      group.add(knob);
    }
  }

  // Ventiladores: grade de vento embutida no piso (NUNCA atravessa paredes nem
  // atrapalha células vizinhas) + setas/faixas de vento animadas na direção do sopro.
  if (hole.fans.length > 0) {
    const fanRingGeo = new THREE.RingGeometry(0.68, 0.92, 28);
    const fanRingMat = stdMat({ color: 0x4a607a, roughness: 0.4, metalness: 0.45, side: THREE.DoubleSide });
    const fanPitGeo = new THREE.CircleGeometry(0.68, 28);
    const fanPitMat = stdMat({ color: 0x162230, roughness: 0.9 });
    const fanBladeGeo = new THREE.PlaneGeometry(1.25, 1.25);
    const fanBladeMat = stdMat({
      map: loadTex('sprites/fan_blades.webp'),
      transparent: true,
      alphaTest: 0.3,
      ...FLAT_TWO_SIDED,
    });
    const fanArrowGeo = new THREE.PlaneGeometry(1.05, 1.05);
    const fanArrowMat = new THREE.MeshBasicMaterial({
      map: loadTex('sprites/arrow_chevron.webp'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const windStreakGeo = new THREE.PlaneGeometry(1.9, 0.42);
    const windStreakMat = new THREE.MeshBasicMaterial({
      map: loadTex('sprites/wind_streak.webp'),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    for (const fan of hole.fans) {
      const cx = (fan.rect.minX + fan.rect.maxX) / 2;
      const cz = (fan.rect.minZ + fan.rect.maxZ) / 2;
      const cy = heightAt(hole, cx, cz);

      const fanGroup = new THREE.Group();
      fanGroup.position.set(cx, cy + 0.025, cz);

      // Anel metálico rente ao piso
      const ring = new THREE.Mesh(fanRingGeo, fanRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.012;
      fanGroup.add(ring);

      // Fundo escuro da turbina
      const pit = new THREE.Mesh(fanPitGeo, fanPitMat);
      pit.rotation.x = -Math.PI / 2;
      pit.position.y = 0.004;
      fanGroup.add(pit);

      // Hélice girando limpa dentro da grade
      const blades = new THREE.Group();
      const bladeMesh = new THREE.Mesh(fanBladeGeo, fanBladeMat);
      bladeMesh.rotation.x = -Math.PI / 2;
      blades.add(bladeMesh);
      blades.position.y = 0.02;
      fanGroup.add(blades);
      bladeGroups.push(blades);

      // Seta indicadora de direção do vento pintada no piso
      const arrow = new THREE.Mesh(fanArrowGeo, fanArrowMat);
      arrow.rotation.x = -Math.PI / 2;
      arrow.rotation.z = -Math.atan2(fan.dir.z, fan.dir.x);
      arrow.position.set(fan.dir.x * 1.15, 0.03, fan.dir.z * 1.15);
      fanGroup.add(arrow);

      group.add(fanGroup);

      for (let i = 0; i < 4; i++) {
        const streak = new THREE.Mesh(windStreakGeo, windStreakMat);
        streak.rotation.x = -Math.PI / 2;
        streak.rotation.z = -Math.atan2(fan.dir.z, fan.dir.x);
        streak.position.set(cx, cy + 0.34, cz);
        group.add(streak);
        windStreaks.push({
          mesh: streak,
          rect: fan.rect,
          dir: fan.dir,
          offset: i * 0.25,
        });
      }
    }
  }

  // Varredores (cancelas giratórias): base metálica + braço listrado vermelho/branco + ponta metálica quadrada.
  if (hole.sweepers.length > 0) {
    const barrierTex = buildBarrierStripeTexture();
    const hubMat = stdMat({ color: 0x334155, roughness: 0.35, metalness: 0.6 });
    const collarMat = stdMat({ color: 0x94a3b8, roughness: 0.25, metalness: 0.7 });
    const beaconMat = stdMat({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const armMat = stdMat({
      map: barrierTex ?? undefined,
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.15,
    });
    const trimMat = stdMat({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });

    for (const sweeper of hole.sweepers) {
      const y = heightAt(hole, sweeper.center.x, sweeper.center.z);
      const pivot = new THREE.Group();
      pivot.position.set(sweeper.center.x, y, sweeper.center.z);

      // Base metálica octogonal + colar de aço + luz indicadora no topo
      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.12, 8), collarMat);
      basePlate.position.y = 0.06;
      basePlate.castShadow = true;
      pivot.add(basePlate);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.58, 8), hubMat);
      post.position.y = 0.35;
      post.castShadow = true;
      pivot.add(post);

      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 12), beaconMat);
      beacon.position.y = 0.67;
      pivot.add(beacon);

      // 1, 2 ou 4 braços listrados estilo cancela / porta giratória de mini-golfe
      const blades = sweeper.blades ?? 1;
      for (let b = 0; b < blades; b++) {
        const bladeHolder = new THREE.Group();
        bladeHolder.rotation.y = -(b * Math.PI * 2) / blades;

        const arm = new THREE.Mesh(new THREE.BoxGeometry(sweeper.length, 0.32, 0.26), armMat);
        arm.position.set(sweeper.length / 2, 0.27, 0);
        arm.castShadow = true;
        arm.receiveShadow = true;
        bladeHolder.add(arm);

        const topTrim = new THREE.Mesh(new THREE.BoxGeometry(sweeper.length + 0.04, 0.06, 0.29), trimMat);
        topTrim.position.set(sweeper.length / 2, 0.45, 0);
        bladeHolder.add(topTrim);

        const tipCap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.3), trimMat);
        tipCap.position.set(sweeper.length, 0.28, 0);
        tipCap.castShadow = true;
        bladeHolder.add(tipCap);

        pivot.add(bladeHolder);
      }

      group.add(pivot);
      sweepers.push({ group: pivot, sweeper });
    }
  }

  // Campos magnéticos / poços gravitacionais (roxo/ciano atrai, laranja/vermelho repele).
  // Geometria recortada radialmente contra paredes e bordas do piso para NUNCA vazar para fora do campo!
  if (hole.magnets && hole.magnets.length > 0) {
    const magnetBaseMat = stdMat({ color: 0x1e293b, roughness: 0.32, metalness: 0.72 });

    const isInsideFloor = (px: number, pz: number): boolean =>
      floorRects.some(
        (r) => px >= r.minX - 0.02 && px <= r.maxX + 0.02 && pz >= r.minZ - 0.02 && pz <= r.maxZ + 0.02,
      );

    const computeClippedRadii = (ox: number, oz: number, maxR: number, segs = 64): number[] => {
      const radii: number[] = [];
      const wallMargin = WALL_T * 0.54;
      for (let i = 0; i < segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const dx = Math.cos(theta);
        const dz = Math.sin(theta);
        let r = maxR;

        // 1. Recorta contra todas as paredes do buraco (retas e chanfros 45°)
        for (const w of hole.walls) {
          const sx = w.b.x - w.a.x;
          const sz = w.b.z - w.a.z;
          const denom = dx * sz - dz * sx;
          if (Math.abs(denom) < 1e-8) continue;
          const qpx = w.a.x - ox;
          const qpz = w.a.z - oz;
          const t = (qpx * sz - qpz * sx) / denom;
          const u = (qpx * dz - qpz * dx) / denom;
          if (t > 0 && u >= -0.02 && u <= 1.02) {
            r = Math.min(r, Math.max(0.28, t - wallMargin));
          }
        }

        // 2. Garante que nunca flutue sobre o vazio fora de floorRects
        if (!isInsideFloor(ox + dx * r, oz + dz * r)) {
          let lo = 0.28;
          let hi = r;
          for (let step = 0; step < 8; step++) {
            const mid = (lo + hi) * 0.5;
            if (isInsideFloor(ox + dx * mid, oz + dz * mid)) lo = mid;
            else hi = mid;
          }
          r = lo;
        }
        radii.push(r);
      }
      return radii;
    };

    const buildClippedDiscGeo = (radii: number[]): THREE.BufferGeometry => {
      const n = radii.length;
      const pos: number[] = [0, 0, 0];
      const idxArr: number[] = [];
      for (let i = 0; i < n; i++) {
        const theta = (i / n) * Math.PI * 2;
        const r = radii[i]!;
        pos.push(Math.cos(theta) * r, -Math.sin(theta) * r, 0);
        idxArr.push(0, i + 1, ((i + 1) % n) + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idxArr);
      geo.computeVertexNormals();
      return geo;
    };

    const buildClippedRingGeo = (
      radii: number[],
      innerFn: (r: number) => number,
      outerFn: (r: number) => number,
    ): THREE.BufferGeometry => {
      const n = radii.length;
      const pos: number[] = [];
      const idxArr: number[] = [];
      for (let i = 0; i < n; i++) {
        const theta = (i / n) * Math.PI * 2;
        const c = Math.cos(theta);
        const s = -Math.sin(theta);
        const rIn = Math.max(0.05, innerFn(radii[i]!));
        const rOut = Math.max(rIn + 0.02, outerFn(radii[i]!));
        pos.push(c * rIn, s * rIn, 0, c * rOut, s * rOut, 0);
        const a = i * 2;
        const b = a + 1;
        const nextA = ((i + 1) % n) * 2;
        const nextB = nextA + 1;
        idxArr.push(a, b, nextB, a, nextB, nextA);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idxArr);
      geo.computeVertexNormals();
      return geo;
    };

    hole.magnets.forEach((m, idx) => {
      const attract = m.strength >= 0;
      const hex = attract ? 0xa855f7 : 0xf97316;
      const ringHex = attract ? 0x38bdf8 : 0xfef08a;
      const coreHex = attract ? 0xe879f9 : 0xff4d4f;
      const my = heightAt(hole, m.pos.x, m.pos.z);
      const clippedRadii = computeClippedRadii(m.pos.x, m.pos.z, m.radius, 64);

      const zoneDisc = new THREE.Mesh(
        buildClippedDiscGeo(clippedRadii),
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.2,
          ...FLAT_TWO_SIDED,
          depthWrite: false,
        }),
      );
      zoneDisc.rotation.x = -Math.PI / 2;
      zoneDisc.position.set(m.pos.x, my + 0.026, m.pos.z);
      group.add(zoneDisc);

      const outerBorder = new THREE.Mesh(
        buildClippedRingGeo(
          clippedRadii,
          (r) => Math.max(0.2, r - 0.12),
          (r) => r,
        ),
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.7,
          ...FLAT_TWO_SIDED,
          depthWrite: false,
        }),
      );
      outerBorder.rotation.x = -Math.PI / 2;
      outerBorder.position.set(m.pos.x, my + 0.03, m.pos.z);
      group.add(outerBorder);

      // Dois anéis pulsantes defasados (também recortados no mesmo contorno para nunca vazar!)
      for (const offset of [0, 0.5]) {
        const pulseRing = new THREE.Mesh(
          buildClippedRingGeo(
            clippedRadii,
            (r) => r * 0.4,
            (r) => r * 0.5,
          ),
          new THREE.MeshBasicMaterial({
            color: ringHex,
            transparent: true,
            opacity: 0.75,
            ...FLAT_TWO_SIDED,
            depthWrite: false,
          }),
        );
        pulseRing.rotation.x = -Math.PI / 2;
        pulseRing.position.set(m.pos.x, my + 0.034 + offset * 0.002, m.pos.z);
        group.add(pulseRing);
        magnetRings.push({ mesh: pulseRing, attract, phase: idx * 0.37 + offset });
      }

      // Emissor 3D baixo no núcleo (aro metálico + cúpula energética brilhante — não bloqueia a bola!)
      const hubBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.42, 0.05, 20),
        magnetBaseMat,
      );
      hubBase.position.set(m.pos.x, my + 0.025, m.pos.z);
      group.add(hubBase);

      const coreDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        stdMat({
          color: coreHex,
          emissive: coreHex,
          emissiveIntensity: 0.95,
          roughness: 0.18,
          metalness: 0.15,
        }),
      );
      coreDome.scale.y = 0.65;
      coreDome.position.set(m.pos.x, my + 0.05, m.pos.z);
      group.add(coreDome);
    });
  }

  // Faixas turbo (Boost Pads): painel neon embutido no piso com chevrons animados.
  if (hole.boosts && hole.boosts.length > 0) {
    for (const boost of hole.boosts) {
      const bw2 = boost.rect.maxX - boost.rect.minX;
      const bd2 = boost.rect.maxZ - boost.rect.minZ;
      const bcx2 = (boost.rect.minX + boost.rect.maxX) / 2;
      const bcz2 = (boost.rect.minZ + boost.rect.maxZ) / 2;
      const by = heightAt(hole, bcx2, bcz2);
      const isHoriz = Math.abs(boost.dir.x) >= Math.abs(boost.dir.z);
      const len = isHoriz ? bw2 : bd2;
      const wid = isHoriz ? bd2 : bw2;
      // Mesma imagem para todas; só a repetição é de cada tamanho de faixa.
      const repeat = Math.max(1, len / 2.2);
      let tex = boostTextures.find((other) => other.repeat.x === repeat) ?? null;
      if (!tex) {
        tex = buildBoostTexture()?.clone() ?? null;
        if (tex) {
          tex.repeat.set(repeat, 1);
          boostTextures.push(tex);
        }
      }
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(len, wid),
        stdMat({
          map: tex ?? undefined,
          color: 0xffffff,
          emissive: 0x00d4b8,
          emissiveIntensity: 0.45,
          roughness: 0.28,
          metalness: 0.15,
        }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = -Math.atan2(boost.dir.z, boost.dir.x);
      pad.position.set(bcx2, by + 0.036, bcz2);
      pad.receiveShadow = true;
      group.add(pad);
    }
  }

  // Portais pareados (Teleporters): anel brilhante + vórtice giratório + aura colorida.
  if (hole.portals && hole.portals.length > 0) {
    for (const portal of hole.portals) {
      const hex = portal.color ?? 0x00e5ff;
      const vortexTex = buildPortalTexture(hex);
      for (const pt of [portal.a, portal.b]) {
        const py = heightAt(hole, pt.x, pt.z);
        const pGroup = new THREE.Group();
        pGroup.position.set(pt.x, py + 0.03, pt.z);

        const outerRing = new THREE.Mesh(
          new THREE.TorusGeometry(portal.radius, 0.095, 12, 32),
          stdMat({
            color: hex,
            emissive: hex,
            emissiveIntensity: 0.9,
            roughness: 0.2,
            metalness: 0.35,
          }),
        );
        outerRing.rotation.x = Math.PI / 2;
        outerRing.position.y = 0.06;
        pGroup.add(outerRing);

        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(portal.radius * 0.92, 28),
          new THREE.MeshBasicMaterial({
            map: vortexTex ?? undefined,
            color: 0xffffff,
            transparent: true,
            opacity: 0.92,
            ...FLAT_TWO_SIDED,
            depthWrite: false,
          }),
        );
        disc.rotation.x = -Math.PI / 2;
        disc.position.y = 0.04;
        pGroup.add(disc);
        portalDiscs.push(disc);

        // Pequeno aro flutuante translúcido para fácil identificação em visão geral.
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(portal.radius * 0.72, 0.035, 8, 24),
          new THREE.MeshBasicMaterial({
            color: hex,
            transparent: true,
            opacity: 0.55,
          }),
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 0.28;
        pGroup.add(halo);

        group.add(pGroup);
      }
    }
  }

  // Portões deslizantes (Moving Walls): barra listrada amarela/preta + trilho no piso.
  if (hole.movingWalls && hole.movingWalls.length > 0) {
    const hazardTex = buildHazardStripeTexture();
    const gateMat = stdMat({
      map: hazardTex ?? undefined,
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.25,
    });
    const gateCapMat = stdMat({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.35,
    });
    const trackMat = stdMat({ color: 0x1e293b, roughness: 0.85, metalness: 0.2 });

    for (const mw of hole.movingWalls) {
      const cy = heightAt(hole, mw.center.x, mw.center.z);
      // Trilho no piso indicando a faixa de oscilação do portão.
      const axisLen = Math.hypot(mw.axis.x, mw.axis.z) * 2 + 0.65;
      if (axisLen > 0.45) {
        const track = new THREE.Mesh(new THREE.BoxGeometry(axisLen, 0.032, 0.26), trackMat);
        track.position.set(mw.center.x, cy + 0.02, mw.center.z);
        track.rotation.y = -Math.atan2(mw.axis.z, mw.axis.x);
        group.add(track);
      }

      const gateGroup = new THREE.Group();
      const seg = movingWallSegment(mw, 0);
      const len = Math.max(0.2, mw.halfLength * 2);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.58, 0.28), gateMat);
      bar.position.y = 0.3;
      bar.castShadow = true;
      bar.receiveShadow = true;
      gateGroup.add(bar);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.09, 0.32), gateCapMat);
      topBar.position.y = 0.62;
      topBar.castShadow = true;
      gateGroup.add(topBar);

      // Pontas arredondadas nas extremidades
      for (const sx of [-mw.halfLength, mw.halfLength]) {
        const endPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.66, 12), gateCapMat);
        endPost.position.set(sx, 0.33, 0);
        endPost.castShadow = true;
        gateGroup.add(endPost);
      }

      const mx = (seg.a.x + seg.b.x) / 2;
      const mz = (seg.a.z + seg.b.z) / 2;
      gateGroup.position.set(mx, heightAt(hole, mx, mz), mz);
      gateGroup.rotation.y = -mw.angle;
      group.add(gateGroup);
      movingWalls.push({ mesh: gateGroup, wall: mw });
    }
  }

  // Cup + bandeira (CORRIGIDA: flagGroup posicionado NO cup, pano ondula no eixo local!).
  {
    const cupY = heightAt(hole, hole.cup.pos.x, hole.cup.pos.z);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(hole.cup.radius + 0.06, hole.cup.radius + 0.06, 0.05, 32),
      stdMat({
        color: 0xffffff,
        emissive: palette.isNight ? 0x226655 : 0x000000,
        roughness: 0.3,
      }),
    );
    rim.position.set(hole.cup.pos.x, cupY + 0.025, hole.cup.pos.z);
    group.add(rim);

    const holeDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(hole.cup.radius * 0.86, hole.cup.radius * 0.86, 0.065, 32),
      stdMat({ color: 0x080a0c, roughness: 1 }),
    );
    holeDisc.position.set(hole.cup.pos.x, cupY + 0.035, hole.cup.pos.z);
    group.add(holeDisc);

    // Aura dourada sutil ao redor do buraco para facilitar a leitura do objetivo à distância
    const cupHalo = new THREE.Mesh(
      new THREE.RingGeometry(hole.cup.radius + 0.08, hole.cup.radius + 0.26, 32),
      new THREE.MeshBasicMaterial({
        color: palette.isNight ? 0x45f7d6 : 0xfde047,
        transparent: true,
        opacity: 0.42,
        ...FLAT_TWO_SIDED,
        depthWrite: false,
      }),
    );
    cupHalo.rotation.x = -Math.PI / 2;
    cupHalo.position.set(hole.cup.pos.x, cupY + 0.03, hole.cup.pos.z);
    group.add(cupHalo);

    // Grupo da bandeira ancorado exatamente no centro do buraco (levanta quando a bola chega perto).
    flagGroup = new THREE.Group();
    flagGroup.position.set(hole.cup.pos.x, cupY, hole.cup.pos.z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.038, 2.55, 10),
      stdMat({ color: 0xf7f7f7, roughness: 0.3, metalness: 0.2 }),
    );
    pole.position.set(0, 1.275, 0);
    pole.castShadow = true;
    flagGroup.add(pole);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 12, 10),
      stdMat({ color: 0xffd54f, roughness: 0.25, metalness: 0.5 }),
    );
    finial.position.set(0, 2.58, 0);
    flagGroup.add(finial);

    // Bandeira subdividida em formato de flâmula para ondular suavemente no vento!
    const segsX = 8;
    const segsY = 2;
    const flagGeo = new THREE.PlaneGeometry(1.18, 0.54, segsX, segsY);
    const fp = flagGeo.attributes.position!;
    for (let i = 0; i < fp.count; i++) {
      // Shift X from [-0.59, 0.59] to [0, 1.18] and taper Y smoothly toward tip
      const x = fp.getX(i) + 0.59;
      const u = x / 1.18;
      const y = fp.getY(i) * (1 - u * 0.88) - 0.26;
      fp.setXYZ(i, x, y, 0);
    }
    flagGeo.computeVertexNormals();
    flagCloth = new THREE.Mesh(
      flagGeo,
      stdMat({
        color: palette.flagColor,
        emissive: palette.isNight ? 0x330816 : 0x000000,
        side: THREE.DoubleSide,
        roughness: 0.48,
      }),
    );
    flagCloth.userData.basePositions = new Float32Array(fp.array as Float32Array);
    flagCloth.position.set(0, 2.52, 0);
    flagCloth.castShadow = true;
    flagGroup.add(flagCloth);
    group.add(flagGroup);
  }

  // Tee: tapete sintético profissional PBR + anel suave.
  {
    const teeY = heightAt(hole, hole.tee.x, hole.tee.z);
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.04, 1.2),
      pbrStdMat('teeMat', 1, 1, 0.7, { color: 0xffffff }),
    );
    mat.position.set(hole.tee.x, teeY + 0.02, hole.tee.z);
    mat.receiveShadow = true;
    group.add(mat);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 28),
      stdMat({ color: 0xffffff, roughness: 0.5 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hole.tee.x, teeY + 0.045, hole.tee.z);
    group.add(ring);
  }

  // Decorações 3D estilizadas em pequenas ilhotas satélite SEMPRE FORA de hole.bounds
  // (garante que nunca invadam lagoas internas, pontes ou paredes em nenhuma fase!).
  const decoRng = new SeededRng(
    `deco3d:${hole.theme ?? 'meadow'}:${hole.tee.x},${hole.tee.z}->${hole.cup.pos.x},${hole.cup.pos.z}`,
  );

  const isInsideCourseBox = (x: number, z: number, pad: number): boolean =>
    x >= hole.bounds.minX - pad &&
    x <= hole.bounds.maxX + pad &&
    z >= hole.bounds.minZ - pad &&
    z <= hole.bounds.maxZ + pad;

  // Recursos compartilhados para decorações 3D (reduz drasticamente draw-state switches e memória!)
  const decoShared: DecoSharedResources = {
    barkMat: pbrStdMat('bark', 1, 1, 0.9, { color: palette.trunkColor }),
    foliagePrimaryMat: pbrStdMat('foliage', 2, 2, 0.55, { color: palette.treePrimary }),
    foliageSecondaryMat: pbrStdMat('foliage', 2, 2, 0.55, { color: palette.treeSecondary }),
    rockMat: pbrStdMat('rock', 1.5, 1.5, 1.0, { color: palette.rockColor }),
    cloudMat: new THREE.MeshStandardMaterial({
      color: palette.cloudColor,
      roughness: 1,
      metalness: 0,
      // Opacas de dia: entram no lote estático e não custam sobreposição.
      transparent: palette.isNight,
      opacity: palette.isNight ? 0.45 : 1,
    }),
    unitCyl: new THREE.CylinderGeometry(0.82, 1.18, 1, 8),
    unitCone: new THREE.ConeGeometry(1, 1, 8),
    unitDodeca: new THREE.DodecahedronGeometry(1, 1),
    unitSphere: new THREE.SphereGeometry(1, 12, 10),
  };
  const isleTopGeo = new THREE.CylinderGeometry(1, 0.75, 0.75, 8);
  const isleBaseGeo = new THREE.ConeGeometry(0.72, 1.35, 8);
  const isleBaseMat = pbrStdMat('rock', 1.2, 1.2, 0.55, { color: palette.skirtColor, metalness: 0, envMapIntensity: 0.22 });

  const placedIsles: { x: number; z: number; r: number }[] = [];
  for (let attempt = 0; attempt < 120 && placedIsles.length < 10; attempt++) {
    const px = decoRng.range(hole.bounds.minX - 9.5, hole.bounds.maxX + 9.5);
    const pz = decoRng.range(hole.bounds.minZ - 9.5, hole.bounds.maxZ + 9.5);
    const isleR = decoRng.range(1.1, 1.85);
    // Nunca dentro do retângulo do campo + margem segura do raio da ilhota!
    if (isInsideCourseBox(px, pz, isleR + 2.2)) continue;
    // Também não deixa ilhotas colidirem entre si.
    if (placedIsles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + isleR + 1.4)) continue;

    placedIsles.push({ x: px, z: pz, r: isleR });
    const isle = new THREE.Group();
    isle.position.set(px, decoRng.range(-0.8, 0.1), pz);

    const isleTop = new THREE.Mesh(isleTopGeo, matGrassB);
    isleTop.scale.set(isleR, 1, isleR);
    isleTop.position.y = -0.375;
    isleTop.receiveShadow = true;
    isle.add(isleTop);

    const isleBase = new THREE.Mesh(isleBaseGeo, isleBaseMat);
    isleBase.scale.set(isleR, 1, isleR);
    isleBase.rotation.x = Math.PI;
    isleBase.position.y = -1.42;
    isle.add(isleBase);

    const kind = decoRng.int(0, 3);
    const s = decoRng.range(0.8, 1.3);
    const theme = hole.theme ?? 'meadow';
    if (kind === 3) {
      // Marco temático 3D exclusivo por bioma!
      const landmark = new THREE.Group();
      if (theme === 'desert') {
        // Pirâmide dourada
        const pyr = new THREE.Mesh(
          new THREE.ConeGeometry(1.15 * s, 1.55 * s, 4),
          stdMat({ color: 0xeab308, roughness: 0.85, flatShading: true }),
        );
        pyr.position.y = 0.77 * s;
        pyr.castShadow = true;
        landmark.add(pyr);
      } else if (theme === 'glacier') {
        // Espiral de cristal de gelo translúcido
        const crystalMat = stdMat({
          color: 0x7dd3fc,
          emissive: 0x0369a1,
          emissiveIntensity: 0.35,
          roughness: 0.15,
          metalness: 0.25,
          flatShading: true,
        });
        for (const [ox, oz, h, tilt] of [[0, 0, 2.2, 0], [0.45, 0.2, 1.35, 0.25], [-0.4, -0.15, 1.15, -0.22]] as const) {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32 * s, h * s, 6), crystalMat);
          spire.position.set(ox * s, (h * s) / 2, oz * s);
          spire.rotation.z = tilt;
          spire.castShadow = true;
          landmark.add(spire);
        }
      } else if (theme === 'candy') {
        // Pirulito gigante colorido
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 1.8 * s, 8),
          stdMat({ color: 0xffffff, roughness: 0.4 }),
        );
        stick.position.y = 0.9 * s;
        landmark.add(stick);
        const candy = new THREE.Mesh(
          new THREE.CylinderGeometry(0.72 * s, 0.72 * s, 0.22 * s, 18),
          stdMat({ color: decoRng.int(0, 1) === 0 ? 0xff4d94 : 0x38bdf8, roughness: 0.28 }),
        );
        candy.rotation.x = Math.PI / 2;
        candy.position.y = 1.85 * s;
        candy.castShadow = true;
        landmark.add(candy);
      } else if (theme === 'night') {
        // Pilone cyberpunk neon flutuante animado
        const pylon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.65 * s, 0),
          stdMat({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.85, roughness: 0.18, metalness: 0.35 }),
        );
        pylon.scale.set(0.75, 1.8, 0.75);
        pylon.position.y = 1.45 * s;
        pylon.userData.baseY = 1.45 * s;
        landmark.add(pylon);
        floatingPylons.push(pylon);
      } else if (theme === 'sunset') {
        // Totem com lanterna quente brilhante
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 1.8 * s, 6),
          stdMat({ color: 0x7c2d12, roughness: 0.85 }),
        );
        post.position.y = 0.9 * s;
        landmark.add(post);
        const lantern = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.42 * s, 0),
          stdMat({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.95, roughness: 0.2 }),
        );
        lantern.position.y = 2.0 * s;
        landmark.add(lantern);
      } else {
        // Moinho clássico de mini-golfe no Prado (eixo projetado para fora para as pás nunca cortarem a torre/telhado!)
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42 * s, 0.68 * s, 2.0 * s, 10),
          pbrStdMat('pastelWall', 2, 2, 0.45, { color: 0xfef3c7, envMapIntensity: 0.3 }),
        );
        tower.position.y = 1.0 * s;
        tower.castShadow = true;
        landmark.add(tower);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(0.6 * s, 0.75 * s, 10),
          stdMat({ color: 0xef4444, roughness: 0.65, envMapIntensity: 0.35 }),
        );
        roof.position.y = 2.35 * s;
        roof.castShadow = true;
        landmark.add(roof);

        const woodMat = pbrStdMat('woodPlanks', 1, 1, 0.55, { color: 0xd97706, envMapIntensity: 0.3 });
        // Eixo saliente saindo da frente da torre até z = 0.76 * s (livre do telhado 0.60*s e da base 0.68*s!)
        const axle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08 * s, 0.095 * s, 0.42 * s, 10),
          woodMat,
        );
        axle.rotation.x = Math.PI / 2;
        axle.position.set(0, 1.56 * s, 0.56 * s);
        axle.castShadow = true;
        landmark.add(axle);

        const sails = new THREE.Group();
        sails.position.set(0, 1.56 * s, 0.76 * s);
        const hubCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11 * s, 0.11 * s, 0.09 * s, 10),
          stdMat({ color: 0x78350f, roughness: 0.6 }),
        );
        hubCap.rotation.x = Math.PI / 2;
        sails.add(hubCap);

        for (let b = 0; b < 4; b++) {
          const angle = (b * Math.PI) / 2;
          const sail = new THREE.Mesh(
            new THREE.BoxGeometry(0.2 * s, 0.96 * s, 0.05 * s),
            woodMat,
          );
          sail.rotation.z = angle;
          sail.position.set(Math.sin(angle) * 0.5 * s, Math.cos(angle) * 0.5 * s, 0);
          sail.castShadow = true;
          sails.add(sail);
        }
        landmark.add(sails);
        windmillSails.push(sails);
      }
      landmark.rotation.y = decoRng.range(0, Math.PI * 2);
      isle.add(landmark);
    } else if (kind === 0) {
      const tree = buildPineTree(decoShared, s);
      tree.rotation.y = decoRng.range(0, Math.PI * 2);
      isle.add(tree);
    } else if (kind === 1) {
      const tree = buildRoundTree(decoShared, s);
      tree.rotation.y = decoRng.range(0, Math.PI * 2);
      isle.add(tree);
    } else {
      const rock = buildRock(decoShared, s * 1.15);
      rock.rotation.y = decoRng.range(0, Math.PI * 2);
      isle.add(rock);
    }

    group.add(isle);
  }

  // Nuvens 3D fofinhas no horizonte.
  for (let i = 0; i < 6; i++) {
    const cloud = buildCloud(decoShared, decoRng.range(1.3, 2.2));
    const angle = (i / 6) * Math.PI * 2 + decoRng.range(-0.3, 0.3);
    const radius = Math.max(bw, bd) * decoRng.range(0.9, 1.35) + 6;
    cloud.position.set(
      bcx + Math.cos(angle) * radius,
      decoRng.range(8, 15),
      bcz + Math.sin(angle) * radius,
    );
    cloud.rotation.y = decoRng.range(0, Math.PI * 2);
    group.add(cloud);
  }

  // Mar de nuvens abaixo da ilha: dá noção de altura no enquadramento de jogo.
  for (let i = 0; i < 9; i++) {
    const cloud = buildCloud(decoShared, decoRng.range(2.2, 4));
    const angle = (i / 9) * Math.PI * 2 + decoRng.range(-0.25, 0.25);
    const radius = Math.max(bw, bd) * decoRng.range(0.45, 0.95) + 6;
    cloud.scale.y = 0.55;
    cloud.position.set(
      bcx + Math.cos(angle) * radius,
      decoRng.range(-24, -13),
      bcz + Math.sin(angle) * radius,
    );
    cloud.rotation.y = decoRng.range(0, Math.PI * 2);
    group.add(cloud);
  }

  const dynamic = new Set<THREE.Object3D>([
    skyDome,
    ...bladeGroups,
    ...sweepers.map((s) => s.group),
    ...movingWalls.map((m) => m.mesh),
    ...portalDiscs,
    ...magnetRings.map((m) => m.mesh),
    ...windStreaks.map((w) => w.mesh),
    ...windmillSails,
    ...floatingPylons,
  ]);
  if (flagGroup) dynamic.add(flagGroup);
  // Peças animadas se movem inteiras: dentro de cada uma dá para juntar também.
  for (const part of [...sweepers.map((s) => s.group), ...movingWalls.map((m) => m.mesh), ...windmillSails]) {
    batchStaticMeshes(part, new Set());
  }
  batchStaticMeshes(group, dynamic);

  return {
    group,
    palette,
    bladeGroups,
    sweepers,
    movingWalls,
    portalDiscs,
    magnetRings,
    boostTextures,
    waterTextures,
    waterNormalTextures,
    waterTimeUniform,
    windStreaks,
    flagGroup,
    flagCloth,
    windmillSails,
    floatingPylons,
  };
}
