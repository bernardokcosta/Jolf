import {
  BALL_RADIUS,
  generateHole,
  heightAt,
  simulateShot,
  type Hole,
  type JulfSnapshot,
  type Point2,
} from '@julf/engine';
import * as THREE from 'three';
import { useEffect, useRef } from 'react';
import { useJulfStore } from '../stores/julfStore';
import { buildCourse, type CourseScene } from './buildCourse';

/**
 * Cena 3D do buraco + mira + animação das tacadas.
 * A rede não trafega frames: ao chegar um novo lastShot, re-simulamos a
 * tacada localmente (mesma engine determinística) e animamos a trajetória
 * ponto a ponto (60 pontos/s), inclusive ventiladores/varredor no relógio
 * da tacada. O servidor continua autoridade do resultado final.
 */

const SEAT_COLORS = [0xffffff, 0xff6b6b, 0x4da3ff, 0xffd84d, 0xb26bff, 0x3ddc97];
const SEAT_OFFSETS: [number, number][] = [
  [0, 0],
  [0.34, 0.22],
  [-0.34, 0.22],
  [0.34, -0.22],
  [-0.34, -0.22],
  [0, 0.42],
];
const MAX_PULL = 10;

interface AnimState {
  shotId: number;
  userId: string;
  trajectory: Point2[];
  outcome: string;
  startedAt: number;
}

interface Burst {
  sprite: THREE.Sprite;
  startedAt: number;
  ttlMs: number;
  fromScale: number;
  toScale: number;
}

