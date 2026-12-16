import * as THREE from 'three';
import {
  BALL_HATS,
  BALL_SKINS,
  buildBallHat,
  encodeBallCosmetics,
  getBallSkinMaterial,
  resolveAccentHex,
} from './ballSkins';
import { buildStudioEnvMap } from './studioEnv';

/**
 * Renderiza miniaturas 3D reais (offscreen) de cada estampa e cada chapéu
 * montado na bolinha, usando um único WebGLRenderer reutilizado sob demanda
 * com descarte automático por inatividade e renderização fatiada por frame
 * (zero travamento da UI, 0 KB de rede, 0 contextos WebGL vazados).
 */

const skinThumbCache = new Map<string, string>();
const hatThumbCache = new Map<string, string>();
let webglUnavailable = false;
let webpSupported: boolean | null = null;

interface OffscreenStudio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  envRT: THREE.WebGLRenderTarget;
  size: number;
}

let sharedStudio: OffscreenStudio | null = null;
let idleDisposeTimer: number | null = null;
const STUDIO_IDLE_MS = 4500;
const FRAME_BUDGET_MS = 6;

function disposeGroup(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) mats.add(m);
    } else if (mat) {
      mats.add(mat);
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

function encodeCanvasThumb(canvas: HTMLCanvasElement): string {
  if (webpSupported === null) {
    try {
      const probe = canvas.toDataURL('image/webp', 0.88);
      webpSupported = probe.startsWith('data:image/webp');
      if (webpSupported) return probe;
    } catch {
      webpSupported = false;
    }
  }
  if (webpSupported) {
    return canvas.toDataURL('image/webp', 0.88);
  }
  return canvas.toDataURL('image/png');
}

function acquireStudio(size: number): OffscreenStudio | null {
  if (idleDisposeTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(idleDisposeTimer);
    idleDisposeTimer = null;
  }

  if (sharedStudio) {
    if (sharedStudio.size !== size) {
      sharedStudio.renderer.setSize(size, size, false);
      sharedStudio.size = size;
    }
    return sharedStudio;
  }

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setSize(size, size, false);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const envRT = buildStudioEnvMap(renderer);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.95;

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x334155, 0.85);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff8eb, 2.0);
    key.position.set(2.2, 3.2, 2.8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.9);
    rim.position.set(-2.5, 1.6, -2.0);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 15);
    sharedStudio = { renderer, scene, camera, envRT, size };
    return sharedStudio;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

function scheduleStudioIdleDispose(): void {
  if (typeof window === 'undefined') return;
  if (idleDisposeTimer !== null) {
    window.clearTimeout(idleDisposeTimer);
  }
  idleDisposeTimer = window.setTimeout(() => {
    idleDisposeTimer = null;
    if (!sharedStudio) return;
    sharedStudio.envRT.dispose();
    sharedStudio.renderer.dispose();
    sharedStudio = null;
  }, STUDIO_IDLE_MS);
}

/**
 * Gera miniaturas 3D das 24 estampas de forma progressiva (fatiada por frame)
 * para manter 60fps constantes ao abrir o modal ou trocar de cor.
 * Retorna uma função de cancelamento.
 */
export function generateSkinThumbnailsProgressive(
  colorId: string,
  onUpdate: (thumbs: Record<string, string>) => void,
  seatColor = 0xffffff,
): () => void {
  const result: Record<string, string> = {};
  if (webglUnavailable || typeof document === 'undefined') {
    onUpdate(result);
    return () => {};
  }

  const missing: string[] = [];
  for (const s of BALL_SKINS) {
    const key = `${s.id}:${s.tintable ? colorId : 'base'}:${s.tintable ? seatColor : 0}`;
    const hit = skinThumbCache.get(key);
    if (hit) result[s.id] = hit;
    else missing.push(s.id);
  }

  if (Object.keys(result).length > 0) {
    onUpdate({ ...result });
  }
  if (missing.length === 0) return () => {};

  let cancelled = false;
  let rafId = 0;
  let idx = 0;
  let ballGeo: THREE.SphereGeometry | null = null;
  let ball: THREE.Mesh | null = null;

  const cleanup = () => {
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    if (ball && sharedStudio) {
      sharedStudio.scene.remove(ball);
    }
    ballGeo?.dispose();
    ballGeo = null;
    ball = null;
    scheduleStudioIdleDispose();
  };

  const step = () => {
    if (cancelled) return;
    const studio = acquireStudio(112);
    if (!studio) {
      cleanup();
      return;
    }

    if (!ball) {
      studio.camera.position.set(0, 0.16, 1.12);
      studio.camera.lookAt(0, 0, 0);
      ballGeo = new THREE.SphereGeometry(0.27, 26, 20);
      ball = new THREE.Mesh(ballGeo);
      ball.rotation.y = 0.45;
      studio.scene.add(ball);
    }

    const start = performance.now();
    let rendered = 0;
    while (idx < missing.length) {
      const skinId = missing[idx++]!;
      const meta = BALL_SKINS.find((s) => s.id === skinId);
      const raw = encodeBallCosmetics({
        skin: skinId,
        color: meta?.tintable ? colorId : 'auto',
        hat: 'none',
        trail: 'default',
      });
      ball.material = getBallSkinMaterial(raw, seatColor);
      studio.renderer.render(studio.scene, studio.camera);
      const url = encodeCanvasThumb(studio.renderer.domElement);
      const key = `${skinId}:${meta?.tintable ? colorId : 'base'}:${meta?.tintable ? seatColor : 0}`;
      skinThumbCache.set(key, url);
      result[skinId] = url;
      rendered++;
      if (rendered >= 2 && performance.now() - start >= FRAME_BUDGET_MS) {
        break;
      }
    }

    if (!cancelled) {
      onUpdate({ ...result });
    }

    if (idx < missing.length && !cancelled) {
      rafId = window.requestAnimationFrame(step);
    } else {
      cleanup();
    }
  };

  rafId = window.requestAnimationFrame(step);
  return cleanup;
}

