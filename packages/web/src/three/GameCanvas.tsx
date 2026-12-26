import {
  BALL_RADIUS,
  buildBlueprintHole,
  COURSES_100,
  generateHole,
  heightAt,
  movingWallSegment,
  NOTICE_PAUSE_MS,
  simulateShot,
  TURN_TIMEOUT_MS,
  type Hole,
  type JolfNotice,
  type JolfShotEvent,
  type JolfSnapshot,
  type Point2,
} from '@jolf/engine';
import * as THREE from 'three';
import { useEffect, useRef } from 'react';
import { isTouchDevice } from '../hooks/useScreen';
import { useJolfStore } from '../stores/jolfStore';
import { playSfx, useJolfPreferences } from '../stores/jolfPreferences';
import { buildCourse, type CourseScene } from './buildCourse';
import { followFraming, overviewDistance } from './cameraFraming';
import { FramePacer, type Motion } from './framePacing';
import { attachHatClearance, updateHatClearance, type HatClearance, type HatNeighbor } from './hatClearance';
import { warmPbrTextures } from './proceduralTextures';
import { FrameBudget, guessInitialTier, TIER_SETTINGS, type GraphicsTier } from './quality';
import { buildStudioEnvMap } from './studioEnv';
import { ORBIT_RAD_PER_PX, TouchGesture } from './touchGesture';
import {
  buildBallHat,
  getBallSkinMaterial,
  parseBallCosmetics,
  resolveAccentHex,
  sampleTrailColor,
} from './ballSkins';

/**
 * Cena 3D do buraco + mira + animação fluida sem teleporte + câmera dinâmica.
 *
 * - Detecção de `lastShot` direto no loop de render (ANTES de posicionar as
 *   bolas) elimina qualquer frame de "flick/teleporte" para o destino final.
 * - Câmera dinâmica segue a bola ativa, dá zoom suave ao mirar/chutar, acompanha
 *   a bola em movimento, faz pan inicial cup->tee e permite orbitar (botão
 *   direito ou Q/E), dar zoom (scroll) e alternar para visão geral (Tab/botão).
 * - No toque, um dedo mira e dois dedos giram a câmera e dão zoom.
 */

const SEAT_COLORS = [0xffffff, 0xff5e6c, 0x4da3ff, 0xffd84d, 0xb26bff, 0x3ddc97];
const SEAT_OFFSETS: [number, number][] = [
  [0, 0],
  [0.34, 0.22],
  [-0.34, 0.22],
  [0.34, -0.22],
  [-0.34, -0.22],
  [0, 0.42],
];
const NO_OFFSET: [number, number] = [0, 0];
const TRAIL_MAX = 28;
/** Gravidade visual (u/s²) da bola ao cair da borda de um morro. */
const FALL_GRAVITY = 26;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.85;
/** Fatia das texturas enquanto não há campo na tela: menor, o campo demora mais a aparecer. */
const FIRST_TEXTURES_SLICE_MS = 40;
/** Depois disso o primeiro campo aparece mesmo com shader ainda compilando. */
const FIRST_SHADERS_MAX_MS = 4000;
/** Idade máxima do mapa de sombra (~60 e ~30 por segundo, com folga para o relógio). */
const OBSTACLE_SHADOW_MS = 15;
const DECOR_SHADOW_MS = 31;
/** Câmera a menos de 5 mm do destino (ao quadrado) conta como parada. */
const CAMERA_REST_SQ = 0.005 ** 2;
/** Largura mínima da etiqueta de nome na tela, em px CSS. */
const MIN_LABEL_PX = 116;
const LABEL_WIDTH = 1.55;
const LABEL_HEIGHT = 0.44;
/** Arrasto (px) ignorado antes de virar mira; o dedo treme mais que o mouse. */
const AIM_DEADZONE_PX = { mouse: 8, touch: 12 };

/** Nível a que o modo automático chegou; vale até recarregar a página. */
let autoTier: GraphicsTier | null = null;

function resolveTier(): GraphicsTier {
  const pref = useJolfPreferences.getState().graphics;
  if (pref !== 'auto') return pref;
  if (!autoTier) {
    const nav = navigator as Navigator & { deviceMemory?: number };
    autoTier = guessInitialTier(nav.hardwareConcurrency, nav.deviceMemory, isTouchDevice());
  }
  return autoTier;
}

interface AnimState {
  shotId: number;
  userId: string;
  trajectory: Point2[];
  outcome: string;
  sweeperTime0: number;
  otherTrajectories: Record<string, { trajectory: Point2[]; outcome: string }>;
  startedAt: number;
}

interface Burst {
  sprite: THREE.Sprite;
  startedAt: number;
  ttlMs: number;
  fromScale: number;
  toScale: number;
}