export function GameCanvas() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const snapshot = useJulfStore((s) => s.snapshot);
  const lastShotId = snapshot?.lastShot?.id ?? null;
  const lastShotHole = snapshot?.lastShot?.holeIndex ?? null;

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    course: (CourseScene & { hole: Hole; key: string; holeIndex: number }) | null;
    /** Posições do último snapshot que bateu com o campo desenhado. */
    ballCache: Map<string, Point2>;
    balls: Map<string, THREE.Mesh>;
    preview: THREE.Points;
    previewVisible: boolean;
    anim: AnimState | null;
    handledShotId: number;
    aimDirty: boolean;
    aimAngle: number | undefined;
    dragging: boolean;
    bursts: Burst[];
    disposed: boolean;
    fitCourse: ((hole: Hole) => void) | null;
    skyTex: THREE.Texture | null;
  } | null>(null);

  const aimState = useRef<{ angleRad: number; power: number } | null>(null);

  // --- montar renderer uma vez --------------------------------------------
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fd4ff);
    new THREE.TextureLoader().load('./assets/sky/skybox_day.png', (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      scene.background = tex;
      if (threeRef.current) threeRef.current.skyTex = tex;
    });
    scene.fog = new THREE.Fog(0xcfe8ff, 70, 160);

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
    camera.position.set(14, 20, 18);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xd6ecff, 0x6a8f5a, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    scene.add(sun);
    scene.add(sun.target);

    const previewGeo = new THREE.BufferGeometry();
    previewGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(new Float32Array(3 * 160), 3),
    );
    const preview = new THREE.Points(
      previewGeo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.34,
        transparent: true,
        opacity: 0.95,
        depthTest: true,
      }),
    );
    preview.visible = false;
    preview.frustumCulled = false;
    scene.add(preview);

    const state: NonNullable<typeof threeRef.current> = {
      renderer,
      scene,
      camera,
      course: null,
      balls: new Map(),
      preview,
      previewVisible: false,
      anim: null,
      handledShotId: 0,
      aimDirty: false,
      aimAngle: undefined,
      dragging: false,
      bursts: [],
      disposed: false,
      fitCourse: null,
      ballCache: new Map(),
      skyTex: null,
    };
    threeRef.current = state;

    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const fitCourse = (hole: Hole) => {
      const cx = (hole.bounds.minX + hole.bounds.maxX) / 2;
      const cz = (hole.bounds.minZ + hole.bounds.maxZ) / 2;
      const bw = hole.bounds.maxX - hole.bounds.minX;
      const bd = hole.bounds.maxZ - hole.bounds.minZ;
      const dist = Math.max(bw, bd) * 1.3 + 8;
      const az = -0.65;
      const el = 0.92;
      camera.position.set(
        cx + Math.sin(az) * Math.cos(el) * dist,
        Math.sin(el) * dist,
        cz + Math.cos(az) * Math.cos(el) * dist,
      );
      camera.lookAt(cx, 0, cz);
      sun.position.set(cx + 16, 26, cz + 9);
      sun.target.position.set(cx, 0, cz);
      const ext = Math.max(bw, bd) / 2 + 7;
      const sc = sun.shadow.camera;
      sc.left = -ext;
      sc.right = ext;
      sc.top = ext;
      sc.bottom = -ext;
      sc.near = 1;
      sc.far = 80;
      sc.updateProjectionMatrix();
      scene.fog = new THREE.Fog(0xcfe8ff, dist * 2.2, dist * 4.5);
    };
    state.fitCourse = fitCourse;

    // Reconstrução dirigida pelo LOOP para o buraco mais recente do
    // snapshot (sem closures pendentes): só roda sem animação em curso,
    // então a última tacada anima no campo antigo e só então troca.
    const rebuildTo = (snapNow: JulfSnapshot) => {
      if (!snapNow.holeSeed) return;
      const key = `${snapNow.holeSeed}:${snapNow.holeIndex}`;
      if (state.course) {
        scene.remove(state.course.group);
        disposeGroup(state.course.group);
      }
      const hole = generateHole(snapNow.holeSeed, snapNow.holeIndex).hole;
      const built = buildCourse(hole);
      scene.add(built.group);
      state.course = { ...built, hole, key, holeIndex: snapNow.holeIndex };
      fitCourse(hole);
    };

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      if (state.disposed) return;
      const t = clock.getElapsedTime();
      const store = useJulfStore.getState();
      const snap = store.snapshot;
      const desiredKey = snap?.holeSeed ? `${snap.holeSeed}:${snap.holeIndex}` : null;
      if (desiredKey && snap && !state.anim && state.course?.key !== desiredKey) {
        rebuildTo(snap);
      }
      let course = state.course;
      if (course && desiredKey && course.key === desiredKey && snap) {
        for (const p of snap.players) {
          state.ballCache.set(p.userId, { ...p.ball });
        }
      }

      if (course) {
        for (const tex of course.waterTextures) {
          tex.offset.set((t * 0.015) % 1, (t * 0.011) % 1);
        }
        for (const blades of course.bladeGroups) {
          blades.rotation.y = t * 9;
        }
        if (course.flagGroup) {
          course.flagGroup.rotation.y = Math.sin(t * 1.7) * 0.18;
        }
        for (const ws of course.windStreaks) {
          const spanX = ws.rect.maxX - ws.rect.minX;
          const spanZ = ws.rect.maxZ - ws.rect.minZ;
          const len = Math.abs(ws.dir.x) * spanX + Math.abs(ws.dir.z) * spanZ;
          const u = ((t * 0.14 + ws.offset) % 1) * len;
          const cx = (ws.rect.minX + ws.rect.maxX) / 2;
          const cz = (ws.rect.minZ + ws.rect.maxZ) / 2;
          ws.mesh.position.set(cx + ws.dir.x * (u - len / 2), 0.5, cz + ws.dir.z * (u - len / 2));
        }
        const animT = state.anim ? (performance.now() - state.anim.startedAt) / 1000 : t;
        for (const sw of course.sweepers) {
          const angle = sw.sweeper.angle0 + sw.sweeper.angularSpeed * animT;
          sw.group.rotation.y = -angle;
        }
      }

      // Bolas: snapshot (repouso) ou trajetória da tacada em animação.
      if (snap) {
        let animPos: Point2 | null = null;
        let animUser: string | null = null;
        if (state.anim && course) {
          const traj = state.anim.trajectory;
          const elapsed = (performance.now() - state.anim.startedAt) / 1000;
          const idxFloat = elapsed * 60;
          if (idxFloat >= traj.length - 1) {
            const done = state.anim;
            state.anim = null;
            if (done.outcome === 'water') {
              spawnBurst(state, traj[traj.length - 1]!, 'sprites/splash.png', 2.2);
            } else if (done.outcome === 'holed') {
              spawnBurst(state, traj[traj.length - 1]!, 'sprites/sparkle.png', 2.4);
            }
          } else {
            const i0 = Math.floor(idxFloat);
            const frac = idxFloat - i0;
            const a = traj[i0]!;
            const b = traj[Math.min(i0 + 1, traj.length - 1)]!;
            animPos = { x: a.x + (b.x - a.x) * frac, z: a.z + (b.z - a.z) * frac };
            animUser = state.anim.userId;
          }
        }
        for (const mesh of state.balls.values()) mesh.visible = false;
        // Offset visual SÓ quando bolas coincidem (tee): em jogo a bola
        // desenhada fica exatamente na posição física.
        const offsetByUser = coincidentOffsets(snap);
        snap.players.forEach((player, seat) => {
          const mesh = ensureBall(state, player.userId, seat);
          mesh.visible = true;
          const off = offsetByUser.get(player.userId) ?? [0, 0];
          // Buraco novo ainda não desenhado (animação adiada em curso):
          // demais bolas ficam nas posições do snapshot do campo antigo.
          const staleBall =
            course && desiredKey && course.key !== desiredKey
              ? (state.ballCache.get(player.userId) ?? player.ball)
              : player.ball;
          const base = animUser === player.userId && animPos ? animPos : staleBall;
          const p = { x: base.x + off[0]!, z: base.z + off[1]! };
          const y = (course ? heightAt(course.hole, p.x, p.z) : 0) + BALL_RADIUS;
          const prevX = mesh.position.x;
          const prevZ = mesh.position.z;
          mesh.position.set(p.x, y, p.z);
          const dx = p.x - prevX;
          const dz = p.z - prevZ;
          const moved = Math.hypot(dx, dz);
          if (moved > 1e-5) {
            const axis = new THREE.Vector3(dz, 0, -dx).normalize();
            mesh.rotateOnWorldAxis(axis, moved / BALL_RADIUS);
          }
        });
      }

      // Bursts de efeito.
      const nowMs = performance.now();
      state.bursts = state.bursts.filter((b) => {
        const age = nowMs - b.startedAt;
        if (age > b.ttlMs) {
          scene.remove(b.sprite);
          (b.sprite.material as THREE.Material).dispose();
          return false;
        }
        const f = age / b.ttlMs;
        const s = b.fromScale + (b.toScale - b.fromScale) * f;
        b.sprite.scale.set(s, s, 1);
        (b.sprite.material as THREE.SpriteMaterial).opacity = 1 - f;
        return true;
      });

      // Preview da mira (recalculado no frame quando arrastou).
      if (state.aimDirty) {
        state.aimDirty = false;
        updatePreview(state, snap);
      }

      renderer.render(scene, camera);
    });

    // --- mira por arrasto (estilingue) -------------------------------------
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();

    const groundPoint = (e: PointerEvent): Point2 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
      return { x: hit.x, z: hit.z };
    };

    const canAim = (): { ball: Point2 } | null => {
      const { snapshot: snap, context, pending } = useJulfStore.getState();
      if (!snap || !context || state.anim || pending) return null;
      if (snap.phase !== 'playing' || snap.currentPlayerId !== context.userId) return null;
      const me = snap.players.find((p) => p.userId === context.userId);
      if (!me || me.holedHole || me.pickedUpHole || me.left) return null;
      return { ball: me.ball };
    };

    const onDown = (e: PointerEvent) => {
      if (!canAim()) return;
      state.dragging = true;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ponteiro sintético/inativo: segue sem captura.
      }
      onMove(e);
    };
    const onMove = (e: PointerEvent) => {
      if (!state.dragging) return;
      const aim = canAim();
      if (!aim) return;
      // Raycast no plano da altura da bola (rampas/platôs não deslocam a mira).
      if (state.course) {
        groundPlane.constant = -heightAt(state.course.hole, aim.ball.x, aim.ball.z);
      }
      const gp = groundPoint(e);
      if (!gp) return;
      const dx = aim.ball.x - gp.x;
      const dz = aim.ball.z - gp.z;
      const len = Math.hypot(dx, dz);
      const power = Math.max(0, Math.min(1, len / MAX_PULL));
      const angleRad = Math.atan2(dz, dx);
      aimState.current = { angleRad, power };
      state.aimAngle = angleRad;
      state.aimDirty = true;
      useJulfStore.getState().setAimPower(power);
    };
    const onUp = () => {
      if (!state.dragging) return;
      state.dragging = false;
      const aim = aimState.current;
      state.preview.visible = false;
      state.previewVisible = false;
      useJulfStore.getState().setAimPower(null);
      aimState.current = null;
      if (aim && aim.power >= 0.03 && canAim()) {
        void useJulfStore.getState().command({
          type: 'shoot',
          angleRad: aim.angleRad,
          power: aim.power,
        });
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onUp);

    return () => {
      state.disposed = true;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onUp);
      disposeScene(state);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      threeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A reconstrução do campo mora no loop de animação (rebuildTo): ele lê o
  // snapshot mais recente a cada frame e só troca sem animação em curso —
  // a última tacada do buraco anterior anima no campo antigo (efeito abaixo
  // aceita tacada do buraco DESENHADO, não só do buraco do snapshot).

  // --- nova tacada no snapshot: re-simular e animar -------------------------
  useEffect(() => {
    const state = threeRef.current;
    const snap = snapshot;
    if (!state || !snap || !state.course || lastShotId === null) return;
    if (lastShotId === state.handledShotId) return;
    // Tacada de outro buraco que não o desenhado: não simular no campo
    // errado. Se for a última do buraco desenhado, anima nele (o loop
    // reconstrói depois); se for do buraco novo com rebuild pendente,
    // marca como tratada e o loop reconstrói — sem animar no campo velho.
    if (state.course.holeIndex !== lastShotHole) {
      state.handledShotId = lastShotId;
      return;
    }
    const shot = snap.lastShot;
    if (!shot) return;
    state.handledShotId = shot.id;
    const result = simulateShot(state.course.hole, shot.from, shot.angleRad, shot.power);
    state.anim = {
      shotId: shot.id,
      userId: shot.userId,
      trajectory: result.trajectory,
      outcome: result.outcome,
      startedAt: performance.now(),
    };
    spawnBurst(state, shot.from, 'sprites/dust_puff.png', 1.7);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastShotId, lastShotHole]);

  return <div ref={mountRef} className="absolute inset-0" />;
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) {
      for (const m of mat) m.dispose();
    } else {
      mat?.dispose();
    }
  });
}

