import * as THREE from 'three';

export interface BallSkinMeta {
  id: string;
  emoji: string;
  /** Nome padrão em PT-BR (fallback se não houver tradução específica). */
  label: string;
  /** Fundo CSS radial/conic para preview esférico no seletor de skins. */
  previewBg: string;
  /** Selo/detalhe opcional centralizado no preview CSS. */
  previewBadge?: string;
}

export const BALL_SKINS: readonly BallSkinMeta[] = [
  {
    id: 'classic',
    emoji: '⛳',
    label: 'Clássica',
    previewBg: 'radial-gradient(circle at 32% 28%, #ffffff 0%, #e5e7eb 60%, #9ca3af 100%)',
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
    id: 'earth',
    emoji: '🌍',
    label: 'Planeta',
    previewBg: 'radial-gradient(circle at 32% 28%, #60a5fa 0%, #2563eb 55%, #1e3a8a 100%)',
  },
  {
    id: 'pokeball',
    emoji: '🔴',
    label: 'Cápsula',
    previewBg: 'linear-gradient(180deg, #ef4444 0%, #dc2626 45%, #111827 46%, #111827 54%, #f8fafc 55%, #e2e8f0 100%)',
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
] as const;

const VALID_SKIN_IDS = new Set(BALL_SKINS.map((s) => s.id));

export function normalizeSkinId(skinId: string | undefined): string {
  if (!skinId || !VALID_SKIN_IDS.has(skinId)) return 'classic';
  return skinId;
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
      // Calotas polares + nuvens leves
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillRect(0, 0, W, 11);
      ctx.fillRect(0, H - 11, W, 11);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(92, 46, 26, 6, 0.1, 0, Math.PI * 2);
      ctx.ellipse(190, 68, 30, 7, -0.1, 0, Math.PI * 2);
      ctx.fill();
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
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, H / 2, 6, 0, Math.PI * 2);
        ctx.stroke();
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
        for (let y = 0; y <= H; y += 16) {
          ctx.lineTo(x + (y % 32 === 0 ? 4 : -2), y);
        }
        for (let y = H; y >= 0; y -= 16) {
          ctx.lineTo(x + 11 + (y % 32 === 0 ? 3 : -3), y);
        }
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
      // Nebulosa cyan
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.ellipse(90, 56, 65, 22, -0.35, 0, Math.PI * 2);
      ctx.ellipse(200, 74, 55, 18, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // Estrelas determinísticas
      for (let i = 0; i < 75; i++) {
        const sx = ((i * 73 + 19) % W);
        const sy = ((i * 41 + 11) % H);
        const r = i % 7 === 0 ? 2.1 : 1.1;
        ctx.fillStyle = i % 5 === 0 ? '#fde047' : '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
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
      // Veias incandescentes de magma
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
      // Massa dourada embaixo
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 0, W, H);
      // Cobertura rosa ondulada em cima
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H * 0.62);
      for (let x = W; x >= 0; x -= 16) {
        const y = H * 0.6 + Math.sin((x / W) * Math.PI * 10) * 10;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      // Granulados coloridos
      const sprinkleCols = ['#ffffff', '#fde047', '#38bdf8', '#4ade80', '#ef4444'];
      for (let i = 0; i < 42; i++) {
        const sx = (i * 59 + 13) % W;
        const sy = 12 + ((i * 29) % Math.floor(H * 0.44));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((i % 6) * 0.5);
        ctx.fillStyle = sprinkleCols[i % sprinkleCols.length]!;
        ctx.fillRect(-5, -2, 10, 4);
        ctx.restore();
      }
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
 * Retorna um MeshStandardMaterial cacheado para a skin escolhida.
 * Para `'classic'`, aplica a cor do assento (`seatColor`) sobre a textura de golfe.
 */
export function getBallSkinMaterial(skinId: string | undefined, seatColor: number): THREE.MeshStandardMaterial {
  const id = normalizeSkinId(skinId);
  const key = id === 'classic' ? `classic:${seatColor}` : id;
  const cached = skinMaterialCache.get(key);
  if (cached) return cached;

  const map = buildSkinTexture(id);
  const mat = new THREE.MeshStandardMaterial({
    color: id === 'classic' ? seatColor : 0xffffff,
    map: map ?? undefined,
    roughness: id === 'gold' ? 0.18 : id === 'eightball' || id === 'pokeball' ? 0.16 : 0.34,
    metalness: id === 'gold' ? 0.78 : id === 'galaxy' ? 0.25 : 0.08,
    emissive:
      id === 'lava'
        ? new THREE.Color(0x5a1800)
        : id === 'galaxy'
          ? new THREE.Color(0x160a2e)
          : new THREE.Color(0x000000),
    emissiveIntensity: id === 'lava' ? 0.7 : id === 'galaxy' ? 0.4 : 0,
  });
  skinMaterialCache.set(key, mat);
  return mat;
}
