import * as THREE from 'three';

export interface BallSkinMeta {
  id: string;
  emoji: string;
  label: string;
  previewBg: string;
  previewBadge?: string;
  /** True quando a cor personalizada tinge diretamente o material da bola. */
  tintable?: boolean;
}

export interface BallColorMeta {
  id: string;
  label: string;
  hex: number | null;
  css: string;
}

export interface BallHatMeta {
  id: string;
  emoji: string;
  label: string;
}

export interface BallTrailMeta {
  id: string;
  emoji: string;
  label: string;
  previewCss: string;
  colors: readonly number[];
}

export interface BallCosmetics {
  skin: string;
  color: string;
  hat: string;
  trail: string;
}

export const BALL_SKINS: readonly BallSkinMeta[] = [
  {
    id: 'classic',
    emoji: '⛳',
    label: 'Clássica',
    previewBg: 'radial-gradient(circle at 32% 28%, #ffffff 0%, #e5e7eb 60%, #9ca3af 100%)',
    tintable: true,
  },
  {
    id: 'soccer',
    emoji: '⚽',
    label: 'Futebol',
    previewBg: 'radial-gradient(circle at 32% 28%, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)',
    previewBadge: '⬟',
  },
  {
    id: 'basketball',
    emoji: '🏀',
    label: 'Basquete',
    previewBg: 'radial-gradient(circle at 32% 28%, #fb923c 0%, #ea580c 60%, #9a3412 100%)',
  },
  {
    id: 'eightball',
    emoji: '🎱',
    label: 'Bola 8',
    previewBg: 'radial-gradient(circle at 32% 28%, #475569 0%, #0f172a 58%, #020617 100%)',
    previewBadge: '8',
  },
  {
    id: 'tennis',
    emoji: '🎾',
    label: 'Tênis',
    previewBg: 'radial-gradient(circle at 32% 28%, #d9f99d 0%, #a3e635 58%, #4d7c0f 100%)',
  },
  {
    id: 'bowling',
    emoji: '🎳',
    label: 'Boliche',
    previewBg: 'radial-gradient(circle at 32% 28%, #c084fc 0%, #7e22ce 55%, #3b0764 100%)',
    previewBadge: '⋮',
    tintable: true,
  },
  {
    id: 'earth',
    emoji: '🌍',
    label: 'Planeta',
    previewBg: 'radial-gradient(circle at 32% 28%, #60a5fa 0%, #2563eb 55%, #1e3a8a 100%)',
  },
  {
    id: 'pokeball',
    emoji: '🔴',
    label: 'Cápsula',
    previewBg:
      'linear-gradient(180deg, #ef4444 0%, #dc2626 45%, #111827 46%, #111827 54%, #f8fafc 55%, #e2e8f0 100%)',
    previewBadge: '●',
  },
  {
    id: 'watermelon',
    emoji: '🍉',
    label: 'Melancia',
    previewBg: 'repeating-linear-gradient(90deg, #22c55e 0px, #22c55e 8px, #14532d 8px, #14532d 13px)',
  },
  {
    id: 'galaxy',
    emoji: '🌌',
    label: 'Galáxia',
    previewBg: 'radial-gradient(circle at 30% 30%, #c084fc 0%, #4c1d95 48%, #0f172a 100%)',
    previewBadge: '✦',
  },
  {
    id: 'gold',
    emoji: '👑',
    label: 'Ouro 24k',
    previewBg: 'radial-gradient(circle at 30% 28%, #fef08a 0%, #eab308 55%, #854d0e 100%)',
  },
  {
    id: 'lava',
    emoji: '🌋',
    label: 'Magma',
    previewBg: 'radial-gradient(circle at 32% 28%, #fb923c 0%, #dc2626 42%, #1c1917 85%)',
  },
  {
    id: 'rainbow',
    emoji: '🌈',
    label: 'Arco-Íris',
    previewBg: 'conic-gradient(from 45deg, #ef4444, #f59e0b, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)',
  },
  {
    id: 'donut',
    emoji: '🍩',
    label: 'Donut',
    previewBg: 'linear-gradient(180deg, #f472b6 0%, #ec4899 58%, #d97706 62%, #b45309 100%)',
  },
  {
    id: 'eyeball',
    emoji: '👁️',
    label: 'Olho',
    previewBg: 'radial-gradient(circle at 50% 50%, #020617 0%, #020617 16%, #22d3ee 18%, #0284c7 34%, #f8fafc 37%, #e2e8f0 100%)',
  },
  {
    id: 'smiley',
    emoji: '😄',
    label: 'Smile',
    previewBg: 'radial-gradient(circle at 32% 28%, #fef08a 0%, #facc15 62%, #ca8a04 100%)',
    previewBadge: '◡',
  },
  {
    id: 'disco',
    emoji: '🪩',
    label: 'Disco',
    previewBg: 'repeating-conic-gradient(#f8fafc 0deg 18deg, #94a3b8 18deg 36deg)',
    tintable: true,
  },
  {
    id: 'camo',
    emoji: '🪖',
    label: 'Camuflada',
    previewBg: 'radial-gradient(circle at 30% 30%, #84cc16 0%, #4d7c0f 45%, #365314 100%)',
    tintable: true,
  },
  {
    id: 'zebra',
    emoji: '🦓',
    label: 'Zebra',
    previewBg: 'repeating-linear-gradient(125deg, #f8fafc 0px, #f8fafc 7px, #111827 7px, #111827 13px)',
    tintable: true,
  },
  {
    id: 'tiger',
    emoji: '🐯',
    label: 'Tigre',
    previewBg: 'repeating-linear-gradient(120deg, #f97316 0px, #f97316 8px, #1c1917 8px, #1c1917 13px)',
  },
  {
    id: 'checker',
    emoji: '🏁',
    label: 'Xadrez',
    previewBg: 'repeating-conic-gradient(#ffffff 0% 25%, #111827 0% 50%) 50% / 16px 16px',
    tintable: true,
  },
  {
    id: 'neon',
    emoji: '⚡',
    label: 'Cyber Neon',
    previewBg: 'radial-gradient(circle at 32% 28%, #22d3ee 0%, #0f172a 48%, #020617 100%)',
    previewBadge: '⚡',
    tintable: true,
  },
  {
    id: 'crystal',
    emoji: '💎',
    label: 'Cristal',
    previewBg: 'radial-gradient(circle at 30% 28%, #e0f2fe 0%, #38bdf8 50%, #0369a1 100%)',
    tintable: true,
  },
  {
    id: 'sushi',
    emoji: '🍣',
    label: 'Sushi',
    previewBg: 'radial-gradient(circle at 50% 50%, #fb923c 0%, #fb923c 26%, #ffffff 28%, #ffffff 55%, #14532d 57%, #052e16 100%)',
  },
] as const;