/** Offset só para bolas que dividem exatamente a mesma posição (tee). */
function coincidentOffsets(snap: JulfSnapshot): Map<string, [number, number]> {
  const groups = new Map<string, string[]>();
  for (const p of snap.players) {
    const key = `${p.ball.x.toFixed(3)},${p.ball.z.toFixed(3)}`;
    const arr = groups.get(key) ?? [];
    arr.push(p.userId);
    groups.set(key, arr);
  }
  const out = new Map<string, [number, number]>();
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    ids.forEach((id, i) => out.set(id, SEAT_OFFSETS[i % SEAT_OFFSETS.length]!));
  }
  return out;
}

function disposeScene(state: {
  scene: THREE.Scene;
  course: { group: THREE.Group } | null;
  balls: Map<string, THREE.Mesh>;
  preview: THREE.Points;
  bursts: Burst[];
  skyTex: THREE.Texture | null;
}): void {
  for (const b of state.bursts) {
    state.scene.remove(b.sprite);
    (b.sprite.material as THREE.Material).dispose();
  }
  state.bursts = [];
  state.skyTex?.dispose();
  if (state.course) {
    state.scene.remove(state.course.group);
    disposeGroup(state.course.group);
  }
  for (const mesh of state.balls.values()) {
    state.scene.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
  state.balls.clear();
  state.scene.remove(state.preview);
  state.preview.geometry.dispose();
  (state.preview.material as THREE.Material).dispose();
}

function ensureBall(
  state: {
    scene: THREE.Scene;
    balls: Map<string, THREE.Mesh>;
  },
  userId: string,
  seat: number,
): THREE.Mesh {
  const existing = state.balls.get(userId);
  if (existing) return existing;
  const tex = ballTexture();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 26, 20),
    new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: tex,
      bumpScale: 0.4,
      color: SEAT_COLORS[seat % SEAT_COLORS.length],
      roughness: 0.45,
    }),
  );
  mesh.castShadow = true;
  state.scene.add(mesh);
  state.balls.set(userId, mesh);
  return mesh;
}

