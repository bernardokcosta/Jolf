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
 * montado na bolinha, usando um único WebGLRenderer temporário que é descartado
 * logo após gerar o lote (0 KB de rede, 0 contextos WebGL presos na memória).
 */

const skinThumbCache = new Map<string, string>();
const hatThumbCache = new Map<string, string>();
let webglUnavailable = false;

function disposeGroup(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

function createOffscreenStudio(size: number) {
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
  return { renderer, scene, camera, envRT };
}

function destroyOffscreenStudio(studio: ReturnType<typeof createOffscreenStudio>): void {
  studio.envRT.dispose();
  studio.renderer.dispose();
  studio.renderer.forceContextLoss?.();
}

/**
 * Gera (e cacheia) miniaturas 3D reais para todas as 24 estampas de bolinha.
 */
export function generateSkinThumbnails(colorId: string, seatColor = 0xffffff): Record<string, string> {
  const result: Record<string, string> = {};
  if (webglUnavailable || typeof document === 'undefined') return result;

  const missing: string[] = [];
  for (const s of BALL_SKINS) {
    const key = `${s.id}:${s.tintable ? colorId : 'base'}:${s.tintable ? seatColor : 0}`;
    const hit = skinThumbCache.get(key);
    if (hit) result[s.id] = hit;
    else missing.push(s.id);
  }
  if (missing.length === 0) return result;

  let studio: ReturnType<typeof createOffscreenStudio>;
  try {
    studio = createOffscreenStudio(112);
  } catch {
    webglUnavailable = true;
    return result;
  }

  const { renderer, scene, camera } = studio;
  camera.position.set(0, 0.16, 1.12);
  camera.lookAt(0, 0, 0);

  const ballGeo = new THREE.SphereGeometry(0.27, 28, 22);
  const ball = new THREE.Mesh(ballGeo);
  ball.rotation.y = 0.45;
  scene.add(ball);

  for (const skinId of missing) {
    const meta = BALL_SKINS.find((s) => s.id === skinId);
    const raw = encodeBallCosmetics({
      skin: skinId,
      color: meta?.tintable ? colorId : 'auto',
      hat: 'none',
      trail: 'default',
    });
    ball.material = getBallSkinMaterial(raw, seatColor);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    const key = `${skinId}:${meta?.tintable ? colorId : 'base'}:${meta?.tintable ? seatColor : 0}`;
    skinThumbCache.set(key, url);
    result[skinId] = url;
  }

  scene.remove(ball);
  ballGeo.dispose();
  destroyOffscreenStudio(studio);
  return result;
}

/**
 * Gera (e cacheia) miniaturas 3D reais de cada um dos 24 chapéus montados na bolinha!
 */
export function generateHatThumbnails(
  skinId: string,
  colorId: string,
  seatColor = 0xffffff,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (webglUnavailable || typeof document === 'undefined') return result;

  const accentHex = resolveAccentHex(colorId, seatColor);
  const prefix = `${skinId}:${colorId}:${seatColor}`;

  const missing: string[] = [];
  for (const h of BALL_HATS) {
    const key = `${prefix}:${h.id}`;
    const hit = hatThumbCache.get(key);
    if (hit) result[h.id] = hit;
    else missing.push(h.id);
  }
  if (missing.length === 0) return result;

  let studio: ReturnType<typeof createOffscreenStudio>;
  try {
    studio = createOffscreenStudio(120);
  } catch {
    webglUnavailable = true;
    return result;
  }

  const { renderer, scene, camera } = studio;
  camera.position.set(0, 0.34, 1.48);
  camera.lookAt(0, 0.14, 0);

  const pivot = new THREE.Group();
  pivot.rotation.y = 0.42;
  scene.add(pivot);

  const ballGeo = new THREE.SphereGeometry(0.25, 24, 18);
  const raw = encodeBallCosmetics({ skin: skinId, color: colorId, hat: 'none', trail: 'default' });
  const ball = new THREE.Mesh(ballGeo, getBallSkinMaterial(raw, seatColor));
  pivot.add(ball);

  const hatAnchor = new THREE.Group();
  hatAnchor.position.y = 0.25 * 0.84;
  pivot.add(hatAnchor);

  for (const hatId of missing) {
    let hatObj: THREE.Group | null = null;
    if (hatId !== 'none') {
      hatObj = buildBallHat(hatId, accentHex);
      if (hatObj) hatAnchor.add(hatObj);
    }
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    hatThumbCache.set(`${prefix}:${hatId}`, url);
    result[hatId] = url;

    if (hatObj) {
      hatAnchor.remove(hatObj);
      disposeGroup(hatObj);
    }
  }

  scene.remove(pivot);
  ballGeo.dispose();
  destroyOffscreenStudio(studio);
  return result;
}