export function GameCanvas({ previewCourseId }: { previewCourseId?: number } = {}) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    hemi: THREE.HemisphereLight;
    sun: THREE.DirectionalLight;
    course: (CourseScene & { hole: Hole; key: string; holeIndex: number; builtAt: number }) | null;
    ballCache: Map<string, Point2>;
    holedUsers: Set<string>;
    sweeperClock: number;
    serverClockOffsetMs: number;
    serverClockSynced: boolean;
    lastSyncedRevision: number;
    balls: Map<string, THREE.Mesh>;
    ballShadows: Map<string, THREE.Mesh>;
    ballHats: Map<string, THREE.Group>;
    ballLabels: Map<string, THREE.Sprite>;
    preview: THREE.Points;
    previewVisible: boolean;
    aimRing: THREE.Mesh;
    trail: THREE.Points;
    anim: AnimState | null;
    animQueue: JolfShotEvent[];
    handledShotId: number;
    handledNoticeId: number;
    /** Aviso de regra esperando a animação da tacada terminar. */
    pendingNotice: JolfNotice | null;
    aimDirty: boolean;
    aimAngle: number | undefined;
    dragging: boolean;
    dragStartScreen: { x: number; y: number } | null;
    /** Dedo/mouse dono da mira ou do giro atual; os outros são ignorados. */
    activePointerId: number | null;
    orbiting: boolean;
    lastPointerX: number;
    keysHeld: Set<string>;
    bursts: Burst[];
    disposed: boolean;
    camTarget: THREE.Vector3;
    camPos: THREE.Vector3;
    camYaw: number;
    camZoom: number;
    camInitialized: boolean;
    introSkipped: boolean;
    postShotHold: { pos: Point2; untilMs: number } | null;
    flagBaseY: number;
  } | null>(null);

  const aimState = useRef<{ angleRad: number; power: number } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    useJolfStore.getState().setCanvasMounted(true);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // O laço decide quando refazer o mapa; sem isto seria em todo quadro.
    renderer.shadowMap.autoUpdate = false;
    // Neutral preserva a saturação das paletas (ACES lavava grama e céu para cinza).
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.94;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8ed0ff);
    scene.fog = new THREE.Fog(0xcbe8ff, 55, 145);

    // Lightweight procedural studio/sky environment map (0 KB download, generated once!)
    let envRT = buildStudioEnvMap(renderer);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.78;
    // O celular derruba o WebGL de abas em segundo plano. O three recria o resto
    // sozinho, mas o mapa de ambiente é um render target e volta vazio.
    const onContextRestored = () => {
      envRT.dispose();
      envRT = buildStudioEnvMap(renderer);
      scene.environment = envRT.texture;
      shadowDirty = true;
      wake();
    };
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const camera = new THREE.PerspectiveCamera(44, 1, 0.5, 400);
    camera.position.set(14, 16, 16);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xd8f0ff, 0x4f7f44, 0.92);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff6e0, 1.9);
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.022;
    scene.add(sun);
    scene.add(sun.target);

    // Soft shadow-free rim/fill light so shaded sides of balls & hats keep crisp depth
    const fillLight = new THREE.DirectionalLight(0xb8dcff, 0.45);
    fillLight.position.set(-18, 12, -16);
    scene.add(fillLight);

    const softDotTex = buildSoftCircleTexture();

    // Preview da trajetória de mira (bolinhas suaves com brilho, sem quadrados!)
    const previewGeo = new THREE.BufferGeometry();
    previewGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(new Float32Array(3 * 160), 3),
    );
    const previewMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: softDotTex ?? undefined,
      size: 0.42,
      transparent: true,
      opacity: 0.95,
      alphaTest: 0.04,
      depthTest: true,
      depthWrite: false,
    });
    const preview = new THREE.Points(previewGeo, previewMat);
    preview.visible = false;
    preview.frustumCulled = false;
    scene.add(preview);

    // Anel compacto ao redor da bola ativa durante a mira (nunca atravessa paredes!)
    const aimRing = new THREE.Mesh(
      new THREE.RingGeometry(BALL_RADIUS + 0.03, BALL_RADIUS + 0.11, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        // Plano: uma passada basta, e a segunda faria o three rever o shader a cada quadro.
        forceSinglePass: true,
        depthWrite: false,
      }),
    );
    aimRing.rotation.x = -Math.PI / 2;
    aimRing.visible = false;
    scene.add(aimRing);

    // Rastro suave e colorido da bola em movimento (partículas circulares luminosas!)
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(new Float32Array(3 * TRAIL_MAX), 3),
    );
    trailGeo.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(new Float32Array(3 * TRAIL_MAX), 3),
    );
    const trail = new THREE.Points(
      trailGeo,
      new THREE.PointsMaterial({
        size: 0.42,
        map: softDotTex ?? undefined,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        alphaTest: 0.04,
        depthWrite: false,
      }),
    );
    trail.visible = false;
    trail.frustumCulled = false;
    scene.add(trail);

    const state: NonNullable<typeof threeRef.current> = {
      renderer,
      scene,
      camera,
      hemi,
      sun,
      course: null,
      ballCache: new Map(),
      holedUsers: new Set(),
      sweeperClock: 0,
      serverClockOffsetMs: 0,
      serverClockSynced: false,
      lastSyncedRevision: -1,
      balls: new Map(),
      ballShadows: new Map(),
      ballHats: new Map(),
      ballLabels: new Map(),
      preview,
      previewVisible: false,
      aimRing,
      trail,
      anim: null,
      animQueue: [],
      handledShotId: useJolfStore.getState().snapshot?.lastShot?.id ?? 0,
      handledNoticeId: useJolfStore.getState().snapshot?.lastNotice?.id ?? 0,
      pendingNotice: null,
      aimDirty: false,
      aimAngle: undefined,
      dragging: false,
      dragStartScreen: null,
      activePointerId: null,
      orbiting: false,
      lastPointerX: 0,
      keysHeld: new Set(),
      bursts: [],
      disposed: false,
      camTarget: new THREE.Vector3(),
      camPos: new THREE.Vector3(14, 16, 16),
      camYaw: -0.65,
      camZoom: 1.0,
      camInitialized: false,
      introSkipped: false,
      postShotHold: null,
      flagBaseY: 0,
    };
    threeRef.current = state;

    const pacer = new FramePacer();
    /** Uma bola, o campo ou a luz mudou: a sombra precisa acompanhar neste quadro. */
    let shadowDirty = true;
    let shadowAt = -Infinity;
    /** O que se mexia no último quadro desenhado: decide a pressa do próximo. */
    let motion: Motion = 'full';
    let pacedBefore = false;
    /** Algo mudou (entrada, estado, tamanho): desenha já no próximo quadro do monitor. */
    const wake = () => {
      motion = 'full';
    };

    let framing = followFraming(1);
    const resize = () => {
      wake();
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      framing = followFraming(camera.aspect);
      camera.fov = framing.fov;
      camera.updateProjectionMatrix();
    };
    let tier = resolveTier();
    const applyClearcoat = (group: THREE.Object3D) => {
      if (TIER_SETTINGS[tier].clearcoat) return;
      group.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          if (m instanceof THREE.MeshPhysicalMaterial) m.clearcoat = 0;
        }
      });
    };
    const applyTier = (next: GraphicsTier) => {
      tier = next;
      const s = TIER_SETTINGS[next];
      renderer.setPixelRatio(
        Math.min(
          window.devicePixelRatio,
          isTouchDevice() ? s.touchMaxPixelRatio : s.maxPixelRatio,
        ),
      );
      sun.castShadow = s.shadowMapSize > 0;
      if (s.shadowMapSize > 0 && sun.shadow.mapSize.x !== s.shadowMapSize) {
        sun.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      shadowDirty = true;
      // Subir de nível só devolve o verniz no próximo buraco (material é por buraco).
      if (state.course) applyClearcoat(state.course.group);
      resize();
    };
    applyTier(tier);
    const frameBudget = new FrameBudget();
    const unsubscribeGraphics = useJolfPreferences.subscribe((s, prev) => {
      if (s.graphics === prev.graphics) return;
      applyTier(resolveTier());
      frameBudget.rewarm();
    });
    // Minimizado, o Veyvox deixa o jogo com tamanho zero: realocar o canvas à toa.
    const observer = new ResizeObserver(() => {
      if (mount.clientWidth > 0 && mount.clientHeight > 0) resize();
    });
    observer.observe(mount);

    const configureLighting = (course: CourseScene, hole: Hole) => {
      const p = course.palette;
      scene.background = new THREE.Color(p.skyBottom);
      scene.environmentIntensity = p.isNight ? 0.5 : 0.55;
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      sun.color.setHex(p.sunColor);
      sun.intensity = p.sunIntensity;
      fillLight.color.setHex(p.isNight ? 0x60a5fa : p.hemiSky);
      fillLight.intensity = p.isNight ? 0.55 : 0.42;

      const cx = (hole.bounds.minX + hole.bounds.maxX) / 2;
      const cz = (hole.bounds.minZ + hole.bounds.maxZ) / 2;
      const bw = hole.bounds.maxX - hole.bounds.minX;
      const bd = hole.bounds.maxZ - hole.bounds.minZ;
      sun.position.set(cx + 18, 28, cz + 12);
      sun.target.position.set(cx, 0, cz);
      const ext = Math.max(bw, bd) * 0.72 + 10;
      const sc = sun.shadow.camera;
      sc.left = -ext;
      sc.right = ext;
      sc.top = ext;
      sc.bottom = -ext;
      sc.near = 1;
      sc.far = 90;
      sc.updateProjectionMatrix();
      scene.fog = new THREE.Fog(p.fog, 80, 210);
      applyClearcoat(course.group);
      frameBudget.rewarm();
      shadowDirty = true;
    };

    /** Próximo buraco, preparado aos poucos na pausa que fecha o atual. */
    let upcoming: { key: string; hole: Hole; built: CourseScene; step: 'compile' | 'warm' | 'ready' } | null = null;
    /** Campo que saiu da cena; sai da memória no quadro seguinte ao da troca. */
    let retired: CourseScene | null = null;
    /** O primeiro campo só aparece com os shaders prontos, sem prender a página. */
    let firstShaders: 'pending' | 'compiling' | 'ready' = 'pending';
    let firstShadersAt = 0;

    const shadersReady = () =>
      (renderer.info.programs as unknown as { isReady(): boolean }[] | null)?.every((p) => p.isReady()) ?? true;

    /**
     * Desenha o campo novo recortado em um pixel, por baixo do quadro normal: a
     * geometria e a sombra dele vão para a placa antes da troca, não durante.
     */
    const warmUp = (group: THREE.Group, current: THREE.Group) => {
      const culled: THREE.Object3D[] = [];
      group.traverse((obj) => {
        if (obj.frustumCulled) culled.push(obj);
        obj.frustumCulled = false;
      });
      scene.add(group);
      current.visible = false;
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, 1, 1);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      renderer.setScissorTest(false);
      current.visible = true;
      scene.remove(group);
      for (const obj of culled) obj.frustumCulled = true;
      shadowDirty = true;
    };

    /** Um passo por quadro, para nenhum deles pesar. */
    const prepareUpcoming = (key: string, seed: string, holeIndex: number, current: THREE.Group) => {
      if (upcoming?.key !== key) {
        if (upcoming) disposeCourse(upcoming.built);
        const hole = generateHole(seed, holeIndex).hole;
        const built = buildCourse(hole);
        applyClearcoat(built.group);
        upcoming = { key, hole, built, step: 'compile' };
      } else if (upcoming.step === 'compile') {
        renderer.compile(upcoming.built.group, camera, scene);
        upcoming.step = 'warm';
      } else if (upcoming.step === 'warm' && shadersReady()) {
        warmUp(upcoming.built.group, current);
        upcoming.step = 'ready';
      }
    };

    /** Troca o campo em cena. O antigo só é solto depois: os dois dividem shaders. */
    const showCourse = (key: string, holeIndex: number, hole: Hole, built: CourseScene) => {
      if (state.course) {
        scene.remove(state.course.group);
        if (retired) disposeCourse(retired);
        retired = state.course;
      }
      scene.add(built.group);
      configureLighting(built, hole);
      state.flagBaseY = heightAt(hole, hole.cup.pos.x, hole.cup.pos.z);
      state.course = { ...built, hole, key, holeIndex, builtAt: performance.now() };
    };

    const rebuildTo = (snapNow: JolfSnapshot) => {
      if (!snapNow.holeSeed) return;
      const key = `${snapNow.holeSeed}:${snapNow.holeIndex}`;
      const prepared = upcoming?.key === key ? upcoming : null;
      if (upcoming && !prepared) disposeCourse(upcoming.built);
      upcoming = null;
      const hole = prepared?.hole ?? generateHole(snapNow.holeSeed, snapNow.holeIndex).hole;
      showCourse(key, snapNow.holeIndex, hole, prepared?.built ?? buildCourse(hole));
      const cupY = state.flagBaseY;
      // Orienta a câmera olhando do tee em direção geral ao cup!
      const dx = hole.cup.pos.x - hole.tee.x;
      const dz = hole.cup.pos.z - hole.tee.z;
      state.camYaw = Math.atan2(-dx, -dz) + 0.35;
      state.camZoom = 1.0;
      state.introSkipped = false;
      state.postShotHold = null;
      state.pendingNotice = null;
      // Começa o pan suave a partir do cup voltando para o tee.
      state.camTarget.set(hole.cup.pos.x, cupY, hole.cup.pos.z);
      if (!state.camInitialized) {
        state.camPos.set(
          hole.cup.pos.x + Math.sin(state.camYaw) * 14,
          12,
          hole.cup.pos.z + Math.cos(state.camYaw) * 14,
        );
        state.camInitialized = true;
      }
      // Atualiza cache inicial das bolas no tee do buraco novo.
      state.ballCache.clear();
      state.holedUsers.clear();
      if (snapNow.serverNow !== undefined && snapNow.revision !== state.lastSyncedRevision) {
        const rawOffset = snapNow.serverNow - Date.now();
        state.serverClockOffsetMs = state.serverClockSynced
          ? state.serverClockOffsetMs * 0.7 + rawOffset * 0.3
          : rawOffset;
        state.serverClockSynced = true;
        state.lastSyncedRevision = snapNow.revision;
      }
      state.sweeperClock =
        snapNow.holeStartedAt && snapNow.holeStartedAt > 0
          ? Math.max(0, (Date.now() + state.serverClockOffsetMs - snapNow.holeStartedAt) / 1000)
          : 0;
      for (const p of snapNow.players) {
        state.ballCache.set(p.userId, { ...hole.tee });
      }
    };

    const startNextAnim = (course: NonNullable<typeof state.course>, nowMs: number): AnimState | null => {
      if (state.anim || state.animQueue.length === 0) return state.anim;
      const next = state.animQueue.shift()!;
      if (next.holeIndex !== course.holeIndex) return null;
      const sweeperTime0 = next.sweeperTime0 ?? state.sweeperClock;
      state.ballCache.set(next.userId, { ...next.from });
      if (next.otherBalls) {
        for (const ob of next.otherBalls) {
          state.ballCache.set(ob.userId, { ...ob.pos });
        }
      }
      const result = simulateShot(
        course.hole,
        next.from,
        next.angleRad,
        next.power,
        next.otherBalls,
        sweeperTime0,
      );
      const otherTrajectories: AnimState['otherTrajectories'] = {};
      if (result.otherBalls) {
        for (const [uid, ob] of Object.entries(result.otherBalls)) {
          otherTrajectories[uid] = { trajectory: ob.trajectory, outcome: ob.outcome };
        }
      }
      state.anim = {
        shotId: next.id,
        userId: next.userId,
        trajectory: result.trajectory,
        outcome: result.outcome,
        sweeperTime0,
        otherTrajectories,
        startedAt: nowMs,
      };
      state.introSkipped = true;
      state.postShotHold = null;
      spawnBurst(state, next.from, 'sprites/dust_puff.webp', 1.6);
      playSfx('shot', useJolfStore.getState().context?.audio);
      return state.anim;
    };

    const clock = new THREE.Clock();
    let prevElapsed = 0;
    // Objetos reutilizáveis para 0 alocações por frame no loop de render!
    const tmpTrailCol = new THREE.Color();
    const tmpRollAxis = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const desiredPos = new THREE.Vector3();
    const otherAnimPos = new Map<string, Point2>();
    const queuedUsers = new Set<string>();
    const activeOtherUsers = new Set<string>();
    const hatNeighborPool: HatNeighbor[] = [];
    const hatNeighbors: HatNeighbor[] = [];
    const offsetByUser = new Map<string, [number, number]>();

    /**
     * De volta à tela: se os outros já viram a última tacada e o tempo da vez
     * está correndo, vai direto ao estado atual em vez de gastá-lo no replay.
     */
    const skipMissedShots = () => {
      const snap = useJolfStore.getState().snapshot;
      if (!snap) return;
      const turnStartsAt = snap.turnDeadlineAt === null ? 0 : snap.turnDeadlineAt - TURN_TIMEOUT_MS;
      if (turnStartsAt > Date.now() + state.serverClockOffsetMs) return;
      state.handledShotId = Math.max(state.handledShotId, snap.lastShot?.id ?? 0);
      state.handledNoticeId = Math.max(state.handledNoticeId, snap.lastNotice?.id ?? 0);
      state.anim = null;
      state.animQueue = [];
      state.pendingNotice = null;
      state.postShotHold = null;
      state.trail.visible = false;
    };

    const frustum = new THREE.Frustum();
    const viewProjection = new THREE.Matrix4();
    const obstacleBounds = new THREE.Sphere();
    /** Varredor ou portão dentro do enquadramento atual. */
    const obstacleInView = (course: NonNullable<typeof state.course>): boolean => {
      if (course.sweepers.length === 0 && course.movingWalls.length === 0) return false;
      frustum.setFromProjectionMatrix(
        viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      for (const { group, sweeper } of course.sweepers) {
        obstacleBounds.center.copy(group.position);
        obstacleBounds.radius = sweeper.length + 0.8;
        if (frustum.intersectsSphere(obstacleBounds)) return true;
      }
      for (const { mesh, wall } of course.movingWalls) {
        obstacleBounds.center.copy(mesh.position);
        obstacleBounds.radius = wall.halfLength + 0.8;
        if (frustum.intersectsSphere(obstacleBounds)) return true;
      }
      return false;
    };

    const renderFrame = (frameTime: number) => {
      if (state.disposed || document.hidden) return;
      // O intervalo até um quadro espaçado de propósito não diz nada sobre a máquina.
      const paced = pacedBefore || motion !== 'full';
      pacedBefore = motion !== 'full';
      if (!pacer.shouldDraw(frameTime, motion)) return;
      const t = clock.getElapsedTime();
      const rawDt = t - prevElapsed;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      if (
        !paced &&
        frameBudget.sample(rawDt * 1000) &&
        useJolfPreferences.getState().graphics === 'auto' &&
        tier !== 'low'
      ) {
        autoTier = tier === 'high' ? 'medium' : 'low';
        applyTier(autoTier);
      }
      prevElapsed = t;
      const nowMs = performance.now();

      const store = useJolfStore.getState();
      const snap = store.snapshot;
      // A vez acabou (tempo esgotado) com o dedo ainda na tela.
      if (state.dragging && snap?.currentPlayerId !== store.context?.userId) cancelAim();
      if (snap && snap.serverNow !== undefined && snap.revision !== state.lastSyncedRevision) {
        const rawOffset = snap.serverNow - Date.now();
        state.serverClockOffsetMs = state.serverClockSynced
          ? state.serverClockOffsetMs * 0.7 + rawOffset * 0.3
          : rawOffset;
        state.serverClockSynced = true;
        state.lastSyncedRevision = snap.revision;
      }
      const desiredKey = snap?.holeSeed ? `${snap.holeSeed}:${snap.holeIndex}` : null;

      // 1. Detecta nova tacada IMEDIATAMENTE no loop (zero frame de teleporte!).
      if (snap?.lastShot && snap.lastShot.id > state.handledShotId) {
        const shot = snap.lastShot;
        state.handledShotId = shot.id;
        if (state.course && state.course.holeIndex === shot.holeIndex) {
          state.animQueue.push(shot);
        }
      }

      if (snap?.lastNotice && snap.lastNotice.id > state.handledNoticeId) {
        state.handledNoticeId = snap.lastNotice.id;
        if (state.course?.holeIndex === snap.lastNotice.holeIndex) {
          state.pendingNotice = snap.lastNotice;
        }
      }

      // 2. Expira pausa pós-tacada e reconstrói o campo só quando toda animação + pausa terminarem.
      if (state.postShotHold && nowMs >= state.postShotHold.untilMs) {
        state.postShotHold = null;
      }
      if (snap && state.course && state.pendingNotice && !state.anim && state.animQueue.length === 0) {
        const notice = state.pendingNotice;
        state.pendingNotice = null;
        store.revealShotOutcome({
          id: notice.id,
          userId: notice.userId,
          playerName: snap.players.find((p) => p.userId === notice.userId)?.name ?? '',
          outcome: notice.kind,
          strokeLimit: notice.strokeLimit,
        });
        if (notice.kind !== 'timeout') {
          state.holedUsers.add(notice.userId);
          // Se isto fechou o buraco, segura o campo na tela até dar tempo de ler.
          if (state.course.key !== desiredKey || snap.phase === 'finished') {
            const ball = state.ballCache.get(notice.userId) ?? state.course.hole.cup.pos;
            state.postShotHold = { pos: { ...ball }, untilMs: nowMs + NOTICE_PAUSE_MS };
          }
        }
      }
      if (previewCourseId && previewCourseId >= 1 && previewCourseId <= COURSES_100.length) {
        const previewKey = `preview:${previewCourseId}`;
        if (state.course?.key !== previewKey) {
          const hole = buildBlueprintHole(COURSES_100[previewCourseId - 1]!).hole;
          showCourse(previewKey, previewCourseId, hole, buildCourse(hole));
          state.camYaw = -0.62;
          state.camZoom = 0.92;
          state.camInitialized = true;
        }
      } else if (
        desiredKey &&
        snap &&
        !state.anim &&
        state.animQueue.length === 0 &&
        !state.postShotHold &&
        state.course?.key !== desiredKey
      ) {
        // Quem abre o jogo com a partida andando espera as texturas em fatias, sem a página parar.
        if (!state.course && !warmPbrTextures(FIRST_TEXTURES_SLICE_MS)) return;
        rebuildTo(snap);
      } else if (retired) {
        disposeCourse(retired);
        retired = null;
      } else if (state.postShotHold && state.course && snap?.holeSeed && desiredKey && state.course.key !== desiredKey) {
        prepareUpcoming(desiredKey, snap.holeSeed, snap.holeIndex, state.course.group);
      }

      const course = state.course;
      if (course) {
        startNextAnim(course, nowMs);
      }

      // Libera displaySnapshot na UI apenas quando não há tacada animando, na fila ou em pausa pós-tacada.
      if (
        snap &&
        !state.anim &&
        state.animQueue.length === 0 &&
        !state.postShotHold &&
        (store.animatingShot || store.displaySnapshot !== snap)
      ) {
        store.commitDisplaySnapshot();
      }

      // 3. Atualiza animações do cenário (água, ventiladores, varredor, bandeira).
      if (course) {
        course.waterTimeUniform.value = t;
        for (const tex of course.waterTextures) {
          tex.offset.set((t * 0.085) % 1, (t * 0.058) % 1);
        }
        for (const ntex of course.waterNormalTextures) {
          ntex.offset.set((1 - ((t * 0.072) % 1)) % 1, (t * 0.064) % 1);
        }
        for (const blades of course.bladeGroups) {
          blades.rotation.y = t * 9.5;
        }
        // Pano da bandeira ondula suavemente em torno do mastro (mastro NÃO gira nem orbita!).
        if (course.flagCloth) {
          course.flagCloth.rotation.y = Math.sin(t * 3.1) * 0.16;
          const posAttr = course.flagCloth.geometry.attributes.position as THREE.BufferAttribute | undefined;
          const baseZ = course.flagCloth.userData.basePositions as Float32Array | undefined;
          if (posAttr && baseZ) {
            for (let i = 0; i < posAttr.count; i++) {
              const x = baseZ[i * 3]!;
              const wave = Math.sin(x * 5.2 - t * 6.5) * 0.095 * Math.min(1, x / 0.85);
              posAttr.setZ(i, baseZ[i * 3 + 2]! + wave);
            }
            posAttr.needsUpdate = true;
            course.flagCloth.geometry.computeVertexNormals();
          }
        }
        // Marcos animados no cenário (pás de moinho e cristais flutuantes)
        if (course.windmillSails) {
          for (const sails of course.windmillSails) {
            sails.rotation.z = -t * 0.85;
          }
        }
        if (course.floatingPylons) {
          course.floatingPylons.forEach((pylon, idx) => {
            pylon.rotation.y = t * 0.7 + idx;
            const baseY = (pylon.userData.baseY as number | undefined) ?? pylon.position.y;
            pylon.position.y = baseY + Math.sin(t * 2.1 + idx * 1.4) * 0.14;
          });
        }
        for (const ws of course.windStreaks) {
          const spanX = ws.rect.maxX - ws.rect.minX;
          const spanZ = ws.rect.maxZ - ws.rect.minZ;
          const len = Math.abs(ws.dir.x) * spanX + Math.abs(ws.dir.z) * spanZ;
          const u = ((t * 0.16 + ws.offset) % 1) * len;
          const cx = (ws.rect.minX + ws.rect.maxX) / 2;
          const cz = (ws.rect.minZ + ws.rect.maxZ) / 2;
          ws.mesh.position.set(cx + ws.dir.x * (u - len / 2), 0.45, cz + ws.dir.z * (u - len / 2));
        }
        // Relógio contínuo sincronizado com o servidor: o que você vê ao mirar é a posição EXATA da barreira/varredor no servidor!
        if (state.anim) {
          state.sweeperClock =
            state.anim.sweeperTime0 + Math.max(0, (nowMs - state.anim.startedAt) / 1000);
        } else if (snap?.holeStartedAt && snap.holeStartedAt > 0) {
          const targetClock = Math.max(
            0,
            (Date.now() + state.serverClockOffsetMs - snap.holeStartedAt) / 1000,
          );
          const diff = targetClock - state.sweeperClock;
          if (Math.abs(diff) > 0.35) {
            state.sweeperClock = targetClock;
          } else {
            state.sweeperClock += dt + diff * Math.min(1, dt * 10);
          }
        } else {
          state.sweeperClock += dt;
        }
        for (const sw of course.sweepers) {
          const angle = sw.sweeper.angle0 + sw.sweeper.angularSpeed * state.sweeperClock;
          sw.group.rotation.y = -angle;
        }
        // Portões deslizantes sincronizados com o mesmo relógio contínuo da física!
        for (const mw of course.movingWalls) {
          const seg = movingWallSegment(mw.wall, state.sweeperClock);
          const mx = (seg.a.x + seg.b.x) / 2;
          const mz = (seg.a.z + seg.b.z) / 2;
          mw.mesh.position.set(mx, heightAt(course.hole, mx, mz), mz);
          mw.mesh.rotation.y = -mw.wall.angle;
        }
        // Vórtices dos portais giram suavemente
        for (const disc of course.portalDiscs) {
          disc.rotation.z = t * 2.2;
        }
        // Anéis pulsantes de campos magnéticos (encolhem se atraem, expandem se repelem!)
        for (const mr of course.magnetRings) {
          const cycle = (t * 0.95 + mr.phase) % 1;
          const k = mr.attract ? 1 - cycle : cycle;
          const s = 0.22 + k * 1.72;
          mr.mesh.scale.set(s, s, 1);
          (mr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.82;
        }
        // Chevrons das faixas turbo deslizam continuamente
        for (const bTex of course.boostTextures) {
          bTex.offset.x = -((t * 1.45) % 1);
        }
      }

      // 4. Avança animação da bola + posiciona todas as bolas.
      let shooterFocusPos: Point2 | null = null;
      let currentPlayerFocusPos: Point2 | null = null;
      let minDistToCup = Infinity;
      let falling = false;
      let settling = false;

      if (snap && course) {
        let animPos: Point2 | null = null;
        let animUser: string | null = null;
        otherAnimPos.clear();
        if (state.anim) {
          const traj = state.anim.trajectory;
          const elapsed = Math.max(0, (nowMs - state.anim.startedAt) / 1000);
          const idxFloat = elapsed * 60;
          if (traj.length === 0 || idxFloat >= traj.length - 1) {
            const done = state.anim;
            const endPt = traj[traj.length - 1];
            if (endPt) state.ballCache.set(done.userId, { ...endPt });
            for (const [uid, ob] of Object.entries(done.otherTrajectories)) {
              const obEnd = ob.trajectory[ob.trajectory.length - 1];
              if (obEnd) {
                state.ballCache.set(uid, { ...obEnd });
                if (ob.outcome === 'water') spawnBurst(state, obEnd, 'sprites/splash.webp', 2.2);
                else if (ob.outcome === 'holed') {
                  state.holedUsers.add(uid);
                  spawnBurst(state, obEnd, 'sprites/sparkle.webp', 2.6);
                  playSfx('hole', store.context?.audio);
                }
              }
            }
            state.anim = null;
            state.trail.visible = false;
            if (endPt && done.outcome === 'water') {
              spawnBurst(state, endPt, 'sprites/splash.webp', 2.4);
              const shooterName =
                snap.players.find((p) => p.userId === done.userId)?.name ?? '';
              store.revealShotOutcome({
                id: done.shotId,
                userId: done.userId,
                playerName: shooterName,
                outcome: 'water',
              });
            } else if (endPt && done.outcome === 'holed') {
              state.holedUsers.add(done.userId);
              spawnBurst(state, endPt, 'sprites/sparkle.webp', 2.8);
              playSfx('hole', store.context?.audio);
              const shooterName =
                snap.players.find((p) => p.userId === done.userId)?.name ?? '';
              store.revealShotOutcome({
                id: done.shotId,
                userId: done.userId,
                playerName: shooterName,
                outcome: 'holed',
              });
            }
            const transitionPending =
              (desiredKey !== null && course.key !== desiredKey) || snap.phase === 'finished';
            const holdMs = transitionPending
              ? 1100
              : done.outcome === 'holed' || done.outcome === 'water'
                ? 750
                : 450;
            if (endPt || transitionPending) {
              state.postShotHold = {
                pos: endPt ? { ...endPt } : { ...course.hole.cup.pos },
                untilMs: nowMs + holdMs,
              };
            }
            // Se houver outra tacada na fila, começa já neste frame (zero salto de câmera!).
            const nextAnim = startNextAnim(course, nowMs);
            if (nextAnim && nextAnim.trajectory.length > 0) {
              animPos = { ...nextAnim.trajectory[0]! };
              animUser = nextAnim.userId;
            }
          } else {
            const i0 = Math.max(0, Math.min(traj.length - 1, Math.floor(idxFloat)));
            const frac = Math.max(0, idxFloat - i0);
            const a = traj[i0]!;
            const b = traj[Math.min(i0 + 1, traj.length - 1)]!;
            animPos = { x: a.x + (b.x - a.x) * frac, z: a.z + (b.z - a.z) * frac };
            animUser = state.anim.userId;

            // Anima simultaneamente todas as bolas empurradas!
            for (const [uid, ob] of Object.entries(state.anim.otherTrajectories)) {
              const ot = ob.trajectory;
              if (ot.length === 0) continue;
              const oi0 = Math.max(0, Math.min(ot.length - 1, i0));
              const oi1 = Math.min(ot.length - 1, oi0 + 1);
              const oa = ot[oi0]!;
              const obPt = ot[oi1]!;
              otherAnimPos.set(uid, {
                x: oa.x + (obPt.x - oa.x) * frac,
                z: oa.z + (obPt.z - oa.z) * frac,
              });
            }

            // Atualiza rastro colorido da bola em movimento conforme o rastro do jogador
            const shooterSkin = snap.players.find((p) => p.userId === animUser)?.skin;
            const shooterTrail = parseBallCosmetics(shooterSkin).trail;
            const trailAttr = state.trail.geometry.attributes.position as THREE.BufferAttribute;
            const colorAttr = state.trail.geometry.attributes.color as THREE.BufferAttribute;
            const kStart = Math.max(0, i0 - TRAIL_MAX + 1);
            const totalPts = Math.max(1, i0 - kStart);
            let count = 0;
            for (let k = kStart; k <= i0; k++) {
              const tp = traj[k]!;
              const u = count / totalPts;
              sampleTrailColor(shooterTrail, u, t, tmpTrailCol);
              colorAttr.setXYZ(count, tmpTrailCol.r, tmpTrailCol.g, tmpTrailCol.b);
              trailAttr.setXYZ(
                count++,
                tp.x,
                heightAt(course.hole, tp.x, tp.z) + BALL_RADIUS * 0.65,
                tp.z,
              );
            }
            trailAttr.needsUpdate = true;
            colorAttr.needsUpdate = true;
            state.trail.geometry.setDrawRange(0, count);
            state.trail.visible = count > 1;
          }
        } else {
          state.trail.visible = false;
        }

        // Sincroniza cache de repouso só para bolas que NÃO estão animando nem na fila.
        queuedUsers.clear();
        for (const q of state.animQueue) {
          queuedUsers.add(q.userId);
          if (q.otherBalls) {
            for (const ob of q.otherBalls) queuedUsers.add(ob.userId);
          }
        }
        const activeAnimUser = state.anim?.userId ?? animUser;
        activeOtherUsers.clear();
        for (const uid of otherAnimPos.keys()) activeOtherUsers.add(uid);
        if (state.anim) {
          for (const uid of Object.keys(state.anim.otherTrajectories)) activeOtherUsers.add(uid);
        }

        if (desiredKey && course.key === desiredKey) {
          for (const p of snap.players) {
            const busy =
              p.userId === activeAnimUser ||
              activeOtherUsers.has(p.userId) ||
              queuedUsers.has(p.userId);
            if (!busy) {
              if (p.holedHole || p.pickedUpHole) state.holedUsers.add(p.userId);
              const cached = state.ballCache.get(p.userId);
              if (cached) {
                cached.x = p.ball.x;
                cached.z = p.ball.z;
              } else {
                state.ballCache.set(p.userId, { ...p.ball });
              }
            }
          }
        }

        const shownBefore = countVisible(state.balls);
        for (const mesh of state.balls.values()) mesh.visible = false;
        for (const sh of state.ballShadows.values()) sh.visible = false;
        for (const hat of state.ballHats.values()) hat.visible = false;
        for (const lbl of state.ballLabels.values()) lbl.visible = false;

        coincidentOffsets(snap, state.ballCache, activeAnimUser, state.holedUsers, offsetByUser);

        const unitsPerPx =
          (2 * state.camPos.distanceTo(state.camTarget) * Math.tan((camera.fov * Math.PI) / 360)) /
          (mount.clientHeight || 1);
        const labelWidth = Math.min(4, Math.max(LABEL_WIDTH, unitsPerPx * MIN_LABEL_PX));
        const labelHeight = (labelWidth * LABEL_HEIGHT) / LABEL_WIDTH;

        snap.players.forEach((player, seat) => {
          const { ball, shadow, hat, label } = ensureBall(
            state,
            player.userId,
            seat,
            player.skin,
            player.name,
          );
          const pushedPos = otherAnimPos.get(player.userId) ?? null;
          const isAnimating =
            (animUser === player.userId && animPos !== null) || pushedPos !== null;
          // Esconde bola já embocada neste buraco (apenas quando não está animando!).
          const alreadyHoled = state.holedUsers.has(player.userId);
          if (alreadyHoled && !isAnimating) {
            ball.visible = false;
            shadow.visible = false;
            if (hat) hat.visible = false;
            if (label) label.visible = false;
            return;
          }
          ball.visible = true;
          shadow.visible = true;
          if (hat) hat.visible = true;

          const off = isAnimating ? NO_OFFSET : (offsetByUser.get(player.userId) ?? NO_OFFSET);
          const base =
            animUser === player.userId && animPos
              ? animPos
              : (pushedPos ?? state.ballCache.get(player.userId) ?? player.ball);
          const px = base.x + off[0];
          const pz = base.z + off[1];
          const groundY = heightAt(course.hole, px, pz);
          const prevX = ball.position.x;
          const prevY = ball.position.y;
          const prevZ = ball.position.z;
          // Cai da borda do morro com gravidade em vez de "teleportar" para o chão.
          // Saltos grandes (portal, buraco novo) continuam instantâneos.
          let py = groundY + BALL_RADIUS;
          const fallSpeed = (ball.userData.fallSpeed as number | undefined) ?? 0;
          if (py < ball.position.y - 0.01 && Math.hypot(px - prevX, pz - prevZ) < 1.5) {
            const v = fallSpeed + FALL_GRAVITY * dt;
            py = Math.max(py, ball.position.y - v * dt);
            ball.userData.fallSpeed = v;
            falling = true;
          } else {
            ball.userData.fallSpeed = 0;
          }
          ball.position.set(px, py, pz);
          if (px !== prevX || py !== prevY || pz !== prevZ) shadowDirty = true;
          shadow.position.set(px, groundY + 0.032, pz);
          if (hat) {
            hat.position.set(px, py + BALL_RADIUS * 0.88, pz);
            const prop = hat.userData.propeller as THREE.Group | undefined;
            if (prop) prop.rotation.y = t * 14;
            const haloSp = hat.userData.haloSparkles as THREE.Group | undefined;
            if (haloSp) {
              haloSp.rotation.y = t * 1.8;
              haloSp.position.y = 0.23 + Math.sin(t * 3.4) * 0.025;
            }
            const flame = hat.userData.flameGroup as THREE.Group | undefined;
            if (flame) {
              flame.scale.set(
                1 + Math.sin(t * 13) * 0.055,
                1 + Math.sin(t * 17 + 1.2) * 0.09,
                1 + Math.cos(t * 14) * 0.055,
              );
              flame.rotation.y = Math.sin(t * 5.5) * 0.12;
            }
          }
          if (label) {
            // Etiqueta discreta acima da bola; some na sua bola enquanto você mira para nunca atrapalhar!
            const isLocalAimingMe = state.dragging && player.userId === store.context?.userId;
            // Bolas empilhadas no tee: só o nome de quem joga, senão viram um borrão.
            const isCurrent = player.userId === snap.currentPlayerId;
            const stacked = !isAnimating && offsetByUser.has(player.userId);
            label.visible = !isLocalAimingMe && (!stacked || isCurrent);
            label.scale.set(labelWidth, labelHeight, 1);
            label.position.set(
              px,
              py + BALL_RADIUS + (hat ? 0.92 : 0.56) + (labelHeight - LABEL_HEIGHT) / 2,
              pz,
            );
            const mat = label.material as THREE.SpriteMaterial;
            mat.opacity = isCurrent ? 0.92 : 0.72;
          }

          const dx = px - prevX;
          const dz = pz - prevZ;
          const moved = Math.hypot(dx, dz);
          if (moved > 1e-5 && moved < 5) {
            tmpRollAxis.set(dz, 0, -dx).normalize();
            ball.rotateOnWorldAxis(tmpRollAxis, moved / BALL_RADIUS);
          }

          const dCup = Math.hypot(px - course.hole.cup.pos.x, pz - course.hole.cup.pos.z);
          if (dCup < minDistToCup) minDistToCup = dCup;

          if (animUser === player.userId && animPos !== null) {
            shooterFocusPos = { x: px, z: pz };
          } else if (snap.currentPlayerId === player.userId) {
            currentPlayerFocusPos = { x: px, z: pz };
          }
        });

        if (countVisible(state.balls) !== shownBefore) shadowDirty = true;

        // Com todas as bolas no lugar, dobra as abas que atravessariam paredes,
        // obstáculos ou o chapéu vizinho.
        for (const [uid, hat] of state.ballHats) {
          if (!hat.visible) continue;
          let count = 0;
          for (const [otherId, other] of state.ballHats) {
            if (otherId === uid || !other.visible) continue;
            const neighbor = (hatNeighborPool[count++] ??= { x: 0, z: 0, bottomY: 0 });
            neighbor.x = other.position.x;
            neighbor.z = other.position.z;
            neighbor.bottomY = other.position.y - BALL_RADIUS * 1.88;
          }
          hatNeighbors.length = 0;
          for (let i = 0; i < count; i++) hatNeighbors.push(hatNeighborPool[i]!);
          updateHatClearance(
            hat.userData.clearance as HatClearance,
            hat,
            course.hole,
            hat.position.y - BALL_RADIUS * 1.88,
            state.sweeperClock,
            hatNeighbors,
          );
        }

        // Anel pulsante ao redor da bola quando é a vez do jogador local
        const me = snap.players.find((p) => p.userId === store.context?.userId);
        const isMyTurn =
          snap.phase === 'playing' &&
          snap.currentPlayerId === store.context?.userId &&
          !state.anim &&
          state.animQueue.length === 0 &&
          !state.postShotHold &&
          desiredKey === course.key &&
          me &&
          !me.holedHole &&
          !me.pickedUpHole &&
          !me.left;
        if (isMyTurn && me) {
          const bp = state.ballCache.get(me.userId) ?? me.ball;
          const gy = heightAt(course.hole, bp.x, bp.z);
          state.aimRing.visible = true;
          state.aimRing.position.set(bp.x, gy + 0.045, bp.z);
          const pulse = 1 + Math.sin(t * 4.5) * 0.1;
          state.aimRing.scale.set(pulse, pulse, 1);
        } else {
          state.aimRing.visible = false;
        }
      }

      // Levanta suavemente a bandeira quando alguma bola se aproxima do cup!
      if (course?.flagGroup) {
        const wantLift = minDistToCup < 1.9 ? 1.15 : 0;
        const targetY = state.flagBaseY + wantLift;
        const lift = targetY - course.flagGroup.position.y;
        course.flagGroup.position.y += lift * Math.min(1, dt * 8);
        if (Math.abs(lift) > 0.01) settling = true;
      }

      // 5. Câmera dinâmica (intro pan -> seguir bola -> zoom ao mirar -> overview toggle).
      if (course) {
        // Teclado Q/E ou setas orbitam a câmera
        if (state.keysHeld.has('KeyQ') || state.keysHeld.has('ArrowLeft')) {
          state.camYaw -= dt * 1.9;
        }
        if (state.keysHeld.has('KeyE') || state.keysHeld.has('ArrowRight')) {
          state.camYaw += dt * 1.9;
        }
        state.camYaw += store.cameraSpin * dt * 1.9;

        const hole = course.hole;
        const bw = hole.bounds.maxX - hole.bounds.minX;
        const bd = hole.bounds.maxZ - hole.bounds.minZ;
        const cx = (hole.bounds.minX + hole.bounds.maxX) / 2;
        const cz = (hole.bounds.minZ + hole.bounds.maxZ) / 2;
        const introAge = (nowMs - course.builtAt) / 1000;
        const cameraMode = store.cameraMode;

        let desiredDist: number;
        let desiredEl: number;

        if (cameraMode === 'overview' || Boolean(previewCourseId)) {
          desiredTarget.set(cx, 0, cz);
          desiredEl = 0.96;
          desiredDist =
            overviewDistance({
              width: bw,
              depth: bd,
              yaw: state.camYaw,
              elevation: desiredEl,
              fov: framing.fov,
              viewW: mount.clientWidth || 1,
              viewH: mount.clientHeight || 1,
            }) * state.camZoom;
        } else if (introAge < 1.0 && !state.introSkipped && !state.anim && !state.dragging) {
          // Pan inicial rápido do buraco de volta pro tee (mostra onde está o objetivo!)
          const k = Math.min(1, introAge / 1.0);
          const ease = k * k * (3 - 2 * k);
          const tx = hole.cup.pos.x + (hole.tee.x - hole.cup.pos.x) * ease;
          const tz = hole.cup.pos.z + (hole.tee.z - hole.cup.pos.z) * ease;
          desiredTarget.set(tx, heightAt(hole, tx, tz), tz);
          desiredDist = 15.5 * framing.distScale * state.camZoom;
          desiredEl = 0.72;
        } else {
          if (state.postShotHold && (nowMs >= state.postShotHold.untilMs || state.dragging)) {
            state.postShotHold = null;
          }
          const anchor =
            shooterFocusPos ??
            state.postShotHold?.pos ??
            currentPlayerFocusPos ??
            hole.tee;
          const tx = anchor.x;
          const tz = anchor.z;
          // Quando está mirando, dá um zoom suave mantendo a bola estável no centro (sem puxar a câmera!).
          if (state.dragging && aimState.current) {
            desiredDist = 11.8 * state.camZoom;
            desiredEl = 0.68;
          } else if (state.anim) {
            desiredDist = 13.8 * state.camZoom;
            desiredEl = 0.68;
          } else {
            desiredDist = 14.5 * state.camZoom;
            desiredEl = 0.7;
          }
          desiredDist *= framing.distScale;
          desiredTarget.set(tx, heightAt(hole, tx, tz), tz);
        }

        desiredPos.set(
          desiredTarget.x + Math.sin(state.camYaw) * Math.cos(desiredEl) * desiredDist,
          desiredTarget.y + Math.sin(desiredEl) * desiredDist,
          desiredTarget.z + Math.cos(state.camYaw) * Math.cos(desiredEl) * desiredDist,
        );

        const followRate = state.anim ? 11 : state.dragging ? 8.5 : 6;
        const smooth = 1 - Math.exp(-dt * followRate);
        state.camTarget.lerp(desiredTarget, smooth);
        state.camPos.lerp(desiredPos, smooth);
        if (
          introAge < 1.2 ||
          state.camPos.distanceToSquared(desiredPos) > CAMERA_REST_SQ ||
          state.camTarget.distanceToSquared(desiredTarget) > CAMERA_REST_SQ
        ) {
          settling = true;
        }
        camera.position.copy(state.camPos);
        camera.lookAt(state.camTarget);
        // Longe (visão geral em tela estreita), a névoa engoliria o campo.
        if (scene.fog instanceof THREE.Fog) {
          const extra = Math.max(0, state.camPos.distanceTo(state.camTarget) - 50);
          scene.fog.near = 80 + extra;
          scene.fog.far = 210 + extra;
        }
      }

      // 6. Bursts de efeito (poeira, água, brilho) — mutação in-place sem alocar array por frame.
      if (state.bursts.length > 0) {
        let writeIdx = 0;
        for (let i = 0; i < state.bursts.length; i++) {
          const b = state.bursts[i]!;
          const age = nowMs - b.startedAt;
          if (age > b.ttlMs) {
            scene.remove(b.sprite);
            (b.sprite.material as THREE.Material).dispose();
            continue;
          }
          const f = age / b.ttlMs;
          const s = b.fromScale + (b.toScale - b.fromScale) * f;
          b.sprite.scale.set(s, s, 1);
          (b.sprite.material as THREE.SpriteMaterial).opacity = 1 - f;
          state.bursts[writeIdx++] = b;
        }
        state.bursts.length = writeIdx;
      }

      // 7. Preview da mira.
      if (state.aimDirty) {
        state.aimDirty = false;
        updatePreview(state, snap);
      }

      if (course && firstShaders !== 'ready') {
        if (firstShaders === 'pending') {
          // Inclui mira e rastro, ainda invisíveis: senão o shader deles compila (e trava)
          // bem na primeira mira e na primeira tacada.
          renderer.compile(scene, camera);
          firstShaders = 'compiling';
          firstShadersAt = nowMs;
        }
        if (!shadersReady() && nowMs - firstShadersAt < FIRST_SHADERS_MAX_MS) return;
        firstShaders = 'ready';
        // A apresentação do buraco começa agora, que dá para ver.
        course.builtAt = nowMs;
        state.camTarget.set(course.hole.cup.pos.x, state.flagBaseY, course.hole.cup.pos.z);
      }

      // Bandeira, hélices e obstáculos também projetam sombra, mas a deles não
      // precisa da taxa do monitor.
      const hasObstacles = !!course && course.sweepers.length + course.movingWalls.length > 0;
      if (shadowDirty || nowMs - shadowAt >= (hasObstacles ? OBSTACLE_SHADOW_MS : DECOR_SHADOW_MS)) {
        renderer.shadowMap.needsUpdate = true;
        shadowDirty = false;
        shadowAt = nowMs;
      }
      renderer.render(scene, camera);

      const busy =
        settling ||
        falling ||
        state.anim !== null ||
        state.animQueue.length > 0 ||
        state.bursts.length > 0 ||
        state.dragging ||
        state.orbiting ||
        gesture.active ||
        state.keysHeld.size > 0 ||
        store.cameraSpin !== 0;
      motion = busy ? 'full' : course && obstacleInView(course) ? 'obstacles' : 'decor';
    };

    const gesture = new TouchGesture();

    // Fora da tela o jogo não desenha nada: a GPU fica para a chamada.
    let onScreen = useJolfStore.getState().context?.visible !== false;
    if (onScreen) renderer.setAnimationLoop(renderFrame);
    const unsubscribeVisibility = useJolfStore.subscribe((s) => {
      wake();
      const next = s.context?.visible !== false;
      if (next === onScreen) return;
      onScreen = next;
      if (next) skipMissedShots();
      else onBlur();
      renderer.setAnimationLoop(next ? renderFrame : null);
    });

    // --- Interação: mira por arrasto (botão esquerdo) + órbita (direito/fora da vez) + scroll zoom ---
    const clampZoom = (zoom: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));

    const canAim = (): { ball: Point2 } | null => {
      const { snapshot: snap, context, pending } = useJolfStore.getState();
      if (
        !snap ||
        !context ||
        state.anim ||
        state.animQueue.length > 0 ||
        state.postShotHold ||
        pending
      ) {
        return null;
      }
      const desiredKey = snap.holeSeed ? `${snap.holeSeed}:${snap.holeIndex}` : null;
      if (!desiredKey || state.course?.key !== desiredKey) return null;
      if (snap.phase !== 'playing' || snap.currentPlayerId !== context.userId) return null;
      const me = snap.players.find((p) => p.userId === context.userId);
      if (!me || me.holedHole || me.pickedUpHole || me.left) return null;
      return { ball: me.ball };
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const capture = (e: PointerEvent) => {
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    /** Abandona a mira sem bater. */
    function cancelAim(): void {
      if (!state.dragging) return;
      state.dragging = false;
      state.activePointerId = null;
      state.dragStartScreen = null;
      state.preview.visible = false;
      state.previewVisible = false;
      aimState.current = null;
      useJolfStore.getState().setAimPower(null);
    }

    const onDown = (e: PointerEvent) => {
      wake();
      capture(e);
      if (e.pointerType === 'touch') {
        gesture.down(e.pointerId, e.clientX, e.clientY);
        if (gesture.active) {
          // Segundo dedo: a mira vira gesto de câmera e nenhuma tacada sai.
          cancelAim();
          state.orbiting = false;
          state.introSkipped = true;
          return;
        }
      }
      if (state.dragging || state.orbiting) return;
      state.activePointerId = e.pointerId;
      // Botão direito ou do meio sempre orbitam; fora da vez, qualquer arrasto orbita.
      if (e.button === 2 || e.button === 1 || !canAim()) {
        state.orbiting = true;
        state.lastPointerX = e.clientX;
        return;
      }
      state.dragging = true;
      state.introSkipped = true;
      state.postShotHold = null;
      state.dragStartScreen = { x: e.clientX, y: e.clientY };
      onMove(e);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const delta = gesture.move(e.pointerId, e.clientX, e.clientY);
        if (delta) {
          state.camYaw += delta.yaw;
          state.camZoom = clampZoom(state.camZoom * delta.zoom);
        }
        if (gesture.active) return;
      }
      if (e.pointerId !== state.activePointerId) return;
      if (state.orbiting) {
        const dx = e.clientX - state.lastPointerX;
        state.lastPointerX = e.clientX;
        state.camYaw -= dx * ORBIT_RAD_PER_PX;
        return;
      }
      if (!state.dragging || !canAim()) return;
      const startSc = state.dragStartScreen ?? { x: e.clientX, y: e.clientY };
      const dxScreen = e.clientX - startSc.x;
      const dyScreen = e.clientY - startSc.y;
      const pxLen = Math.hypot(dxScreen, dyScreen);

      // Zona morta: voltar ao ponto inicial zera a força, e soltar ali cancela a tacada.
      const deadzone = e.pointerType === 'touch' ? AIM_DEADZONE_PX.touch : AIM_DEADZONE_PX.mouse;
      if (pxLen < deadzone) {
        aimState.current = { angleRad: state.aimAngle ?? 0, power: 0 };
        state.aimDirty = true;
        useJolfStore.getState().setAimPower(0);
        return;
      }

      // Ângulo e força calculados diretamente em espaço de tela + camYaw:
      // 100% imune ao movimento/zoom da câmera, super suave mesmo em putts curtíssimos!
      const rect = renderer.domElement.getBoundingClientRect();
      const maxPullPx = Math.max(120, Math.min(200, Math.min(rect.width, rect.height) * 0.27));
      const power = Math.max(0.03, Math.min(1, (pxLen - deadzone) / (maxPullPx - deadzone)));
      const cosY = Math.cos(state.camYaw);
      const sinY = Math.sin(state.camYaw);
      const worldDx = -dxScreen * cosY - dyScreen * sinY;
      const worldDz = dxScreen * sinY - dyScreen * cosY;
      const angleRad = Math.atan2(worldDz, worldDx);

      aimState.current = { angleRad, power };
      state.aimAngle = angleRad;
      state.aimDirty = true;
      useJolfStore.getState().setAimPower(power);
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const wasGesture = gesture.active;
        gesture.up(e.pointerId);
        if (wasGesture) return;
      }
      if (e.pointerId !== state.activePointerId) return;
      state.activePointerId = null;
      if (state.orbiting) {
        state.orbiting = false;
        return;
      }
      const aim = state.dragging ? aimState.current : null;
      cancelAim();
      if (aim && aim.power >= 0.03 && canAim()) {
        void useJolfStore.getState().command({
          type: 'shoot',
          angleRad: aim.angleRad,
          power: aim.power,
        });
      }
    };

    // O sistema tomou o toque (voltar pela borda, notificação, ligação): nunca bate.
    const onCancel = (e: PointerEvent) => {
      gesture.up(e.pointerId);
      if (e.pointerId !== state.activePointerId) return;
      cancelAim();
      state.orbiting = false;
      state.activePointerId = null;
    };
    const onBlur = () => {
      gesture.clear();
      cancelAim();
      state.orbiting = false;
      state.activePointerId = null;
      state.keysHeld.clear();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      state.camZoom = clampZoom(state.camZoom + e.deltaY * 0.0008);
      wake();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Tab' || e.code === 'KeyC') {
        e.preventDefault();
        useJolfStore.getState().toggleCameraMode();
        return;
      }
      state.keysHeld.add(e.code);
      wake();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      state.keysHeld.delete(e.code);
    };

    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onBlur);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      state.disposed = true;
      useJolfStore.getState().setCanvasMounted(false);
      observer.disconnect();
      unsubscribeGraphics();
      unsubscribeVisibility();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onBlur);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (upcoming) disposeCourse(upcoming.built);
      if (retired) disposeCourse(retired);
      disposeScene(state);
      softDotTex?.dispose();
      envRT.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      threeRef.current = null;
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0" />;
}