let cachedBallTex: THREE.Texture | null = null;
function ballTexture(): THREE.Texture {
  if (!cachedBallTex) {
    cachedBallTex = new THREE.TextureLoader().load(
      './assets/textures/ball_texture.png',
    );
    cachedBallTex.colorSpace = THREE.SRGBColorSpace;
  }
  return cachedBallTex;
}

const burstTexCache = new Map<string, THREE.Texture>();

function spawnBurst(
  state: { scene: THREE.Scene; bursts: Burst[]; course: { hole: Hole } | null },
  at: Point2,
  texturePath: string,
  scale: number,
): void {
  let tex = burstTexCache.get(texturePath);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`./assets/${texturePath}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    burstTexCache.set(texturePath, tex);
  }
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  const y = (state.course ? heightAt(state.course.hole, at.x, at.z) : 0) + 0.7;
  sprite.position.set(at.x, y, at.z);
  sprite.scale.set(scale * 0.4, scale * 0.4, 1);
  state.scene.add(sprite);
  state.bursts.push({
    sprite,
    startedAt: performance.now(),
    ttlMs: 650,
    fromScale: scale * 0.4,
    toScale: scale,
  });
}

function updatePreview(
  state: {
    preview: THREE.Points;
    previewVisible: boolean;
    aimAngle: number | undefined;
    course: { hole: Hole } | null;
  },
  snap: JulfSnapshot | null,
): void {
  const store = useJulfStore.getState();
  const power = store.aimPower;
  if (!state.course || !snap || power === null || power <= 0) {
    state.preview.visible = false;
    state.previewVisible = false;
    return;
  }
  const me = snap.players.find((p) => p.userId === store.context?.userId);
  if (!me) return;
  const angleRad = state.aimAngle;
  if (angleRad === undefined) return;
  const result = simulateShot(state.course.hole, me.ball, angleRad, power);
  const attr = state.preview.geometry.attributes.position as THREE.BufferAttribute;
  const pts = result.trajectory.filter((_, i) => i % 3 === 0).slice(0, 160);
  pts.forEach((p, i) => {
    attr.setXYZ(
      i,
      p.x,
      heightAt(state.course!.hole, p.x, p.z) + BALL_RADIUS + 0.06,
      p.z,
    );
  });
  attr.needsUpdate = true;
  state.preview.geometry.setDrawRange(0, pts.length);
  state.preview.visible = true;
  state.previewVisible = true;
}