/**
 * Gera miniaturas 3D dos 24 chapéus de forma progressiva (fatiada por frame).
 * Usa bolinha clássica na cor do jogador para destacar a silhueta do chapéu e
 * evitar regerar todas as miniaturas ao trocar apenas a estampa.
 */
export function generateHatThumbnailsProgressive(
  colorId: string,
  onUpdate: (thumbs: Record<string, string>) => void,
  seatColor = 0xffffff,
): () => void {
  const result: Record<string, string> = {};
  if (webglUnavailable || typeof document === 'undefined') {
    onUpdate(result);
    return () => {};
  }

  const accentHex = resolveAccentHex(colorId, seatColor);
  const prefix = `${colorId}:${seatColor}`;

  const missing: string[] = [];
  for (const h of BALL_HATS) {
    const key = `${prefix}:${h.id}`;
    const hit = hatThumbCache.get(key);
    if (hit) result[h.id] = hit;
    else missing.push(h.id);
  }

  if (Object.keys(result).length > 0) {
    onUpdate({ ...result });
  }
  if (missing.length === 0) return () => {};

  let cancelled = false;
  let rafId = 0;
  let idx = 0;
  let pivot: THREE.Group | null = null;
  let hatAnchor: THREE.Group | null = null;
  let ballGeo: THREE.SphereGeometry | null = null;

  const cleanup = () => {
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    if (pivot && sharedStudio) {
      sharedStudio.scene.remove(pivot);
    }
    ballGeo?.dispose();
    ballGeo = null;
    pivot = null;
    hatAnchor = null;
    scheduleStudioIdleDispose();
  };

  const step = () => {
    if (cancelled) return;
    const studio = acquireStudio(120);
    if (!studio) {
      cleanup();
      return;
    }

    if (!pivot || !hatAnchor) {
      studio.camera.position.set(0, 0.34, 1.48);
      studio.camera.lookAt(0, 0.14, 0);
      pivot = new THREE.Group();
      pivot.rotation.y = 0.42;
      studio.scene.add(pivot);

      ballGeo = new THREE.SphereGeometry(0.25, 22, 16);
      const raw = encodeBallCosmetics({ skin: 'classic', color: colorId, hat: 'none', trail: 'default' });
      const ball = new THREE.Mesh(ballGeo, getBallSkinMaterial(raw, seatColor));
      pivot.add(ball);

      hatAnchor = new THREE.Group();
      hatAnchor.position.y = 0.25 * 0.84;
      pivot.add(hatAnchor);
    }

    const start = performance.now();
    let rendered = 0;
    while (idx < missing.length) {
      const hatId = missing[idx++]!;
      let hatObj: THREE.Group | null = null;
      if (hatId !== 'none') {
        hatObj = buildBallHat(hatId, accentHex);
        if (hatObj) hatAnchor.add(hatObj);
      }
      studio.renderer.render(studio.scene, studio.camera);
      const url = encodeCanvasThumb(studio.renderer.domElement);
      hatThumbCache.set(`${prefix}:${hatId}`, url);
      result[hatId] = url;

      if (hatObj) {
        hatAnchor.remove(hatObj);
        disposeGroup(hatObj);
      }
      rendered++;
      if (rendered >= 2 && performance.now() - start >= FRAME_BUDGET_MS) {
        break;
      }
    }

    if (!cancelled) {
      onUpdate({ ...result });
    }

    if (idx < missing.length && !cancelled) {
      rafId = window.requestAnimationFrame(step);
    } else {
      cleanup();
    }
  };

  rafId = window.requestAnimationFrame(step);
  return cleanup;
}

/** Compatibilidade síncrona (retorna cache atual imediatamente). */
export function generateSkinThumbnails(colorId: string, seatColor = 0xffffff): Record<string, string> {
  const result: Record<string, string> = {};
  for (const s of BALL_SKINS) {
    const key = `${s.id}:${s.tintable ? colorId : 'base'}:${s.tintable ? seatColor : 0}`;
    const hit = skinThumbCache.get(key);
    if (hit) result[s.id] = hit;
  }
  return result;
}

/** Compatibilidade síncrona (retorna cache atual imediatamente). */
export function generateHatThumbnails(
  _skinId: string,
  colorId: string,
  seatColor = 0xffffff,
): Record<string, string> {
  const result: Record<string, string> = {};
  const prefix = `${colorId}:${seatColor}`;
  for (const h of BALL_HATS) {
    const hit = hatThumbCache.get(`${prefix}:${h.id}`);
    if (hit) result[h.id] = hit;
  }
  return result;
}