function disposeGroup(group: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) {
      for (const m of mat) mats.add(m);
    } else if (mat) {
      mats.add(mat);
    }
  });
  (group.userData.clearance as HatClearance | undefined)?.depthMaterial.dispose();
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

/** As outras texturas do campo ficam em cache e servem aos próximos buracos. */
function disposeCourse(course: CourseScene): void {
  disposeGroup(course.group);
  for (const tex of course.boostTextures) tex.dispose();
}

function countVisible(meshes: Map<string, THREE.Object3D>): number {
  let n = 0;
  for (const mesh of meshes.values()) if (mesh.visible) n++;
  return n;
}

/** Afasta em `out` as bolas no mesmo ponto (até 1 cm); chamada a cada quadro. */
function coincidentOffsets(
  snap: JolfSnapshot,
  ballCache: Map<string, Point2>,
  animUser: string | null,
  holedUsers: Set<string>,
  out: Map<string, [number, number]>,
): void {
  out.clear();
  const stacks = (p: JolfSnapshot['players'][number]) =>
    p.userId !== animUser && !p.holedHole && !holedUsers.has(p.userId);
  for (const p of snap.players) {
    if (!stacks(p)) continue;
    const pos = ballCache.get(p.userId) ?? p.ball;
    const kx = Math.round(pos.x * 100);
    const kz = Math.round(pos.z * 100);
    let before = 0;
    let together = 0;
    let passed = false;
    for (const q of snap.players) {
      if (q === p) passed = true;
      if (!stacks(q)) continue;
      const other = ballCache.get(q.userId) ?? q.ball;
      if (Math.round(other.x * 100) !== kx || Math.round(other.z * 100) !== kz) continue;
      together++;
      if (!passed) before++;
    }
    if (together > 1) out.set(p.userId, SEAT_OFFSETS[before % SEAT_OFFSETS.length]!);
  }
}