export const BALL_COLORS: readonly BallColorMeta[] = [
  { id: 'auto', label: 'Cor da Sala', hex: null, css: 'conic-gradient(#ffffff, #ff5e6c, #4da3ff, #ffd84d, #b26bff, #3ddc97, #ffffff)' },
  { id: 'white', label: 'Branco Pérola', hex: 0xffffff, css: '#f8fafc' },
  { id: 'ruby', label: 'Rubi', hex: 0xff4757, css: '#ff4757' },
  { id: 'cobalt', label: 'Azul Royal', hex: 0x3b82f6, css: '#3b82f6' },
  { id: 'gold', label: 'Dourado', hex: 0xfacc15, css: '#facc15' },
  { id: 'emerald', label: 'Esmeralda', hex: 0x22c55e, css: '#22c55e' },
  { id: 'violet', label: 'Violeta', hex: 0xa855f7, css: '#a855f7' },
  { id: 'tangerine', label: 'Tangerina', hex: 0xf97316, css: '#f97316' },
  { id: 'pink', label: 'Rosa Neon', hex: 0xec4899, css: '#ec4899' },
  { id: 'cyan', label: 'Ciano', hex: 0x06b6d4, css: '#06b6d4' },
  { id: 'mint', label: 'Menta', hex: 0x34d399, css: '#34d399' },
  { id: 'obsidian', label: 'Ônix', hex: 0x27272a, css: '#27272a' },
] as const;

export const BALL_HATS: readonly BallHatMeta[] = [
  { id: 'none', emoji: '🚫', label: 'Sem Chapéu' },
  { id: 'crown', emoji: '👑', label: 'Coroa Real' },
  { id: 'tophat', emoji: '🎩', label: 'Cartola' },
  { id: 'cap', emoji: '🧢', label: 'Boné' },
  { id: 'party', emoji: '🎉', label: 'Festa' },
  { id: 'halo', emoji: '😇', label: 'Auréola' },
  { id: 'horns', emoji: '😈', label: 'Chifres' },
  { id: 'propeller', emoji: '🚁', label: 'Hélice' },
  { id: 'cowboy', emoji: '🤠', label: 'Cowboy' },
  { id: 'viking', emoji: '⚔️', label: 'Viking' },
  { id: 'chicken', emoji: '🐔', label: 'Galinha' },
  { id: 'claudecode', emoji: '🦀', label: 'Claude Code' },
  { id: 'wizard', emoji: '🧙', label: 'Mago' },
  { id: 'chef', emoji: '👨‍🍳', label: 'Chef' },
  { id: 'pirate', emoji: '🏴‍☠️', label: 'Pirata' },
  { id: 'santa', emoji: '🎅', label: 'Noel' },
  { id: 'sombrero', emoji: '🪅', label: 'Sombrero' },
  { id: 'headphones', emoji: '🎧', label: 'Headset' },
  { id: 'cat', emoji: '🐱', label: 'Gatinho' },
  { id: 'bunny', emoji: '🐰', label: 'Coelho' },
  { id: 'frog', emoji: '🐸', label: 'Sapinho' },
  { id: 'astronaut', emoji: '👨‍🚀', label: 'Astronauta' },
  { id: 'fire', emoji: '🔥', label: 'Chamas' },
  { id: 'duck', emoji: '🦆', label: 'Patinho' },
] as const;

