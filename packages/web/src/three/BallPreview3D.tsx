import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  buildBallHat,
  getBallSkinMaterial,
  parseBallCosmetics,
  resolveAccentHex,
  sampleTrailColor,
} from './ballSkins';
import { getPbrTextureSet } from './proceduralTextures';
import { buildStudioEnvMap } from './studioEnv';

interface BallPreview3DProps {
  rawSkin: string;
  seatColor?: number;
  className?: string;
}

const BALL_R = 0.26;
const TRAIL_POINTS = 26;

function disposeObject(obj: THREE.Object3D): void {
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

function makeSoftDotTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(24, 24, 2, 24, 24, 22);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Viewport 3D interativo (arraste para girar 360°) que renderiza a própria bolinha
 * com sua estampa PBR, cor, chapéu 3D animado e rastro em um estúdio de mini-golfe.
 */
export function BallPreview3D({ rawSkin, seatColor = 0xffffff, className = '' }: BallPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef<{
    ballMesh: THREE.Mesh;
    hatAnchor: THREE.Group;
    currentHat: THREE.Group | null;
    trailId: string;
    yaw: number;
    pitch: number;
    dragging: boolean;
    lastX: number;
    lastY: number;
  } | null>(null);

  // Inicializa o estúdio WebGL uma única vez enquanto o modal estiver aberto.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    const envRT = buildStudioEnvMap(renderer);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.95;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0, 0.42, 1.48);
    camera.lookAt(0, 0.14, 0);

    // Iluminação de estúdio 3 pontos (key quente, fill frio, rim recortado)
    const hemi = new THREE.HemisphereLight(0xe6f4ff, 0x2f5e39, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff6e5, 2.0);
    key.position.set(2.4, 3.6, 2.8);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rim.position.set(-2.6, 1.8, -2.0);
    scene.add(rim);

    // Pedestal de mini-golfe com grama PBR e aro metálico escovado
    const stageGroup = new THREE.Group();
    stageGroup.position.y = -BALL_R - 0.01;
    scene.add(stageGroup);

    const grassPbr = getPbrTextureSet('grassA', 2, 2);
    const turfMat = new THREE.MeshStandardMaterial({
      color: 0x5ed662,
      roughness: 0.96,
      metalness: 0,
      envMapIntensity: 0.25,
      ...(grassPbr
        ? {
            map: grassPbr.map,
            normalMap: grassPbr.normalMap,
            normalScale: new THREE.Vector2(0.28, 0.28),
            roughnessMap: grassPbr.roughnessMap,
          }
        : {}),
    });
    const turfDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 36), turfMat);
    turfDisc.position.y = -0.04;
    stageGroup.add(turfDisc);

    const trimMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 0.6,
    });
    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.475, 0.022, 12, 40), trimMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = -0.005;
    stageGroup.add(trimRing);

    const shadowTex = makeShadowTexture();
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshBasicMaterial({
        map: shadowTex ?? undefined,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.004;
    stageGroup.add(shadowMesh);

    // Grupo rotacionável (bola + chapéu)
    const pivot = new THREE.Group();
    pivot.position.y = 0.02;
    scene.add(pivot);

    const ballGeo = new THREE.SphereGeometry(BALL_R, 36, 28);
    const ballMesh = new THREE.Mesh(ballGeo, getBallSkinMaterial(rawSkin, seatColor));
    pivot.add(ballMesh);

    const hatAnchor = new THREE.Group();
    hatAnchor.position.y = BALL_R * 0.84;
    pivot.add(hatAnchor);

    // Rastro 3D luminoso orbitando suavemente atrás da bolinha
    const dotTex = makeSoftDotTexture();
    const trailGeo = new THREE.BufferGeometry();
    const trailPos = new Float32Array(TRAIL_POINTS * 3);
    const trailCol = new Float32Array(TRAIL_POINTS * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    const trailMat = new THREE.PointsMaterial({
      size: 0.13,
      map: dotTex ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      alphaTest: 0.03,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailPoints = new THREE.Points(trailGeo, trailMat);
    scene.add(trailPoints);

    const st = {
      ballMesh,
      hatAnchor,
      currentHat: null as THREE.Group | null,
      trailId: parseBallCosmetics(rawSkin).trail,
      yaw: 0.45,
      pitch: 0.14,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };
    stateRef.current = st;

    const resize = () => {
      const w = mount.clientWidth || 160;
      const h = mount.clientHeight || 160;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(mount);

    const onPointerDown = (e: PointerEvent) => {
      st.dragging = true;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!st.dragging) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      st.yaw += dx * 0.014;
      st.pitch = Math.max(-0.45, Math.min(0.65, st.pitch + dy * 0.01));
    };
    const onPointerUp = (e: PointerEvent) => {
      st.dragging = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    const clock = new THREE.Clock();
    const tmpColor = new THREE.Color();
    const trailFade = new Float32Array(TRAIL_POINTS);
    for (let i = 0; i < TRAIL_POINTS; i++) {
      trailFade[i] = Math.pow(i / (TRAIL_POINTS - 1), 0.85);
    }
    let prevElapsed = 0;
    let disposed = false;

    renderer.setAnimationLoop(() => {
      if (disposed || document.hidden) return;
      const t = clock.getElapsedTime();
      const dt = Math.min(0.05, Math.max(0.001, t - prevElapsed));
      prevElapsed = t;
      if (!st.dragging) {
        st.yaw += dt * 0.68;
      }
      pivot.rotation.y = st.yaw;
      pivot.rotation.x = st.pitch * 0.35;
      // Leve flutuação/respiração elegante
      const bob = Math.sin(t * 2.2) * 0.014;
      pivot.position.y = 0.03 + bob;
      const shadowScale = 1 - bob * 2.2;
      shadowMesh.scale.set(shadowScale, shadowScale, 1);

      // Anima acessórios dinâmicos do chapéu (hélice, auréola, chamas)
      if (st.currentHat) {
        const prop = st.currentHat.userData.propeller as THREE.Object3D | undefined;
        if (prop) prop.rotation.y = t * 14;
        const haloSparkles = st.currentHat.userData.haloSparkles as THREE.Object3D | undefined;
        if (haloSparkles) haloSparkles.rotation.y = t * 2.4;
        const flames = st.currentHat.userData.flames as THREE.Object3D[] | undefined;
        if (flames) {
          for (let idx = 0; idx < flames.length; idx++) {
            flames[idx]!.scale.y = 0.86 + Math.sin(t * 11 + idx * 1.9) * 0.22;
          }
        }
      }

      // Atualiza arco de partículas do rastro 3D atrás da bolinha
      const posAttr = trailGeo.attributes.position as THREE.BufferAttribute;
      const colAttr = trailGeo.attributes.color as THREE.BufferAttribute;
      const wobble = Math.sin(t * 1.4) * 0.1;
      for (let i = 0; i < TRAIL_POINTS; i++) {
        const u = i / (TRAIL_POINTS - 1);
        const invU = 1 - u;
        const angle = -Math.PI * 0.15 - invU * 2.35 + wobble;
        const radius = 0.38 + invU * 0.18;
        const tx = Math.cos(angle) * radius - 0.18 * invU;
        const ty = -0.08 + Math.sin(invU * Math.PI * 1.5 + t * 3.2) * 0.045;
        const tz = Math.sin(angle) * radius - 0.14;
        posAttr.setXYZ(i, tx, ty, tz);

        sampleTrailColor(st.trailId, u, t, tmpColor);
        const fade = trailFade[i]!;
        colAttr.setXYZ(i, tmpColor.r * fade, tmpColor.g * fade, tmpColor.b * fade);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      renderer.render(scene, camera);
    });

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      observer?.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      if (st.currentHat) {
        hatAnchor.remove(st.currentHat);
        disposeObject(st.currentHat);
        st.currentHat = null;
      }
      ballGeo.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      dotTex?.dispose();
      shadowTex?.dispose();
      turfDisc.geometry.dispose();
      turfMat.dispose();
      trimRing.geometry.dispose();
      trimMat.dispose();
      shadowMesh.geometry.dispose();
      (shadowMesh.material as THREE.Material).dispose();
      envRT.dispose();
      renderer.dispose();
      dom.remove();
      stateRef.current = null;
    };
  }, []);

  // Atualiza material da bolinha, chapéu 3D e rastro instantaneamente quando o jogador escolhe opções.
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;

    const cos = parseBallCosmetics(rawSkin);
    const accentHex = resolveAccentHex(cos.color, seatColor);
    st.ballMesh.material = getBallSkinMaterial(rawSkin, seatColor);
    st.trailId = cos.trail;

    if (st.currentHat) {
      st.hatAnchor.remove(st.currentHat);
      disposeObject(st.currentHat);
      st.currentHat = null;
    }
    if (cos.hat !== 'none') {
      const nextHat = buildBallHat(cos.hat, accentHex);
      if (nextHat) {
        st.hatAnchor.add(nextHat);
        st.currentHat = nextHat;
      }
    }
  }, [rawSkin, seatColor]);

  if (webglFailed) {
    return null;
  }

  return (
    <div
      ref={mountRef}
      className={`relative select-none cursor-grab active:cursor-grabbing ${className}`}
      title="Arraste para girar a bolinha em 360°"
    />
  );
}