function disposeScene(state: {
  scene: THREE.Scene;
  course: CourseScene | null;
  balls: Map<string, THREE.Mesh>;
  ballShadows: Map<string, THREE.Mesh>;
  ballHats: Map<string, THREE.Group>;
  ballLabels: Map<string, THREE.Sprite>;
  preview: THREE.Points;
  aimRing: THREE.Mesh;
  trail: THREE.Points;
  bursts: Burst[];
}): void {
  for (const hat of state.ballHats.values()) {
    state.scene.remove(hat);
    disposeGroup(hat);
  }
  state.ballHats.clear();
  for (const lbl of state.ballLabels.values()) {
    state.scene.remove(lbl);
    const mat = lbl.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.dispose();
  }
  state.ballLabels.clear();
  for (const b of state.bursts) {
    state.scene.remove(b.sprite);
    (b.sprite.material as THREE.Material).dispose();
  }
  state.bursts = [];
  if (state.course) {
    state.scene.remove(state.course.group);
    disposeCourse(state.course);
  }
  for (const mesh of state.balls.values()) {
    state.scene.remove(mesh);
    mesh.geometry.dispose();
  }
  state.balls.clear();
  for (const sh of state.ballShadows.values()) {
    state.scene.remove(sh);
    sh.geometry.dispose();
    (sh.material as THREE.Material).dispose();
  }
  state.ballShadows.clear();
  state.scene.remove(state.preview);
  state.preview.geometry.dispose();
  (state.preview.material as THREE.Material).dispose();
  state.scene.remove(state.aimRing);
  state.aimRing.geometry.dispose();
  (state.aimRing.material as THREE.Material).dispose();
  state.scene.remove(state.trail);
  state.trail.geometry.dispose();
  (state.trail.material as THREE.Material).dispose();
}