export const BALL_TRAILS: readonly BallTrailMeta[] = [
  { id: 'default', emoji: '⚪', label: 'Padrão', previewCss: 'linear-gradient(90deg, rgba(255,255,255,0.2), #ffffff)', colors: [0xffffff] },
  { id: 'fire', emoji: '🔥', label: 'Fogo', previewCss: 'linear-gradient(90deg, #dc2626, #f97316, #fde047)', colors: [0xdc2626, 0xf97316, 0xfde047] },
  { id: 'rainbow', emoji: '🌈', label: 'Arco-Íris', previewCss: 'linear-gradient(90deg, #ef4444, #facc15, #22c55e, #38bdf8, #a855f7)', colors: [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7] },
  { id: 'ice', emoji: '❄️', label: 'Gelo', previewCss: 'linear-gradient(90deg, #0284c7, #38bdf8, #e0f2fe)', colors: [0x0284c7, 0x38bdf8, 0xe0f2fe] },
  { id: 'neon', emoji: '⚡', label: 'Cyber Neon', previewCss: 'linear-gradient(90deg, #ec4899, #a855f7, #00f5d4)', colors: [0xec4899, 0xa855f7, 0x00f5d4] },
  { id: 'gold', emoji: '✨', label: 'Estrelas', previewCss: 'linear-gradient(90deg, #ca8a04, #facc15, #fef9c3)', colors: [0xca8a04, 0xfacc15, 0xfef9c3] },
  { id: 'toxic', emoji: '☢️', label: 'Tóxico', previewCss: 'linear-gradient(90deg, #15803d, #84cc16, #bef264)', colors: [0x15803d, 0x84cc16, 0xbef264] },
  { id: 'void', emoji: '🌑', label: 'Cósmico', previewCss: 'linear-gradient(90deg, #312e81, #7c3aed, #e879f9)', colors: [0x312e81, 0x7c3aed, 0xe879f9] },
] as const;

const SKIN_MAP = new Map(BALL_SKINS.map((s) => [s.id, s]));
const COLOR_MAP = new Map(BALL_COLORS.map((c) => [c.id, c]));
const HAT_SET = new Set(BALL_HATS.map((h) => h.id));
const TRAIL_MAP = new Map(BALL_TRAILS.map((t) => [t.id, t]));

export function normalizeSkinId(skinId: string | undefined): string {
  if (!skinId || !SKIN_MAP.has(skinId)) return 'classic';
  return skinId;
}

export function parseBallCosmetics(raw: string | undefined): BallCosmetics {
  if (!raw || !raw.trim()) {
    return { skin: 'classic', color: 'auto', hat: 'none', trail: 'default' };
  }
  if (!raw.startsWith('v2:')) {
    return { skin: normalizeSkinId(raw.trim()), color: 'auto', hat: 'none', trail: 'default' };
  }
  const parts = raw.slice(3).split('|');
  let skin = 'classic';
  let color = 'auto';
  let hat = 'none';
  let trail = 'default';
  for (const part of parts) {
    const [k, v] = part.split('=');
    if (!v) continue;
    if (k === 's' && SKIN_MAP.has(v)) skin = v;
    else if (k === 'c' && COLOR_MAP.has(v)) color = v;
    else if (k === 'h' && HAT_SET.has(v)) hat = v;
    else if (k === 't' && TRAIL_MAP.has(v)) trail = v;
  }
  return { skin, color, hat, trail };
}

export function encodeBallCosmetics(c: BallCosmetics): string {
  const s = normalizeSkinId(c.skin);
  const col = COLOR_MAP.has(c.color) ? c.color : 'auto';
  const h = HAT_SET.has(c.hat) ? c.hat : 'none';
  const t = TRAIL_MAP.has(c.trail) ? c.trail : 'default';
  return `v2:s=${s}|c=${col}|h=${h}|t=${t}`;
}

export function resolveAccentHex(colorId: string, seatColor: number): number {
  const meta = COLOR_MAP.get(colorId);
  return meta && meta.hex !== null ? meta.hex : seatColor;
}

const _trailLerpTmp = new THREE.Color();

