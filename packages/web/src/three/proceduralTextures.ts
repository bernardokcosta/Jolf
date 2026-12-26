import * as THREE from 'three';

/**
 * Gerador procedural de texturas PBR (Albedo + Normal Map + Roughness Map) 100% tileáveis.
 *
 * - 0 KB de download extra (geradas sob demanda no cliente e cacheadas em memória).
 * - Mapas de altura periódicos produzem normal maps tangent-space sem costuras nas bordas.
 * - Seguro em ambientes headless/jsdom (retorna null quando Canvas 2D não existe).
 */

export type PbrSurfaceId =
  | 'grassA'
  | 'grassB'
  | 'dirtSide'
  | 'woodPlanks'
  | 'stoneWall'
  | 'pastelWall'
  | 'sand'
  | 'ice'
  | 'water'
  | 'bumper'
  | 'teeMat'
  | 'rock'
  | 'bark'
  | 'foliage';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const pbrBaseCache = new Map<PbrSurfaceId, PbrTextureSet | null>();
const pbrVariantCache = new Map<string, PbrTextureSet | null>();
let canvas2dSupported: boolean | null = null;

function hasCanvas2D(): boolean {
  if (canvas2dSupported !== null) return canvas2dSupported;
  if (typeof document === 'undefined') {
    canvas2dSupported = false;
    return false;
  }
  try {
    canvas2dSupported = Boolean(document.createElement('canvas').getContext('2d'));
  } catch {
    canvas2dSupported = false;
  }
  return canvas2dSupported;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Hash determinístico rápido 2D -> [0, 1). */
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** O mesmo que `((x % period) + period) % period`, sem as duas divisões no caso comum. */
function wrap(x: number, period: number): number {
  if (x >= 0 && x < period) {
    const shifted = x + period - period;
    return shifted < period ? shifted : 0;
  }
  return ((x % period) + period) % period;
}

/** Value noise periódico 2D (tileável perfeitamente em [0, period)). */
function tileNoise(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const x = wrap(u * periodX, periodX);
  const y = wrap(v * periodY, periodY);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/** fBm periódico 2D com 4 oitavas. */
function tileFbm(u: number, v: number, basePeriodX: number, basePeriodY: number, seed: number, octaves = 4): number {
  let amp = 0.5;
  let sum = 0;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, px, py, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

/** Worley / Voronoi periódico 2D: retorna [f1, f2 - f1] (distância ao centro e distância à borda). */
function tileWorley(u: number, v: number, cellsX: number, cellsY: number, seed: number): [number, number] {
  const gx = wrap(u * cellsX, cellsX);
  const gy = wrap(v * cellsY, cellsY);
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let f1 = 10;
  let f2 = 10;

  for (let dy = -1; dy <= 1; dy++) {
    const cy = (iy + dy + cellsY) % cellsY;
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (ix + dx + cellsX) % cellsX;
      const px = ix + dx + 0.15 + 0.7 * hash2(cx, cy, seed);
      const py = iy + dy + 0.15 + 0.7 * hash2(cx, cy, seed + 17);
      const d = Math.sqrt((px - gx) * (px - gx) + (py - gy) * (py - gy));
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return [f1, f2 - f1];
}

function makeTexFromImageData(
  width: number,
  height: number,
  data: Uint8ClampedArray,
  srgb: boolean,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(width, height);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Converte linhas de um heightfield tileável [0..1] em tangent-space Normal Map RGB (Sobel 3x3). */
function heightToNormalRows(
  out: Uint8ClampedArray,
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  fromRow: number,
  toRow: number,
): void {
  for (let y = fromRow; y < toRow; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;

      const tl = height[ym * w + xm]!;
      const t = height[ym * w + x]!;
      const tr = height[ym * w + xp]!;
      const l = height[y * w + xm]!;
      const r = height[y * w + xp]!;
      const bl = height[yp * w + xm]!;
      const b = height[yp * w + x]!;
      const br = height[yp * w + xp]!;

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + nz * nz);

      const idx = (y * w + x) * 4;
      out[idx] = clamp255((-dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = clamp255((-dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = clamp255((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
}

/** Textura em construção: avança algumas linhas por vez para não prender a página. */
interface SurfaceJob {
  id: PbrSurfaceId;
  size: number;
  /** Próxima linha; de `size` a `2 * size` são as do normal map. */
  row: number;
  albedo: Uint8ClampedArray;
  rough: Uint8ClampedArray;
  normal: Uint8ClampedArray;
  height: Float32Array;
  normalStrength: number;
}

const ROWS_PER_STEP = 16;

function startSurface(id: PbrSurfaceId): SurfaceJob {
  const size =
    id === 'grassA' || id === 'grassB'
      ? 512
      : id === 'bumper' || id === 'pastelWall' || id === 'bark' || id === 'foliage' || id === 'rock'
        ? 256
        : 384;
  return {
    id,
    size,
    row: 0,
    albedo: new Uint8ClampedArray(size * size * 4),
    rough: new Uint8ClampedArray(size * size * 4),
    normal: new Uint8ClampedArray(size * size * 4),
    height: new Float32Array(size * size),
    normalStrength: 2.4,
  };
}

/** Avança um passo; devolve true quando todas as linhas estão prontas. */
function advanceSurface(job: SurfaceJob): boolean {
  const { size, row } = job;
  if (row < size) {
    paintRows(job, row, Math.min(size, row + ROWS_PER_STEP));
  } else {
    const from = row - size;
    heightToNormalRows(job.normal, job.height, size, size, job.normalStrength, from, Math.min(size, from + ROWS_PER_STEP));
  }
  job.row += ROWS_PER_STEP;
  return job.row >= size * 2;
}

function finishSurface(job: SurfaceJob): PbrTextureSet | null {
  const map = makeTexFromImageData(job.size, job.size, job.albedo, true);
  const normalMap = makeTexFromImageData(job.size, job.size, job.normal, false);
  const roughnessMap = makeTexFromImageData(job.size, job.size, job.rough, false);
  return map && normalMap && roughnessMap ? { map, normalMap, roughnessMap } : null;
}

/** Textura que o pré-aquecimento deixou pela metade. */
let currentJob: SurfaceJob | null = null;

/** Gera de uma vez, aproveitando o que o pré-aquecimento já tiver feito dela. */
function buildSurface(id: PbrSurfaceId): PbrTextureSet | null {
  if (!hasCanvas2D()) return null;
  const job = currentJob?.id === id ? currentJob : startSurface(id);
  if (job === currentJob) currentJob = null;
  while (!advanceSurface(job));
  return finishSurface(job);
}

function paintRows(job: SurfaceJob, fromRow: number, toRow: number): void {
  const { id, size, albedo, rough, height } = job;
  const w = size;
  const h = size;
  let normalStrength = job.normalStrength;

  for (let y = fromRow; y < toRow; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = y * w + x;
      const p4 = idx * 4;
      let r = 200;
      let g = 200;
      let b = 200;
      let hVal = 0.5;
      let roughVal = 0.8;

      if (id === 'grassA' || id === 'grassB') {
        normalStrength = 1.15;
        const seedOff = id === 'grassA' ? 11 : 73;
        // Grama de mini-golfe aveludada e nítida: micro-fibras isotrópicas finas (sem listras borradas!)
        const macro = tileFbm(u, v, 3, 3, seedOff, 2);
        const fine = tileFbm(u, v, 24, 24, seedOff + 17, 3);
        const micro1 = tileNoise(u, v, 128, 128, seedOff + 41);
        const micro2 = tileNoise(u, v, 256, 256, seedOff + 89);
        // Pontinhos ultra-finos de lâminas de grama + leve variação orgânica suave
        const blade = micro1 * 0.55 + micro2 * 0.45;
        const tone = 0.88 + (macro - 0.5) * 0.06 + (fine - 0.5) * 0.08 + (blade - 0.5) * 0.14;

        // Levemente mais saturado e limpo, sem manchas escuras nem efeito plástico
        r = tone * 232 + (micro2 - 0.5) * 10;
        g = tone * 248 + (blade - 0.5) * 14;
        b = tone * 226 + (micro1 - 0.5) * 8;

        // Normal map APENAS na micro-escala das lâminas (zero ondulações grandes!)
        hVal = clamp01(0.5 + (blade - 0.5) * 0.65 + (fine - 0.5) * 0.2);
        // Grama é fosca/aveludada (nunca plástico brilhante!)
        roughVal = clamp01(0.92 + (1 - blade) * 0.07);
      } else if (id === 'dirtSide') {
        normalStrength = 2.0;
        // Solo/falésia limpa com camadas sedimentares suaves e pedrinhas discretas (sem escamas escuras)
        const warp = (tileFbm(u, v, 4, 4, 101, 3) - 0.5) * 0.07;
        const strata = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 8);
        const soilFbm = tileFbm(u, v, 8, 8, 109, 4);
        const grit = tileNoise(u, v, 64, 64, 131);
        // Sombra suave apenas na borda superior logo abaixo da grama (AO natural)
        const topAo = smoothstep(0.0, 0.12, v);
        const shade = (0.72 + soilFbm * 0.18 + (strata - 0.5) * 0.1 + (grit - 0.5) * 0.08) * (0.76 + 0.24 * topAo);

        r = shade * 242;
        g = shade * 224;
        b = shade * 204;
        hVal = clamp01(0.45 + soilFbm * 0.3 + (strata - 0.5) * 0.16 + (grit - 0.5) * 0.14);
        roughVal = clamp01(0.92 + (1 - grit) * 0.07);
      } else if (id === 'woodPlanks') {
        normalStrength = 3.2;
        const rows = 4;
        const rowF = v * rows;
        const row = Math.floor(rowF);
        const rv = rowF - row;
        const stagger = (row % 2) * 0.5;
        const colF = (u + stagger) * 2;
        const col = Math.floor(colF);
        const ru = colF - col;

        // Costuras chanfradas entre tábuas
        const seamY = Math.min(rv, 1 - rv);
        const seamX = Math.min(ru, 1 - ru);
        const bevelY = smoothstep(0.015, 0.065, seamY);
        const bevelX = smoothstep(0.008, 0.032, seamX);
        const bevel = bevelY * bevelX;

        // Variação de tom por tábua + fibras de madeira com domain warp
        const plankTone = 0.86 + 0.24 * hash2(col % 2, row, 211);
        const warp = tileFbm(u + row * 0.17, v, 4, 8, 223, 3) * 0.35;
        const grain = 0.5 + 0.5 * Math.sin((rv * 18 + warp * 12) * Math.PI);
        const fineFiber = tileNoise(u, v, 64, 12, 229);

        // Pregos discretos perto das junções
        const nailDist1 = Math.hypot((ru - 0.06) * 2, rv - 0.25);
        const nailDist2 = Math.hypot((ru - 0.06) * 2, rv - 0.75);
        const nail = Math.min(nailDist1, nailDist2) < 0.032 ? 1 : 0;

        let shade = plankTone * (0.76 + grain * 0.16 + fineFiber * 0.1) * (0.45 + 0.55 * bevel);
        if (nail) shade *= 0.45;

        r = shade * 246;
        g = shade * 224;
        b = shade * 198;
        hVal = clamp01(bevel * (0.62 + grain * 0.22 + fineFiber * 0.1) - nail * 0.22);
        roughVal = clamp01(0.42 + (1 - bevel) * 0.48 + (1 - grain) * 0.14 - nail * 0.18);
      } else if (id === 'stoneWall') {
        normalStrength = 4.2;
        const rows = 5;
        const cols = 4;
        const rowF = v * rows;
        const row = Math.floor(rowF);
        const rv = rowF - row;
        const stagger = (row % 2) * 0.5;
        const colF = (u * cols + stagger) % cols;
        const col = Math.floor(colF);
        const ru = colF - col;

        // Bordas irregulares esculpidas
        const edgeJitter = (tileFbm(u, v, 12, 12, 307, 3) - 0.5) * 0.08;
        const dX = Math.min(ru, 1 - ru) + edgeJitter;
        const dY = Math.min(rv, 1 - rv) + edgeJitter;
        const stoneMask = smoothstep(0.03, 0.11, Math.min(dX, dY));

        const blockTone = 0.8 + 0.28 * hash2(col, row, 313);
        const mineral = tileFbm(u, v, 16, 16, 331, 4);
        const speckle = tileNoise(u, v, 64, 64, 337);

        const stoneVal = blockTone * (0.72 + mineral * 0.22 + (speckle - 0.5) * 0.12);
        const mortarVal = 0.42 + mineral * 0.12;
        const val = lerp(mortarVal, stoneVal, stoneMask);

        r = val * 242;
        g = val * 238;
        b = val * 232;
        hVal = clamp01(lerp(0.12, 0.58 + mineral * 0.32 + speckle * 0.08, stoneMask));
        roughVal = clamp01(lerp(0.95, 0.62 + (1 - mineral) * 0.22, stoneMask));
      } else if (id === 'pastelWall') {
        normalStrength = 2.6;
        // Painéis cerâmicos / estuque arquitetônico com relevo limpo (substitui o quadrado cinza liso!)
        const cols = 4;
        const rows = 2;
        const ru = (u * cols) % 1;
        const rv = (v * rows) % 1;
        const dx = Math.min(ru, 1 - ru);
        const dy = Math.min(rv, 1 - rv);
        const tileMask = smoothstep(0.02, 0.075, Math.min(dx, dy));
        // Friso interno decorativo
        const innerFrame = smoothstep(0.11, 0.14, Math.min(dx, dy));
        const stucco = tileFbm(u, v, 16, 16, 401, 3);
        const shade = lerp(0.68, 0.9 + stucco * 0.08 + innerFrame * 0.04, tileMask);

        r = shade * 252;
        g = shade * 248;
        b = shade * 248;
        hVal = clamp01(lerp(0.18, 0.72 + innerFrame * 0.14 + stucco * 0.08, tileMask));
        roughVal = clamp01(lerp(0.85, 0.34 + (1 - stucco) * 0.12, tileMask));
      } else if (id === 'sand') {
        normalStrength = 3.0;
        // Ondulações de areia varrida pelo vento + grãos de quartzo brilhantes
        const warp = tileFbm(u, v, 4, 4, 503, 3) * 0.18;
        const ripple = 0.5 + 0.5 * Math.sin((u * 8 + v * 3 + warp * 4) * Math.PI * 2);
        const grain = tileNoise(u, v, 96, 96, 521);
        const sparkle = grain > 0.965 ? 1 : 0;
        const macro = tileFbm(u, v, 6, 6, 541, 3);

        const shade = 0.8 + ripple * 0.14 + (macro - 0.5) * 0.08 + (grain - 0.5) * 0.08;
        r = shade * 248 + sparkle * 30;
        g = shade * 222 + sparkle * 26;
        b = shade * 168 + sparkle * 20;
        hVal = clamp01(0.28 + ripple * 0.52 + macro * 0.12 + grain * 0.08);
        roughVal = clamp01(sparkle ? 0.22 : 0.88 - ripple * 0.08 + (1 - grain) * 0.08);
      } else if (id === 'ice') {
        normalStrength = 3.0;
        // Gelo cristalino com fraturas Voronoi, geada nas bordas e micro-riscos
        const [f1, edge] = tileWorley(u, v, 5, 5, 601);
        const crack = 1 - smoothstep(0.0, 0.06, edge);
        const deepFbm = tileFbm(u, v, 6, 6, 613, 4);
        const scratch1 = Math.abs(Math.sin((u * 14 + v * 9 + deepFbm * 0.6) * Math.PI * 2));
        const scratch = scratch1 > 0.985 ? 0.55 : 0;

        const baseR = lerp(188, 245, clamp01(crack * 0.9 + scratch * 0.6 + deepFbm * 0.25));
        const baseG = lerp(228, 253, clamp01(crack * 0.85 + scratch * 0.5 + deepFbm * 0.2));
        const baseB = lerp(248, 255, clamp01(crack * 0.8 + f1 * 0.25));

        r = baseR;
        g = baseG;
        b = baseB;
        hVal = clamp01(0.68 - crack * 0.45 - scratch * 0.15 + deepFbm * 0.18);
        roughVal = clamp01(0.1 + crack * 0.52 + scratch * 0.32 + deepFbm * 0.08);
      } else if (id === 'water') {
        normalStrength = 3.6;
        // Água cristalina com cáusticas Voronoi suaves + ondas sobrepostas (zero bolinhas!)
        const warpX = (tileFbm(u, v, 4, 4, 701, 3) - 0.5) * 0.08;
        const warpY = (tileFbm(u, v, 4, 4, 719, 3) - 0.5) * 0.08;
        const [, edge1] = tileWorley(u + warpX, v + warpY, 5, 5, 733);
        const [, edge2] = tileWorley(u - warpY * 0.8 + 0.31, v + warpX * 0.8 + 0.17, 7, 7, 743);
        const caustic1 = Math.pow(1 - smoothstep(0.0, 0.22, edge1), 2.2);
        const caustic2 = Math.pow(1 - smoothstep(0.0, 0.2, edge2), 2.2);
        const caustic = clamp01(caustic1 * 0.65 + caustic2 * 0.5);

        const wave1 = Math.sin((u * 4 + v * 2 + warpX * 5) * Math.PI * 2);
        const wave2 = Math.cos((u * 3 - v * 5 + warpY * 5) * Math.PI * 2);
        const waveH = 0.5 + (wave1 * 0.5 + wave2 * 0.5) * 0.28 + (tileFbm(u, v, 8, 8, 757, 3) - 0.5) * 0.24;

        // Albedo luminoso de água turquesa/neutra (tingida por palette.waterTint)
        r = lerp(155, 255, caustic * 0.88);
        g = lerp(220, 255, caustic * 0.85);
        b = lerp(238, 255, caustic * 0.78);
        hVal = clamp01(waveH);
        roughVal = clamp01(0.06 + (1 - caustic) * 0.08);
      } else if (id === 'bumper') {
        normalStrength = 2.8;
        // Bumper estilo pinball premium: faixas diagonais vermelho/pérola com friso dourado e micro-textura
        const stripePhase = (u * 3 + v * 2) % 1;
        const inRed = stripePhase < 0.44;
        const inGoldTrim =
          (stripePhase >= 0.44 && stripePhase < 0.5) || (stripePhase >= 0.94 || stripePhase < 0.0);
        const grip = tileNoise(u, v, 48, 48, 809);
        const groove = Math.sin(v * Math.PI * 8) * 0.5 + 0.5;

        if (inGoldTrim) {
          r = 250;
          g = 204;
          b = 21;
          hVal = 0.78;
          roughVal = 0.2;
        } else if (inRed) {
          r = 235 + (grip - 0.5) * 14;
          g = 38 + (grip - 0.5) * 10;
          b = 64 + (grip - 0.5) * 10;
          hVal = 0.55 + groove * 0.15;
          roughVal = 0.24;
        } else {
          r = 246 + (grip - 0.5) * 10;
          g = 248 + (grip - 0.5) * 10;
          b = 252 + (grip - 0.5) * 8;
          hVal = 0.52 + groove * 0.15;
          roughVal = 0.22;
        }
      } else if (id === 'teeMat') {
        normalStrength = 2.2;
        // Tapete profissional de tacada: trama sintética verde esmeralda + borda emborrachada + alvo central
        const borderDist = Math.min(u, 1 - u, v, 1 - v);
        const isRubberRim = borderDist < 0.055;
        const isStitchLine = borderDist >= 0.075 && borderDist < 0.095;
        const weave = (Math.sin(u * Math.PI * 96) * Math.sin(v * Math.PI * 96)) * 0.5 + 0.5;
        const distCenter = Math.hypot(u - 0.5, v - 0.5);
        const isCenterRing = distCenter > 0.11 && distCenter < 0.145;
        const isCenterDot = distCenter < 0.04;

        if (isRubberRim) {
          const rubber = tileNoise(u, v, 48, 48, 907);
          r = 34 + rubber * 14;
          g = 40 + rubber * 14;
          b = 48 + rubber * 16;
          hVal = 0.72 + rubber * 0.12;
          roughVal = 0.75;
        } else if (isStitchLine || isCenterRing || isCenterDot) {
          r = 244;
          g = 248;
          b = 250;
          hVal = 0.62;
          roughVal = 0.55;
        } else {
          const stripe = 0.5 + 0.5 * Math.sin(u * Math.PI * 10);
          r = 36 + stripe * 12 + weave * 14;
          g = 148 + stripe * 22 + weave * 18;
          b = 76 + stripe * 10 + weave * 12;
          hVal = 0.36 + weave * 0.28;
          roughVal = 0.84 - stripe * 0.06;
        }
      } else if (id === 'rock') {
        normalStrength = 3.8;
        const fbm = tileFbm(u, v, 6, 6, 1009, 4);
        const [, edge] = tileWorley(u, v, 5, 5, 1021);
        const crack = smoothstep(0.0, 0.12, edge);
        const shade = (0.7 + fbm * 0.28) * (0.76 + 0.24 * crack);
        r = shade * 245;
        g = shade * 244;
        b = shade * 242;
        hVal = clamp01(fbm * 0.55 + crack * 0.4);
        roughVal = clamp01(0.84 + (1 - crack) * 0.14);
      } else if (id === 'bark') {
        normalStrength = 3.5;
        const warp = tileFbm(u, v, 6, 3, 1103, 3) * 0.25;
        const ridge = 0.5 + 0.5 * Math.sin((u * 14 + warp * 8) * Math.PI * 2);
        const fine = tileFbm(u, v, 16, 8, 1117, 3);
        const shade = 0.62 + ridge * 0.26 + fine * 0.14;
        r = shade * 242;
        g = shade * 228;
        b = shade * 214;
        hVal = clamp01(ridge * 0.65 + fine * 0.35);
        roughVal = clamp01(0.92 - ridge * 0.08);
      } else if (id === 'foliage') {
        normalStrength = 2.4;
        const [f1, edge] = tileWorley(u, v, 9, 9, 1201);
        const leaf = smoothstep(0.0, 0.18, edge);
        const dapple = tileFbm(u, v, 8, 8, 1213, 3);
        const shade = 0.74 + leaf * 0.18 + (dapple - 0.5) * 0.14 - f1 * 0.08;
        r = shade * 245;
        g = shade * 252;
        b = shade * 242;
        hVal = clamp01(leaf * 0.6 + dapple * 0.3);
        roughVal = clamp01(0.76 + (1 - leaf) * 0.18);
      }

      albedo[p4] = clamp255(r);
      albedo[p4 + 1] = clamp255(g);
      albedo[p4 + 2] = clamp255(b);
      albedo[p4 + 3] = 255;

      const rByte = clamp255(roughVal * 255);
      rough[p4] = rByte;
      rough[p4 + 1] = rByte;
      rough[p4 + 2] = rByte;
      rough[p4 + 3] = 255;

      height[idx] = hVal;
    }
  }
  job.normalStrength = normalStrength;
}

/**
 * Retorna um conjunto PBR (map, normalMap, roughnessMap) com repeat configurado e cacheado.
 */
export function getPbrTextureSet(
  id: PbrSurfaceId,
  repeatX = 1,
  repeatY = 1,
): PbrTextureSet | null {
  const rx = Math.round(repeatX * 100) / 100;
  const ry = Math.round(repeatY * 100) / 100;
  const key = `${id}|${rx}|${ry}`;
  if (pbrVariantCache.has(key)) {
    return pbrVariantCache.get(key) ?? null;
  }

  let base = pbrBaseCache.get(id);
  if (base === undefined) {
    base = buildSurface(id);
    pbrBaseCache.set(id, base);
  }
  if (!base) {
    pbrVariantCache.set(key, null);
    return null;
  }

  if (rx === 1 && ry === 1) {
    pbrVariantCache.set(key, base);
    return base;
  }

  const cloneWithRepeat = (src: THREE.CanvasTexture): THREE.CanvasTexture => {
    const t = src.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = src.colorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };

  const variant: PbrTextureSet = {
    map: cloneWithRepeat(base.map),
    normalMap: cloneWithRepeat(base.normalMap),
    roughnessMap: cloneWithRepeat(base.roughnessMap),
  };
  pbrVariantCache.set(key, variant);
  return variant;
}

const ALL_SURFACES: readonly PbrSurfaceId[] = [
  'grassA',
  'grassB',
  'dirtSide',
  'woodPlanks',
  'stoneWall',
  'pastelWall',
  'sand',
  'ice',
  'water',
  'bumper',
  'teeMat',
  'rock',
  'bark',
  'foliage',
];

/** Gera texturas por até `budgetMs`; devolve true quando não falta nenhuma. */
export function warmPbrTextures(budgetMs: number): boolean {
  if (!hasCanvas2D()) return true;
  const until = performance.now() + budgetMs;
  for (const id of ALL_SURFACES) {
    while (!pbrBaseCache.has(id)) {
      if (performance.now() >= until) return false;
      if (currentJob?.id !== id) currentJob = startSurface(id);
      if (advanceSurface(currentJob)) {
        pbrBaseCache.set(id, finishSurface(currentJob));
        currentJob = null;
      }
    }
  }
  return true;
}

let preloadStarted = false;
/** Fatia de trabalho do pré-aquecimento: cabe num quadro de 60 Hz. */
const PRELOAD_SLICE_MS = 6;

/** Pré-aquece o cache procedural em fatias curtas e ociosas para nunca travar o menu! */
export function preloadPbrTextures(): void {
  if (preloadStarted || typeof document === 'undefined' || !hasCanvas2D()) return;
  preloadStarted = true;
  const scheduleNext = () => {
    const run = () => {
      if (!warmPbrTextures(PRELOAD_SLICE_MS)) scheduleNext();
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      ric(run, { timeout: 600 });
    } else {
      window.setTimeout(run, 32);
    }
  };
  scheduleNext();
}