function buildNameTagSprite(name: string, seatColor: number): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  const W = 256;
  const H = 72;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const label = name.trim().slice(0, 12) || 'Player';
  const dotColor = `#${seatColor.toString(16).padStart(6, '0')}`;

  // Pílula escura translúcida + setinha apontando para a bola
  const pillX = 18;
  const pillY = 8;
  const pillW = W - 36;
  const pillH = 42;
  const r = 21;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.82)';
  ctx.beginPath();
  ctx.moveTo(pillX + r, pillY);
  ctx.lineTo(pillX + pillW - r, pillY);
  ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + r);
  ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - r, pillY + pillH);
  ctx.lineTo(W / 2 + 9, pillY + pillH);
  ctx.lineTo(W / 2, pillY + pillH + 13);
  ctx.lineTo(W / 2 - 9, pillY + pillH);
  ctx.lineTo(pillX + r, pillY + pillH);
  ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + r);
  ctx.quadraticCurveTo(pillX, pillY, pillX + r, pillY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = dotColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Bolinha colorida + nome limpo
  ctx.fillStyle = dotColor;
  ctx.beginPath();
  ctx.arc(44, pillY + pillH / 2, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 62, pillY + pillH / 2 + 1, pillW - 60);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  sprite.scale.set(LABEL_WIDTH, LABEL_HEIGHT, 1);
  return sprite;
}

