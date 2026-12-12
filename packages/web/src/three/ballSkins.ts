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
  return out.lerp(new THREE.Color(palette[i1]!), frac);
}

const skinTextureCache = new Map<string, THREE.CanvasTexture>();
const skinMaterialCache = new Map<string, THREE.MeshStandardMaterial>();

function makeCanvas(w = 256, h = 128): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawDimples(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.08): void {
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  for (let y = 8; y < h; y += 14) {
    const off = ((y / 14) % 2) * 7;
    for (let x = 6; x < w; x += 14) {
      ctx.beginPath();
      ctx.arc((x + off) % w, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function buildSkinTexture(skinId: string): THREE.CanvasTexture | null {
  const cached = skinTextureCache.get(skinId);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const W = 256;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);

  switch (skinId) {
    case 'classic': {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      drawDimples(ctx, W, H, 0.11);
      break;
    }
    case 'soccer': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      const centers: [number, number][] = [
        [32, 32], [96, 32], [160, 32], [224, 32],
        [64, 64], [128, 64], [192, 64], [0, 64], [256, 64],
        [32, 96], [96, 96], [160, 96], [224, 96],
      ];
      ctx.fillStyle = '#111827';
      for (const [cx, cy] of centers) {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(a) * 14;
          const py = cy + Math.sin(a) * 14;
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
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, 0, W, H);
      drawDimples(ctx, W, H, 0.14);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.moveTo(W * 0.25, 0);
      ctx.lineTo(W * 0.25, H);
      ctx.moveTo(W * 0.75, 0);
      ctx.lineTo(W * 0.75, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, H / 2, 42, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W, H / 2, 42, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 42, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'eightball': {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('8', cx, H / 2 + 2);
      }
      break;
    }
    case 'tennis': {
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(0, 0, W, H);
      drawDimples(ctx, W, H, 0.06);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = H / 2 + Math.sin((x / W) * Math.PI * 4) * 28;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case 'bowling': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#c4b5fd');
      g.addColorStop(0.5, '#9333ea');
      g.addColorStop(1, '#581c87');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // 3 furos de boliche
      ctx.fillStyle = '#09090b';
      for (const [fx, fy, r] of [[68, 52, 7], [84, 52, 7], [76, 70, 9]] as const) {
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'earth': {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#1d4ed8');
      grad.addColorStop(0.5, '#2563eb');
      grad.addColorStop(1, '#1e40af');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#22c55e';
      const blobs: [number, number, number, number][] = [
        [45, 42, 28, 16], [62, 68, 22, 20], [135, 38, 36, 18],
        [152, 74, 24, 18], [210, 52, 28, 22], [225, 88, 18, 12],
      ];
      for (const [x, y, rx, ry] of blobs) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillRect(0, 0, W, 11);
      ctx.fillRect(0, H - 11, W, 11);
      break;
    }
    case 'pokeball': {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(0, 0, W, H / 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, H / 2, W, H / 2);
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, H / 2 - 7, W, 14);
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'watermelon': {
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#14532d';
      for (let x = 0; x < W; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= H; y += 16) ctx.lineTo(x + (y % 32 === 0 ? 4 : -2), y);
        for (let y = H; y >= 0; y -= 16) ctx.lineTo(x + 11 + (y % 32 === 0 ? 3 : -3), y);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'galaxy': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(0.35, '#4c1d95');
      g.addColorStop(0.65, '#db2777');
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.ellipse(90, 56, 65, 22, -0.35, 0, Math.PI * 2);
      ctx.ellipse(200, 74, 55, 18, 0.3, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 75; i++) {
        const sx = (i * 73 + 19) % W;
        const sy = (i * 41 + 11) % H;
        ctx.fillStyle = i % 5 === 0 ? '#fde047' : '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, i % 7 === 0 ? 2.1 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'gold': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#ca8a04');
      g.addColorStop(0.3, '#fef08a');
      g.addColorStop(0.55, '#eab308');
      g.addColorStop(0.8, '#fde047');
      g.addColorStop(1, '#a16207');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawDimples(ctx, W, H, 0.08);
      break;
    }
    case 'lava': {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#ff5722';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const x0 = i * 44;
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0 + 18, 36);
        ctx.lineTo(x0 - 8, 78);
        ctx.lineTo(x0 + 14, H);
      }
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      break;
    }
    case 'rainbow': {
      const stripes = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#6366f1', '#ec4899'];
      const band = H / stripes.length;
      stripes.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * band, W, band + 1);
      });
      break;
    }
    case 'donut': {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H * 0.62);
      for (let x = W; x >= 0; x -= 16) {
        ctx.lineTo(x, H * 0.6 + Math.sin((x / W) * Math.PI * 10) * 10);
      }
      ctx.closePath();
      ctx.fill();
      const sprinkleCols = ['#ffffff', '#fde047', '#38bdf8', '#4ade80', '#ef4444'];
      for (let i = 0; i < 42; i++) {
        ctx.save();
        ctx.translate((i * 59 + 13) % W, 12 + ((i * 29) % Math.floor(H * 0.44)));
        ctx.rotate((i % 6) * 0.5);
        ctx.fillStyle = sprinkleCols[i % sprinkleCols.length]!;
        ctx.fillRect(-5, -2, 10, 4);
        ctx.restore();
      }
      break;
    }
    case 'eyeball': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(239,68,68,0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 34, 0);
        ctx.lineTo(i * 34 + 12, 34);
        ctx.stroke();
      }
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(cx, H / 2, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 5, H / 2 - 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'smiley': {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, W, H);
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(cx - 12, H / 2 - 10, 5.5, 0, Math.PI * 2);
        ctx.arc(cx + 12, H / 2 - 10, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, H / 2 + 2, 17, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      break;
    }
    case 'disco': {
      const sz = 16;
      for (let y = 0; y < H; y += sz) {
        for (let x = 0; x < W; x += sz) {
          const shade = ((x / sz + y / sz) % 3 === 0 ? '#ffffff' : (x / sz) % 2 === 0 ? '#cbd5e1' : '#94a3b8');
          ctx.fillStyle = shade;
          ctx.fillRect(x, y, sz - 1.5, sz - 1.5);
        }
      }
      break;
    }
    case 'camo': {
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 0, W, H);
      const patches: [number, number, number, number, string][] = [
        [30, 30, 32, 18, '#365314'], [90, 60, 42, 22, '#a3e635'],
        [160, 26, 38, 20, '#1a2e05'], [210, 82, 44, 24, '#365314'],
        [45, 96, 35, 18, '#84cc16'], [140, 88, 36, 20, '#1a2e05'],
      ];
      for (const [x, y, rx, ry, col] of patches) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'zebra': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#111827';
      for (let x = -32; x < W + 32; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 12, 0);
        ctx.lineTo(x + 28, H / 2);
        ctx.lineTo(x + 10, H);
        ctx.lineTo(x - 2, H);
        ctx.lineTo(x + 16, H / 2);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'tiger': {
      ctx.fillStyle = '#f97316';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#18181b';
      for (let x = 0; x < W; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 10, 0);
        ctx.lineTo(x + 18, H * 0.55);
        ctx.lineTo(x + 6, H);
        ctx.lineTo(x - 4, H);
        ctx.lineTo(x + 8, H * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'checker': {
      const sz = 16;
      for (let y = 0; y < H; y += sz) {
        for (let x = 0; x < W; x += sz) {
          ctx.fillStyle = ((x / sz + y / sz) % 2 === 0) ? '#ffffff' : '#18181b';
          ctx.fillRect(x, y, sz, sz);
        }
      }
      break;
    }
    case 'neon': {
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 3;
      for (let x = 0; x < W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y < H; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      break;
    }
    case 'crystal': {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#e0f2fe');
      g.addColorStop(0.5, '#38bdf8');
      g.addColorStop(1, '#0284c7');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      for (let x = 0; x < W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 32, H);
        ctx.moveTo(x + 32, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      break;
    }
    case 'sushi': {
      ctx.fillStyle = '#052e16';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 22, W, H - 44);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(0, 44, W, H - 88);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, 56, W, 14);
      break;
    }
    default: {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      drawDimples(ctx, W, H, 0.1);
      break;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  skinTextureCache.set(skinId, tex);
  return tex;
}

/**
 * Retorna um MeshStandardMaterial cacheado para a combinação skin + cor escolhida.
 */
export function getBallSkinMaterial(rawSkin: string | undefined, seatColor: number): THREE.MeshStandardMaterial {
  const cos = parseBallCosmetics(rawSkin);
  const meta = SKIN_MAP.get(cos.skin);
  const tintHex = meta?.tintable ? resolveAccentHex(cos.color, seatColor) : 0xffffff;
  const key = `${cos.skin}:${tintHex}`;
  const cached = skinMaterialCache.get(key);
  if (cached) return cached;

  const map = buildSkinTexture(cos.skin);
  const mat = new THREE.MeshStandardMaterial({
    color: tintHex,
    map: map ?? undefined,
    roughness:
      cos.skin === 'gold' || cos.skin === 'disco' || cos.skin === 'crystal'
        ? 0.16
        : cos.skin === 'eightball' || cos.skin === 'pokeball' || cos.skin === 'bowling'
          ? 0.18
          : 0.34,
    metalness:
      cos.skin === 'gold' || cos.skin === 'disco'
        ? 0.82
        : cos.skin === 'crystal'
          ? 0.45
          : cos.skin === 'galaxy' || cos.skin === 'neon'
            ? 0.25
            : 0.08,
    emissive:
      cos.skin === 'lava'
        ? new THREE.Color(0x5a1800)
        : cos.skin === 'neon'
          ? new THREE.Color(0x004d45)
          : cos.skin === 'galaxy'
            ? new THREE.Color(0x160a2e)
            : new THREE.Color(0x000000),
    emissiveIntensity: cos.skin === 'lava' ? 0.75 : cos.skin === 'neon' ? 0.7 : cos.skin === 'galaxy' ? 0.4 : 0,
  });
  skinMaterialCache.set(key, mat);
  return mat;
}

/**
 * Constrói o chapéu / acessório 3D low-poly que acompanha o topo da bola sem girar de ponta-cabeça.
 */
export function buildBallHat(hatId: string, accentHex: number): THREE.Group | null {
  if (!hatId || hatId === 'none') return null;
  const g = new THREE.Group();
  const std = (opts: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.12, ...opts });

  switch (hatId) {
    case 'crown': {
      const goldMat = std({ color: 0xfacc15, metalness: 0.75, roughness: 0.2, emissive: 0x3b2a00 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.14, 12), goldMat);
      base.position.y = 0.07;
      g.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 5), goldMat);
        spike.position.set(Math.cos(a) * 0.18, 0.19, Math.sin(a) * 0.18);
        g.add(spike);
        const gem = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 8, 6),
          std({ color: i % 2 === 0 ? 0xff2e63 : 0x38bdf8, emissive: i % 2 === 0 ? 0x660018 : 0x003344 }),
        );
        gem.position.set(Math.cos(a) * 0.21, 0.08, Math.sin(a) * 0.21);
        g.add(gem);
      }
      break;
    }
    case 'tophat': {
      const black = std({ color: 0x18181b, roughness: 0.65 });
      const ribbon = std({ color: 0xe11d48, roughness: 0.4 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 18), black);
      brim.position.y = 0.02;
      g.add(brim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.07, 16), ribbon);
      band.position.y = 0.075;
      g.add(band);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.34, 16), black);
      crown.position.y = 0.21;
      g.add(crown);
      break;
    }
    case 'cap': {
      const capMat = std({ color: accentHex === 0xffffff ? 0x2563eb : accentHex, roughness: 0.55 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
      dome.position.y = -0.02;
      g.add(dome);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.24), capMat);
      visor.position.set(0, 0.01, 0.2);
      g.add(visor);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), std({ color: 0xffffff }));
      btn.position.y = 0.22;
      g.add(btn);
      break;
    }
    case 'party': {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.44, 14),
        std({ color: 0xec4899, roughness: 0.45 }),
      );
      cone.position.y = 0.22;
      g.add(cone);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.03, 8, 18),
        std({ color: 0xfacc15 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      g.add(ring);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), std({ color: 0x38bdf8 }));
      pom.position.y = 0.45;
      g.add(pom);
      break;
    }
    case 'halo': {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.042, 10, 28),
        std({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9, roughness: 0.15 }),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.22;
      g.add(halo);
      break;
    }
    case 'horns': {
      const hornMat = std({ color: 0xdc2626, emissive: 0x450a0a, roughness: 0.35 });
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 10), hornMat);
        horn.position.set(side * 0.17, 0.11, 0);
        horn.rotation.z = -side * 0.45;
        g.add(horn);
      }
      break;
    }
    case 'propeller': {
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        std({ color: 0x3b82f6 }),
      );
      beanie.position.y = -0.02;
      g.add(beanie);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), std({ color: 0xfacc15 }));
      pin.position.y = 0.24;
      g.add(pin);
      const prop = new THREE.Group();
      prop.position.y = 0.3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.08), std({ color: 0xef4444 }));
      prop.add(blade);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), std({ color: 0xfacc15 }));
      prop.add(hub);
      g.add(prop);
      g.userData.propeller = prop;
      break;
    }
    case 'cowboy': {
      const leather = std({ color: 0x92400e, roughness: 0.78 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.04, 18), leather);
      brim.scale.z = 1.18;
      brim.position.y = 0.02;
      g.add(brim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.06, 14), std({ color: 0xfacc15 }));
      band.position.y = 0.07;
      g.add(band);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 14), leather);
      crown.position.y = 0.17;
      g.add(crown);
      break;
    }
    case 'viking': {
      const iron = std({ color: 0x64748b, metalness: 0.75, roughness: 0.3 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), iron);
      dome.position.y = -0.03;
      g.add(dome);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.03, 8, 20), std({ color: 0xca8a04, metalness: 0.7 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.0;
      g.add(rim);
      const ivory = std({ color: 0xfef3c7, roughness: 0.4 });
      for (const side of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.32, 10), ivory);
        h.position.set(side * 0.27, 0.16, 0);
        h.rotation.z = -side * 0.75;
        g.add(h);
      }
      break;
    }
    case 'chicken': {
      // Galinha 3D fofinha em cima da bola (corpo branco, crista vermelha, bico laranja e asinhas!)
      const white = std({ color: 0xffffff, roughness: 0.55 });
      const red = std({ color: 0xef4444, roughness: 0.45 });
      const orange = std({ color: 0xf97316, roughness: 0.4 });
      const black = std({ color: 0x09090b, roughness: 0.2 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), white);
      body.scale.set(0.95, 0.85, 1.25);
      body.position.set(0, 0.11, -0.02);
      g.add(body);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), white);
      head.position.set(0, 0.25, 0.11);
      g.add(head);

      // Crista vermelha (3 gomos)
      for (const [cz, cy, r] of [[0.14, 0.37, 0.042], [0.09, 0.38, 0.048], [0.04, 0.35, 0.038]] as const) {
        const comb = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), red);
        comb.position.set(0, cy, cz);
        g.add(comb);
      }

      // Bico laranja + papo vermelho
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6), orange);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.24, 0.26);
      g.add(beak);

      const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), red);
      wattle.position.set(0, 0.19, 0.21);
      g.add(wattle);

      // Olhinhos pretos
      for (const sx of [-0.07, 0.07]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), black);
        eye.position.set(sx, 0.27, 0.2);
        g.add(eye);
      }

      // Asinhas + rabinho
      for (const sx of [-0.17, 0.17]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), white);
        wing.scale.set(0.45, 0.75, 1.2);
        wing.position.set(sx, 0.12, -0.02);
        g.add(wing);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 6), white);
      tail.rotation.x = -0.65;
      tail.position.set(0, 0.19, -0.22);
      g.add(tail);
      break;
    }
    case 'claudecode': {
      // Mascote pixelado icônico do Claude Code ("Clawd" coral/terracota) sentado na bola!
      const coral = std({ color: 0xd97757, roughness: 0.42, metalness: 0.05 });
      const dark = std({ color: 0x18181b, roughness: 0.25 });

      // Corpo retangular pixelado
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.17), coral);
      body.position.set(0, 0.17, 0);
      g.add(body);

      // Braços laterais pixelados
      for (const sx of [-0.2, 0.2]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.11), coral);
        arm.position.set(sx, 0.17, 0);
        g.add(arm);
      }

      // 4 perninhas pixeladas apoiadas na bola
      for (const sx of [-0.11, -0.04, 0.04, 0.11]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.08), coral);
        leg.position.set(sx, 0.04, 0);
        g.add(leg);
      }

      // Olhos pixelados pretos (frente e verso para ficar reconhecível de qualquer ângulo!)
      for (const sz of [0.088, -0.088]) {
        for (const sx of [-0.075, 0.075]) {
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.052, 0.014), dark);
          eye.position.set(sx, 0.19, sz);
          g.add(eye);
        }
      }
      break;
    }
    case 'wizard': {
      const indigo = std({ color: 0x312e81, roughness: 0.55 });
      const gold = std({ color: 0xfacc15, metalness: 0.7, emissive: 0x422006 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.035, 18), indigo);
      brim.position.y = 0.02;
      g.add(brim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.07, 14), gold);
      band.position.y = 0.07;
      g.add(band);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.52, 14), indigo);
      cone.position.set(0, 0.32, -0.03);
      cone.rotation.x = -0.18;
      g.add(cone);
      break;
    }
    case 'chef': {
      const white = std({ color: 0xffffff, roughness: 0.6 });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.16, 16), white);
      band.position.y = 0.08;
      g.add(band);
      for (const [px, py, pz, r] of [
        [0, 0.25, 0, 0.16],
        [0.12, 0.22, 0.08, 0.12],
        [-0.12, 0.22, 0.08, 0.12],
        [0.12, 0.22, -0.08, 0.12],
        [-0.12, 0.22, -0.08, 0.12],
      ] as const) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), white);
        puff.position.set(px, py, pz);
        g.add(puff);
      }
      break;
    }
    case 'pirate': {
      const black = std({ color: 0x18181b, roughness: 0.65 });
      const gold = std({ color: 0xfacc15, metalness: 0.7 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.18), black);
      body.position.y = 0.13;
      g.add(body);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.2), gold);
      trim.position.y = 0.24;
      g.add(trim);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), std({ color: 0xffffff }));
      skull.position.set(0, 0.14, 0.095);
      g.add(skull);
      break;
    }
    case 'santa': {
      const red = std({ color: 0xdc2626, roughness: 0.6 });
      const white = std({ color: 0xffffff, roughness: 0.8 });
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 10, 20), white);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.04;
      g.add(trim);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 14), red);
      cone.position.set(0, 0.24, -0.06);
      cone.rotation.x = -0.35;
      g.add(cone);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), white);
      pom.position.set(0, 0.4, -0.18);
      g.add(pom);
      break;
    }
    case 'sombrero': {
      const straw = std({ color: 0xfbbf24, roughness: 0.75 });
      const red = std({ color: 0xef4444 });
      const green = std({ color: 0x22c55e });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.05, 22), straw);
      brim.position.y = 0.03;
      g.add(brim);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 8, 24), red);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.045;
      g.add(rim);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.07, 16), green);
      band.position.y = 0.08;
      g.add(band);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.28, 16), straw);
      crown.position.y = 0.22;
      g.add(crown);
      break;
    }
    case 'headphones': {
      const dark = std({ color: 0x1e293b, roughness: 0.35, metalness: 0.5 });
      const neon = std({ color: 0x00f5d4, emissive: 0x00c2a8, emissiveIntensity: 0.85 });
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.038, 10, 22, Math.PI), dark);
      arc.position.y = -0.14;
      g.add(arc);
      for (const sx of [-0.28, 0.28]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), dark);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx, -0.14, 0);
        g.add(cup);
        const led = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 16), neon);
        led.rotation.y = Math.PI / 2;
        led.position.set(sx + (sx > 0 ? 0.042 : -0.042), -0.14, 0);
        g.add(led);
      }
      break;
    }
    case 'cat': {
      const fur = std({ color: 0x18181b, roughness: 0.65 });
      const pink = std({ color: 0xf472b6, roughness: 0.5 });
      for (const sx of [-0.15, 0.15]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 4), fur);
        ear.position.set(sx, 0.1, 0);
        ear.rotation.z = -sx * 1.4;
        g.add(ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), pink);
        inner.position.set(sx, 0.09, 0.035);
        inner.rotation.z = -sx * 1.4;
        g.add(inner);
      }
      break;
    }
    case 'bunny': {
      const white = std({ color: 0xffffff, roughness: 0.65 });
      const pink = std({ color: 0xf9a8d4, roughness: 0.5 });
      for (const sx of [-0.11, 0.11]) {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 6, 10), white);
        ear.position.set(sx, 0.18, 0);
        ear.rotation.z = -sx * 1.1;
        g.add(ear);
        const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 4, 8), pink);
        inner.position.set(sx, 0.18, 0.032);
        inner.rotation.z = -sx * 1.1;
        g.add(inner);
      }
      break;
    }
    case 'frog': {
      const green = std({ color: 0x22c55e, roughness: 0.55 });
      const white = std({ color: 0xffffff });
      const black = std({ color: 0x09090b });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), green);
      cap.position.y = -0.02;
      g.add(cap);
      for (const sx of [-0.13, 0.13]) {
        const bump = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), green);
        bump.position.set(sx, 0.22, 0.04);
        g.add(bump);
        const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), white);
        eyeW.position.set(sx, 0.23, 0.1);
        g.add(eyeW);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), black);
        pupil.position.set(sx, 0.23, 0.145);
        g.add(pupil);
      }
      break;
    }
    case 'astronaut': {
      const white = std({ color: 0xf8fafc, roughness: 0.22, metalness: 0.2 });
      const goldVisor = std({ color: 0xf59e0b, roughness: 0.08, metalness: 0.9, emissive: 0x451a03 });
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), white);
      helmet.position.y = -0.06;
      g.add(helmet);
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), goldVisor);
      visor.scale.set(1.0, 0.65, 0.6);
      visor.position.set(0, 0.05, 0.16);
      g.add(visor);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), std({ color: 0x94a3b8 }));
      ant.position.set(0.22, 0.18, 0);
      g.add(ant);
      break;
    }
    case 'fire': {
      const red = std({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.85, roughness: 0.3 });
      const orange = std({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.9, roughness: 0.3 });
      const yellow = std({ color: 0xfde047, emissive: 0xca8a04, emissiveIntensity: 0.95, roughness: 0.25 });
      const center = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), yellow);
      center.position.y = 0.2;
      g.add(center);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28 + (i % 2) * 0.08, 7), i % 2 === 0 ? orange : red);
        fl.position.set(Math.cos(a) * 0.13, 0.14, Math.sin(a) * 0.13);
        fl.rotation.z = -Math.cos(a) * 0.25;
        fl.rotation.x = Math.sin(a) * 0.25;
        g.add(fl);
      }
      break;
    }
    case 'duck': {
      const yellow = std({ color: 0xfacc15, roughness: 0.32 });
      const orange = std({ color: 0xf97316, roughness: 0.35 });
      const black = std({ color: 0x09090b });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), yellow);
      body.scale.set(0.95, 0.82, 1.25);
      body.position.set(0, 0.1, -0.02);
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), yellow);
      head.position.set(0, 0.24, 0.1);
      g.add(head);
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.11), orange);
      bill.position.set(0, 0.22, 0.23);
      g.add(bill);
      for (const sx of [-0.065, 0.065]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), black);
        eye.position.set(sx, 0.27, 0.19);
        g.add(eye);
      }
      break;
    }
    default:
      return null;
  }
  return g;
}