/** Calcula a cor RGB de um ponto do rastro (`u` de 0=cauda a 1=bola). */
export function sampleTrailColor(trailId: string, u: number, elapsed: number, out: THREE.Color): THREE.Color {
  const meta = TRAIL_MAP.get(trailId) ?? BALL_TRAILS[0]!;
  const palette = meta.colors;
  if (palette.length === 1) {
    return out.setHex(palette[0]!);
  }
  const shift = trailId === 'rainbow' ? (elapsed * 0.65) % 1 : 0;
  const pos = ((Math.max(0, Math.min(1, u)) + shift) % 1) * (palette.length - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(palette.length - 1, i0 + 1);
  const frac = pos - i0;
  out.setHex(palette[i0]!);
  _trailLerpTmp.setHex(palette[i1]!);
  return out.lerp(_trailLerpTmp, frac);
}

export { buildBallHat } from './ballHats';

type BumpKind = 'dimples' | 'basketball' | 'soccer' | 'felt' | 'lava' | 'disco' | 'crystal' | 'donut' | 'neon';

const skinTextureCache = new Map<string, THREE.CanvasTexture>();
const bumpTextureCache = new Map<BumpKind, THREE.CanvasTexture>();
const emissiveTextureCache = new Map<string, THREE.CanvasTexture>();
const skinMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();

function makeCanvas(w = 512, h = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawShadedDimples(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.14): void {
  const stepY = 18;
  const stepX = 18;
  for (let y = 9; y < h; y += stepY) {
    const row = Math.round(y / stepY);
    const off = (row % 2) * (stepX / 2);
    // Avoid extreme pole crowding
    const poleFactor = Math.sin((y / h) * Math.PI);
    const r = Math.max(1.8, 3.6 * (0.45 + 0.55 * poleFactor));
    for (let x = 0; x < w; x += stepX) {
      const cx = (x + off) % w;
      const g = ctx.createRadialGradient(cx - r * 0.25, y - r * 0.25, r * 0.15, cx, y, r);
      g.addColorStop(0, `rgba(0,0,0,${alpha})`);
      g.addColorStop(0.75, `rgba(0,0,0,${alpha * 0.35})`);
      g.addColorStop(1, 'rgba(255,255,255,0.08)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function buildBumpTexture(kind: BumpKind): THREE.CanvasTexture | null {
  const cached = bumpTextureCache.get(kind);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);

  if (kind === 'dimples') {
    const stepY = 18;
    const stepX = 18;
    for (let y = 9; y < H; y += stepY) {
      const row = Math.round(y / stepY);
      const off = (row % 2) * (stepX / 2);
      const poleFactor = Math.sin((y / H) * Math.PI);
      const r = Math.max(2.0, 4.0 * (0.45 + 0.55 * poleFactor));
      for (let x = 0; x < W; x += stepX) {
        const cx = (x + off) % W;
        const g = ctx.createRadialGradient(cx, y, 0, cx, y, r);
        g.addColorStop(0, '#222222');
        g.addColorStop(0.8, '#5a5a5a');
        g.addColorStop(1, '#808080');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'basketball') {
    // Pebble leather bumps + deep black rib channels
    for (let y = 4; y < H; y += 7) {
      const off = ((y / 7) % 2) * 3.5;
      for (let x = 0; x < W; x += 7) {
        ctx.fillStyle = '#b4b4b4';
        ctx.beginPath();
        ctx.arc((x + off) % W, y, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.moveTo(W * 0.25, 0);
    ctx.lineTo(W * 0.25, H);
    ctx.moveTo(W * 0.75, 0);
    ctx.lineTo(W * 0.75, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, H / 2, 84, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W, H / 2, 84, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 84, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'soccer') {
    ctx.fillStyle = '#a8a8a8';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 5;
    const centers: [number, number][] = [
      [64, 64], [192, 64], [320, 64], [448, 64],
      [0, 128], [128, 128], [256, 128], [384, 128], [512, 128],
      [64, 192], [192, 192], [320, 192], [448, 192],
    ];
    for (const [cx, cy] of centers) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * 29;
        const py = cy + Math.sin(a) * 29;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  } else if (kind === 'felt') {
    for (let i = 0; i < 4200; i++) {
      const fx = (i * 97 + 13) % W;
      const fy = (i * 53 + 7) % H;
      ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
      ctx.fillRect(fx, fy, 2, 2);
    }
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = H / 2 + Math.sin((x / W) * Math.PI * 4) * 56;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (kind === 'lava') {
    ctx.fillStyle = '#b0b0b0';
    ctx.fillRect(0, 0, W, H);
    // Rough volcanic basalt noise
    for (let i = 0; i < 2400; i++) {
      const rx = (i * 109 + 19) % W;
      const ry = (i * 67 + 11) % H;
      ctx.fillStyle = i % 3 === 0 ? '#d0d0d0' : '#8a8a8a';
      ctx.fillRect(rx, ry, 4, 4);
    }
    // Deep recessed magma cracks
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 12;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const x0 = i * 86 + 20;
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + 34, 68);
      ctx.lineTo(x0 - 18, 152);
      ctx.lineTo(x0 + 26, H);
    }
    ctx.stroke();
  } else if (kind === 'disco') {
    ctx.fillStyle = '#202020';
    ctx.fillRect(0, 0, W, H);
    const sz = 24;
    for (let y = 0; y < H; y += sz) {
      for (let x = 0; x < W; x += sz) {
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(x + 2, y + 2, sz - 4, sz - 4);
      }
    }
  } else if (kind === 'crystal') {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 4;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 64, H);
      ctx.moveTo(x + 64, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
  } else if (kind === 'donut') {
    ctx.fillStyle = '#686868';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#a4a4a4';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H * 0.62);
    for (let x = W; x >= 0; x -= 16) {
      ctx.lineTo(x, H * 0.6 + Math.sin((x / W) * Math.PI * 10) * 18);
    }
    ctx.closePath();
    ctx.fill();
    // Raised sprinkles
    ctx.fillStyle = '#f0f0f0';
    for (let i = 0; i < 64; i++) {
      ctx.save();
      ctx.translate((i * 83 + 19) % W, 18 + ((i * 47) % Math.floor(H * 0.46)));
      ctx.rotate((i % 7) * 0.48);
      ctx.fillRect(-9, -3.5, 18, 7);
      ctx.restore();
    }
  } else if (kind === 'neon') {
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 5;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  const tex = finalizeTexture(canvas, false);
  bumpTextureCache.set(kind, tex);
  return tex;
}

function buildEmissiveTexture(skinId: string): THREE.CanvasTexture | null {
  if (skinId !== 'lava' && skinId !== 'neon' && skinId !== 'galaxy') return null;
  const cached = emissiveTextureCache.get(skinId);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  if (skinId === 'lava') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const drawVeins = (color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const x0 = i * 86 + 20;
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0 + 34, 68);
        ctx.lineTo(x0 - 18, 152);
        ctx.lineTo(x0 + 26, H);
        // Side branches
        ctx.moveTo(x0 + 34, 68);
        ctx.lineTo(x0 + 68, 92);
        ctx.moveTo(x0 - 18, 152);
        ctx.lineTo(x0 - 48, 178);
      }
      ctx.stroke();
    };
    drawVeins('#dc2626', 18);
    drawVeins('#f97316', 10);
    drawVeins('#fef08a', 4);
  } else if (skinId === 'neon') {
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 6;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // Glowing circuit nodes
    for (let y = 64; y < H; y += 64) {
      for (let x = 0; x < W; x += 64) {
        ctx.fillStyle = (x + y) % 128 === 0 ? '#f472b6' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (skinId === 'galaxy') {
    const neb = ctx.createRadialGradient(180, 115, 10, 180, 115, 120);
    neb.addColorStop(0, 'rgba(219, 39, 119, 0.55)');
    neb.addColorStop(0.6, 'rgba(56, 189, 248, 0.25)');
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) {
      const sx = (i * 113 + 29) % W;
      const sy = (i * 67 + 17) % H;
      ctx.fillStyle = i % 5 === 0 ? '#fde047' : i % 3 === 0 ? '#7dd3fc' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, i % 9 === 0 ? 3.2 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = finalizeTexture(canvas, true);
  emissiveTextureCache.set(skinId, tex);
  return tex;
}

function buildSkinTexture(skinId: string): THREE.CanvasTexture | null {
  const cached = skinTextureCache.get(skinId);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);

  switch (skinId) {
    case 'classic': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#f8fafc');
      g.addColorStop(1, '#f1f5f9');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawShadedDimples(ctx, W, H, 0.12);
      break;
    }
    case 'soccer': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      // Subtle leather grain
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.fillRect((i * 89) % W, (i * 53) % H, 2, 2);
      }
      const centers: [number, number][] = [
        [64, 64], [192, 64], [320, 64], [448, 64],
        [0, 128], [128, 128], [256, 128], [384, 128], [512, 128],
        [64, 192], [192, 192], [320, 192], [448, 192],
      ];
      // Connecting panel stitch lines
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      for (const [cx, cy] of centers) {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
          ctx.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58);
          ctx.stroke();
        }
      }
      for (const [cx, cy] of centers) {
        const pg = ctx.createRadialGradient(cx - 5, cy - 5, 3, cx, cy, 30);
        pg.addColorStop(0, '#334155');
        pg.addColorStop(1, '#09090b');
        ctx.fillStyle = pg;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(a) * 29;
          const py = cy + Math.sin(a) * 29;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'basketball': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#f97316');
      g.addColorStop(0.5, '#ea580c');
      g.addColorStop(1, '#c2410c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Pebble texture
      for (let y = 4; y < H; y += 7) {
        const off = ((y / 7) % 2) * 3.5;
        for (let x = 0; x < W; x += 7) {
          ctx.fillStyle = 'rgba(0,0,0,0.12)';
          ctx.beginPath();
          ctx.arc((x + off) % W, y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.moveTo(W * 0.25, 0);
      ctx.lineTo(W * 0.25, H);
      ctx.moveTo(W * 0.75, 0);
      ctx.lineTo(W * 0.75, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, H / 2, 84, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W, H / 2, 84, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 84, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'eightball': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1e293b');
      g.addColorStop(0.5, '#090d16');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#020617';
        ctx.font = '900 62px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('8', cx, H / 2 + 4);
      }
      break;
    }
    case 'tennis': {
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(0, 0, W, H);
      // Fuzzy felt noise
      for (let i = 0; i < 4500; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 249, 157, 0.35)' : 'rgba(77, 124, 15, 0.2)';
        ctx.fillRect((i * 101 + 7) % W, (i * 59 + 11) % H, 2, 2);
      }
      ctx.strokeStyle = '#4d7c0f';
      ctx.lineWidth = 18;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = H / 2 + Math.sin((x / W) * Math.PI * 4) * 56;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 13;
      ctx.stroke();
      break;
    }
    case 'bowling': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#ddd6fe');
      g.addColorStop(0.35, '#9333ea');
      g.addColorStop(0.7, '#6b21a8');
      g.addColorStop(1, '#3b0764');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Pearl marble swirls
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 16;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const y = (i * 64 + 32) + Math.sin((x / W) * Math.PI * 4 + i) * 28;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Shaded 3 finger holes with bevel ring
      for (const [fx, fy, r] of [[136, 102, 14], [170, 102, 14], [153, 140, 17]] as const) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fx, fy, r + 1.5, 0, Math.PI * 2);
        ctx.stroke();
        const hg = ctx.createRadialGradient(fx - 3, fy - 3, 2, fx, fy, r);
        hg.addColorStop(0, '#09090b');
        hg.addColorStop(1, '#27272a');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'earth': {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.25, '#2563eb');
      grad.addColorStop(0.5, '#0284c7');
      grad.addColorStop(0.75, '#2563eb');
      grad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      // Continents with coastal & highland shading
      const blobs: [number, number, number, number, number][] = [
        [90, 84, 58, 34, 0.25], [126, 140, 44, 42, -0.15],
        [270, 76, 74, 38, 0.2], [306, 152, 48, 36, 0.1],
        [420, 104, 56, 44, -0.2], [452, 176, 36, 24, 0.3],
      ];
      for (const [x, y, rx, ry, rot] of blobs) {
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.ellipse(x - 6, y - 4, rx * 0.7, ry * 0.65, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.ellipse(x + 8, y + 4, rx * 0.38, ry * 0.3, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Polar ice caps
      ctx.fillStyle = 'rgba(248,250,252,0.92)';
      ctx.fillRect(0, 0, W, 22);
      ctx.fillRect(0, H - 22, W, 22);
      // Wispy atmospheric clouds
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.ellipse((i * 79 + 30) % W, 38 + ((i * 37) % (H - 76)), 38 + (i % 3) * 14, 9 + (i % 2) * 4, 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'pokeball': {
      const topG = ctx.createLinearGradient(0, 0, 0, H / 2);
      topG.addColorStop(0, '#f87171');
      topG.addColorStop(0.5, '#ef4444');
      topG.addColorStop(1, '#b91c1c');
      ctx.fillStyle = topG;
      ctx.fillRect(0, 0, W, H / 2);
      const botG = ctx.createLinearGradient(0, H / 2, 0, H);
      botG.addColorStop(0, '#ffffff');
      botG.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = botG;
      ctx.fillRect(0, H / 2, W, H / 2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, H / 2 - 14, W, 28);
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 13, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'watermelon': {
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, 0, W, H);
      // Subtle lighter green mottling
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = 'rgba(134, 239, 172, 0.2)';
        ctx.beginPath();
        ctx.arc((i * 97) % W, (i * 43) % H, 4 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#14532d';
      for (let x = 0; x < W; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= H; y += 16) ctx.lineTo(x + Math.sin(y * 0.12) * 7, y);
        for (let y = H; y >= 0; y -= 16) ctx.lineTo(x + 22 + Math.cos(y * 0.14) * 7, y);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'galaxy': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#020617');
      g.addColorStop(0.3, '#3b0764');
      g.addColorStop(0.55, '#be185d');
      g.addColorStop(0.8, '#1e1b4b');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const neb1 = ctx.createRadialGradient(180, 112, 8, 180, 112, 130);
      neb1.addColorStop(0, 'rgba(56, 189, 248, 0.5)');
      neb1.addColorStop(0.5, 'rgba(168, 85, 247, 0.3)');
      neb1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, W, H);
      const neb2 = ctx.createRadialGradient(395, 148, 8, 395, 148, 110);
      neb2.addColorStop(0, 'rgba(244, 114, 182, 0.45)');
      neb2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 140; i++) {
        const sx = (i * 113 + 29) % W;
        const sy = (i * 67 + 17) % H;
        ctx.fillStyle = i % 5 === 0 ? '#fde047' : i % 3 === 0 ? '#bae6fd' : '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, i % 9 === 0 ? 3.2 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'gold': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#b45309');
      g.addColorStop(0.28, '#fef08a');
      g.addColorStop(0.52, '#eab308');
      g.addColorStop(0.78, '#fde047');
      g.addColorStop(1, '#a16207');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawShadedDimples(ctx, W, H, 0.1);
      break;
    }
    case 'lava': {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, W, H);
      // Basalt rock grain
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#292524' : '#0c0a09';
        ctx.fillRect((i * 107) % W, (i * 61) % H, 5, 5);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawVeins = (color: string, width: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const x0 = i * 86 + 20;
          ctx.moveTo(x0, 0);
          ctx.lineTo(x0 + 34, 68);
          ctx.lineTo(x0 - 18, 152);
          ctx.lineTo(x0 + 26, H);
          ctx.moveTo(x0 + 34, 68);
          ctx.lineTo(x0 + 68, 92);
          ctx.moveTo(x0 - 18, 152);
          ctx.lineTo(x0 - 48, 178);
        }
        ctx.stroke();
      };
      drawVeins('#dc2626', 16);
      drawVeins('#f97316', 9);
      drawVeins('#fef08a', 3.5);
      break;
    }
    case 'rainbow': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0.0, '#ef4444');
      g.addColorStop(0.17, '#f97316');
      g.addColorStop(0.34, '#facc15');
      g.addColorStop(0.51, '#22c55e');
      g.addColorStop(0.68, '#06b6d4');
      g.addColorStop(0.84, '#6366f1');
      g.addColorStop(1.0, '#ec4899');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawShadedDimples(ctx, W, H, 0.08);
      break;
    }
    case 'donut': {
      // Baked golden dough
      const dough = ctx.createLinearGradient(0, H * 0.5, 0, H);
      dough.addColorStop(0, '#f59e0b');
      dough.addColorStop(0.5, '#d97706');
      dough.addColorStop(1, '#b45309');
      ctx.fillStyle = dough;
      ctx.fillRect(0, 0, W, H);
      // Strawberry glaze with glossy drip shadow
      ctx.fillStyle = 'rgba(120, 53, 15, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H * 0.64);
      for (let x = W; x >= 0; x -= 16) {
        ctx.lineTo(x, H * 0.62 + Math.sin((x / W) * Math.PI * 10) * 18);
      }
      ctx.closePath();
      ctx.fill();

      const glaze = ctx.createLinearGradient(0, 0, 0, H * 0.65);
      glaze.addColorStop(0, '#f9a8d4');
      glaze.addColorStop(0.5, '#f472b6');
      glaze.addColorStop(1, '#ec4899');
      ctx.fillStyle = glaze;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H * 0.62);
      for (let x = W; x >= 0; x -= 16) {
        ctx.lineTo(x, H * 0.6 + Math.sin((x / W) * Math.PI * 10) * 18);
      }
      ctx.closePath();
      ctx.fill();

      const sprinkleCols = ['#ffffff', '#fde047', '#38bdf8', '#4ade80', '#ef4444', '#c084fc'];
      for (let i = 0; i < 64; i++) {
        ctx.save();
        ctx.translate((i * 83 + 19) % W, 18 + ((i * 47) % Math.floor(H * 0.46)));
        ctx.rotate((i % 7) * 0.48);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(-8, -1.5, 18, 7);
        ctx.fillStyle = sprinkleCols[i % sprinkleCols.length]!;
        ctx.fillRect(-9, -3.5, 18, 7);
        ctx.restore();
      }
      break;
    }
    case 'eyeball': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      // Branching fine red capillaries
      ctx.strokeStyle = 'rgba(239,68,68,0.42)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 12; i++) {
        const x0 = i * 44;
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        ctx.quadraticCurveTo(x0 + 18, 38, x0 + 8, 68);
        ctx.moveTo(x0 + 12, H);
        ctx.quadraticCurveTo(x0 - 8, H - 36, x0 + 6, H - 64);
        ctx.stroke();
      }
      for (const cx of [W * 0.25, W * 0.75]) {
        // Outer dark limbal ring
        ctx.fillStyle = '#0c4a6e';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 54, 0, Math.PI * 2);
        ctx.fill();
        // Rich iris gradient
        const ig = ctx.createRadialGradient(cx, H / 2, 16, cx, H / 2, 50);
        ig.addColorStop(0, '#7dd3fc');
        ig.addColorStop(0.65, '#0284c7');
        ig.addColorStop(1, '#0369a1');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(cx, H / 2, 49, 0, Math.PI * 2);
        ctx.fill();
        // Radial iris fibers
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 20, H / 2 + Math.sin(a) * 20);
          ctx.lineTo(cx + Math.cos(a) * 46, H / 2 + Math.sin(a) * 46);
          ctx.stroke();
        }
        // Pupil + twin catchlights
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 11, H / 2 - 11, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + 9, H / 2 + 10, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'smiley': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#fef08a');
      g.addColorStop(0.5, '#facc15');
      g.addColorStop(1, '#eab308');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (const cx of [W * 0.25, W * 0.75]) {
        // Rosy cheeks
        ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
        ctx.beginPath();
        ctx.ellipse(cx - 38, H / 2 + 8, 13, 8, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 38, H / 2 + 8, 13, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Eyes with shine
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(cx - 24, H / 2 - 18, 11, 0, Math.PI * 2);
        ctx.arc(cx + 24, H / 2 - 18, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 27, H / 2 - 22, 3.8, 0, Math.PI * 2);
        ctx.arc(cx + 21, H / 2 - 22, 3.8, 0, Math.PI * 2);
        ctx.fill();
        // Expressive smile
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, H / 2 + 4, 34, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      break;
    }
    case 'disco': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, W, H);
      const sz = 24;
      for (let y = 0; y < H; y += sz) {
        for (let x = 0; x < W; x += sz) {
          const k = (Math.floor(x / sz) * 7 + Math.floor(y / sz) * 13) % 5;
          const colors = ['#ffffff', '#e2e8f0', '#cbd5e1', '#f8fafc', '#94a3b8'];
          ctx.fillStyle = colors[k]!;
          ctx.fillRect(x + 2, y + 2, sz - 4, sz - 4);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(x + 3, y + 3, sz - 10, 4);
        }
      }
      break;
    }
    case 'camo': {
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 0, W, H);
      const patches: [number, number, number, number, number, string][] = [
        [60, 60, 66, 36, 0.3, '#365314'], [180, 120, 84, 44, -0.2, '#a3e635'],
        [320, 52, 76, 40, 0.25, '#1a2e05'], [420, 164, 88, 48, -0.15, '#365314'],
        [90, 192, 70, 36, 0.4, '#84cc16'], [280, 176, 72, 40, -0.3, '#1a2e05'],
        [460, 56, 62, 34, 0.1, '#65a30d'], [140, 46, 54, 28, -0.25, '#1a2e05'],
      ];
      for (const [x, y, rx, ry, rot, col] of patches) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'zebra': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111827';
      for (let x = -48; x < W + 48; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 22, 0);
        ctx.quadraticCurveTo(x + 48, H * 0.35, x + 52, H / 2);
        ctx.quadraticCurveTo(x + 42, H * 0.72, x + 18, H);
        ctx.lineTo(x - 4, H);
        ctx.quadraticCurveTo(x + 22, H * 0.72, x + 30, H / 2);
        ctx.quadraticCurveTo(x + 24, H * 0.35, x, 0);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'tiger': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#fb923c');
      g.addColorStop(0.5, '#f97316');
      g.addColorStop(1, '#ea580c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#18181b';
      for (let x = 0; x < W; x += 52) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 18, 0);
        ctx.quadraticCurveTo(x + 34, H * 0.45, x + 12, H);
        ctx.lineTo(x - 6, H);
        ctx.quadraticCurveTo(x + 16, H * 0.45, x, 0);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'checker': {
      const sz = 32;
      for (let y = 0; y < H; y += sz) {
        for (let x = 0; x < W; x += sz) {
          ctx.fillStyle = ((x / sz + y / sz) % 2 === 0) ? '#ffffff' : '#18181b';
          ctx.fillRect(x, y, sz, sz);
        }
      }
      drawShadedDimples(ctx, W, H, 0.08);
      break;
    }
    case 'neon': {
      ctx.fillStyle = '#070b18';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 5;
      for (let x = 0; x < W; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y < H; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      for (let y = 64; y < H; y += 64) {
        for (let x = 0; x < W; x += 64) {
          ctx.fillStyle = (x + y) % 128 === 0 ? '#f472b6' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'crystal': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#f0f9ff');
      g.addColorStop(0.35, '#7dd3fc');
      g.addColorStop(0.7, '#0ea5e9');
      g.addColorStop(1, '#0369a1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Faceted gem polygons
      for (let x = 0; x < W; x += 64) {
        ctx.fillStyle = (x / 64) % 2 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(2, 132, 199, 0.2)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 64, H / 2);
        ctx.lineTo(x, H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      for (let x = 0; x < W; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 64, H);
        ctx.moveTo(x + 64, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      break;
    }
    case 'sushi': {
      // Textured dark nori wrap
      ctx.fillStyle = '#052e16';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = 'rgba(22, 101, 52, 0.35)';
        ctx.fillRect((i * 83) % W, (i * 37) % H, 6, 3);
      }
      // Rice band with individual grain texture
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 44, W, H - 88);
      for (let i = 0; i < 450; i++) {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
        ctx.beginPath();
        ctx.ellipse((i * 53) % W, 50 + ((i * 29) % (H - 100)), 5, 2.5, (i % 4) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Marbled salmon band
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(0, 88, W, H - 176);
      ctx.strokeStyle = 'rgba(255,237,213,0.65)';
      ctx.lineWidth = 3;
      for (let x = 0; x < W; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 88);
        ctx.lineTo(x + 24, H - 88);
        ctx.stroke();
      }
      // Fresh cucumber strip
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, 114, W, 26);
      break;
    }
    default: {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      drawShadedDimples(ctx, W, H, 0.12);
      break;
    }
  }

  const tex = finalizeTexture(canvas, true);
  skinTextureCache.set(skinId, tex);
  return tex;
}

function bumpKindForSkin(skinId: string): { kind: BumpKind; scale: number } | null {
  switch (skinId) {
    case 'classic':
    case 'gold':
    case 'rainbow':
    case 'checker':
      return { kind: 'dimples', scale: 0.012 };
    case 'basketball':
      return { kind: 'basketball', scale: 0.018 };
    case 'soccer':
      return { kind: 'soccer', scale: 0.015 };
    case 'tennis':
      return { kind: 'felt', scale: 0.016 };
    case 'lava':
      return { kind: 'lava', scale: 0.024 };
    case 'disco':
      return { kind: 'disco', scale: 0.018 };
    case 'crystal':
      return { kind: 'crystal', scale: 0.015 };
    case 'donut':
      return { kind: 'donut', scale: 0.016 };
    case 'neon':
      return { kind: 'neon', scale: 0.014 };
    default:
      return null;
  }
}

/**
 * Retorna um MeshPhysicalMaterial PBR cacheado para a combinação skin + cor escolhida.
 */
export function getBallSkinMaterial(rawSkin: string | undefined, seatColor: number): THREE.MeshPhysicalMaterial {
  const cos = parseBallCosmetics(rawSkin);
  const meta = SKIN_MAP.get(cos.skin);
  const tintHex = meta?.tintable ? resolveAccentHex(cos.color, seatColor) : 0xffffff;
  const key = `${cos.skin}:${tintHex}`;
  const cached = skinMaterialCache.get(key);
  if (cached) return cached;

  const map = buildSkinTexture(cos.skin);
  const bumpSpec = bumpKindForSkin(cos.skin);
  const bumpMap = bumpSpec ? buildBumpTexture(bumpSpec.kind) : null;
  const emissiveMap = buildEmissiveTexture(cos.skin);

  const isGlossy =
    cos.skin === 'classic' ||
    cos.skin === 'eightball' ||
    cos.skin === 'pokeball' ||
    cos.skin === 'bowling' ||
    cos.skin === 'eyeball' ||
    cos.skin === 'crystal' ||
    cos.skin === 'rainbow' ||
    cos.skin === 'donut' ||
    cos.skin === 'watermelon' ||
    cos.skin === 'smiley' ||
    cos.skin === 'checker';

  const isMetallic = cos.skin === 'gold' || cos.skin === 'disco';
  const isFuzzy = cos.skin === 'tennis';

  const mat = new THREE.MeshPhysicalMaterial({
    color: tintHex,
    map: map ?? undefined,
    bumpMap: bumpMap ?? undefined,
    bumpScale: bumpSpec?.scale ?? 0,
    roughness: isMetallic
      ? 0.14
      : cos.skin === 'crystal' || cos.skin === 'eightball' || cos.skin === 'bowling' || cos.skin === 'eyeball'
        ? 0.14
        : isFuzzy
          ? 0.88
          : cos.skin === 'basketball' || cos.skin === 'camo'
            ? 0.62
            : 0.28,
    metalness: isMetallic
      ? 0.88
      : cos.skin === 'crystal'
        ? 0.35
        : cos.skin === 'neon' || cos.skin === 'galaxy'
          ? 0.22
          : 0.05,
    clearcoat: isGlossy ? 0.85 : isMetallic ? 0.45 : cos.skin === 'earth' ? 0.35 : 0,
    clearcoatRoughness: cos.skin === 'eightball' || cos.skin === 'eyeball' || cos.skin === 'crystal' ? 0.06 : 0.14,
    sheen: isFuzzy ? 0.85 : 0,
    sheenRoughness: isFuzzy ? 0.75 : 0.5,
    sheenColor: isFuzzy ? new THREE.Color(0xd9f99d) : undefined,
    emissive: emissiveMap ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: emissiveMap ?? undefined,
    emissiveIntensity: cos.skin === 'lava' ? 1.35 : cos.skin === 'neon' ? 1.25 : cos.skin === 'galaxy' ? 0.85 : 0,
  });

  skinMaterialCache.set(key, mat);
  return mat;
}