interface BallParts {
  ball: THREE.Mesh;
  shadow: THREE.Mesh;
  hat: THREE.Group | null;
  label: THREE.Sprite | null;
  seat: number;
  skin: string | undefined;
  playerName: string | undefined;
}

function ensureBall(
  state: {
    scene: THREE.Scene;
    balls: Map<string, THREE.Mesh>;
    ballShadows: Map<string, THREE.Mesh>;
    ballHats: Map<string, THREE.Group>;
    ballLabels: Map<string, THREE.Sprite>;
  },
  userId: string,
  seat: number,
  skin?: string,
  playerName?: string,
): BallParts {
  // Roda a cada quadro para cada bola: só refaz quando o jogador muda de visual.
  const known = state.balls.get(userId)?.userData.parts as BallParts | undefined;
  if (known && known.seat === seat && known.skin === skin && known.playerName === playerName) return known;

  const seatColor = SEAT_COLORS[seat % SEAT_COLORS.length]!;
  const cos = parseBallCosmetics(skin);
  const accentHex = resolveAccentHex(cos.color, seatColor);
  const skinKey = `${cos.skin}:${cos.color}:${seatColor}`;
  const hatKey = `${cos.hat}:${accentHex}`;
  const labelKey = `${(playerName ?? '').trim().slice(0, 12)}:${seatColor}`;

  let ball = state.balls.get(userId);
  let shadow = state.ballShadows.get(userId);
  if (!ball || !shadow) {
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 36, 28),
      getBallSkinMaterial(skin, seatColor),
    );
    ball.userData.skinKey = skinKey;
    ball.castShadow = true;
    ball.receiveShadow = true;
    state.scene.add(ball);
    state.balls.set(userId, ball);

    const contactTex = getContactShadowTexture();
    shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(BALL_RADIUS * 2.8, BALL_RADIUS * 2.8),
      new THREE.MeshBasicMaterial({
        map: contactTex ?? undefined,
        color: 0x000000,
        transparent: true,
        opacity: contactTex ? 0.52 : 0.28,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    state.scene.add(shadow);
    state.ballShadows.set(userId, shadow);
  } else if (ball.userData.skinKey !== skinKey) {
    ball.material = getBallSkinMaterial(skin, seatColor);
    ball.userData.skinKey = skinKey;
  }

  let hat = state.ballHats.get(userId) ?? null;
  if ((hat?.userData.hatKey ?? `none:${accentHex}`) !== hatKey) {
    if (hat) {
      state.scene.remove(hat);
      disposeGroup(hat);
      state.ballHats.delete(userId);
      hat = null;
    }
    if (cos.hat !== 'none') {
      hat = buildBallHat(cos.hat, accentHex);
      if (hat) {
        hat.userData.hatKey = hatKey;
        hat.userData.clearance = attachHatClearance(hat);
        state.scene.add(hat);
        state.ballHats.set(userId, hat);
      }
    }
  }

  let label = state.ballLabels.get(userId) ?? null;
  if (playerName && label?.userData.labelKey !== labelKey) {
    if (label) {
      state.scene.remove(label);
      const mat = label.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
      state.ballLabels.delete(userId);
      label = null;
    }
    label = buildNameTagSprite(playerName, seatColor);
    if (label) {
      label.userData.labelKey = labelKey;
      state.scene.add(label);
      state.ballLabels.set(userId, label);
    }
  }

  const parts: BallParts = { ball, shadow, hat, label, seat, skin, playerName };
  ball.userData.parts = parts;
  return parts;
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
  const y = (state.course ? heightAt(state.course.hole, at.x, at.z) : 0) + 0.65;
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

function pointToSegDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const ox = px - (ax + dx * t);
  const oz = pz - (az + dz * t);
  return Math.sqrt(ox * ox + oz * oz);
}

const _previewColA = new THREE.Color();
const _previewColMid = new THREE.Color(0xffe066);
const _previewColHigh = new THREE.Color(0xff5252);

function updatePreview(
  state: {
    preview: THREE.Points;
    previewVisible: boolean;
    aimAngle: number | undefined;
    course: { hole: Hole } | null;
  },
  snap: JolfSnapshot | null,
): void {
  const store = useJolfStore.getState();
  const power = store.aimPower;
  if (!state.course || !snap || power === null || power <= 0) {
    state.preview.visible = false;
    state.previewVisible = false;
    return;
  }
  let me: JolfSnapshot['players'][number] | undefined;
  for (const p of snap.players) if (p.userId === store.context?.userId) me = p;
  if (!me) return;
  const angleRad = state.aimAngle;
  if (angleRad === undefined) return;

  // Mostra apenas o direcionamento inicial curto (sem prever quiques nem trajeto completo!).
  const hole = state.course.hole;
  const dirX = Math.cos(angleRad);
  const dirZ = Math.sin(angleRad);
  const maxLen = 0.7 + power * 3.1;
  const dotSpacing = 0.34;
  const maxDots = Math.min(12, Math.max(2, Math.floor(maxLen / dotSpacing)));
  const attr = state.preview.geometry.attributes.position as THREE.BufferAttribute;

  let drawn = 0;
  for (let i = 1; i <= maxDots; i++) {
    const dist = i * dotSpacing;
    const px = me.ball.x + dirX * dist;
    const pz = me.ball.z + dirZ * dist;
    // Para antes de atravessar qualquer parede (não revela rebote!).
    let hitWall = false;
    for (const w of hole.walls) {
      if (pointToSegDist(px, pz, w.a.x, w.a.z, w.b.x, w.b.z) < BALL_RADIUS + 0.08) {
        hitWall = true;
        break;
      }
    }
    if (hitWall) break;
    attr.setXYZ(drawn++, px, heightAt(hole, px, pz) + BALL_RADIUS + 0.06, pz);
  }

  attr.needsUpdate = true;
  state.preview.geometry.setDrawRange(0, drawn);
  // Cor do indicador reflete a força (verde -> amarelo -> vermelho)
  const mat = state.preview.material as THREE.PointsMaterial;
  if (power < 0.5) {
    _previewColA.setHex(0x6dff8e).lerp(_previewColMid, power * 2);
  } else {
    _previewColA.setHex(0xffe066).lerp(_previewColHigh, (power - 0.5) * 2);
  }
  mat.color.copy(_previewColA);
  state.preview.visible = drawn > 0;
  state.previewVisible = drawn > 0;
}

function buildSoftCircleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.88)');
  g.addColorStop(0.82, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture | null {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.45)');
  g.addColorStop(0.8, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  cachedContactShadowTex = new THREE.CanvasTexture(c);
  cachedContactShadowTex.needsUpdate = true;
  return cachedContactShadowTex;
}
