import { create } from 'zustand';
import type { JolfNoticeKind, JolfSnapshot } from '@jolf/engine';
import { LocalTransport } from '../transport/localTransport';
import {
  StandaloneClientTransport,
  StandaloneHostTransport,
} from '../transport/standaloneP2P';
import {
  GAME_ID,
  TransportError,
  type JolfCommandBody,
  type JolfHostContextState,
  type JolfTransport,
} from '../transport/types';
import { VeyvoxBridgeTransport } from '../transport/veyvoxBridge';
import { setAudioBridge, useJolfPreferences } from './jolfPreferences';

export type CameraMode = 'follow' | 'overview';

export interface RevealedShotEvent {
  id: number;
  userId: string;
  playerName: string;
  outcome: 'holed' | 'water' | JolfNoticeKind;
  /** Limite de tacadas do buraco (só nos avisos de regra). */
  strokeLimit?: number;
}

interface JolfState {
  transport: JolfTransport | null;
  context: JolfHostContextState | null;
  /** Snapshot autoritativo mais recente do servidor (usado para revision e física). */
  snapshot: JolfSnapshot | null;
  /** Snapshot visual exibido pela UI (só avança após a animação da bola terminar). */
  displaySnapshot: JolfSnapshot | null;
  /** True enquanto há uma tacada sendo animada no canvas 3D (ou pausa pós-tacada). */
  animatingShot: boolean;
  /** True enquanto o GameCanvas está montado para conduzir animações. */
  canvasMounted: boolean;
  /** Evento de tacada (água/embocou) ou aviso de regra, revelado no momento certo do 3D. */
  revealedShot: RevealedShotEvent | null;
  loading: boolean;
  /** True quando aberto fora do Veyvox aguardando criar/entrar em sala. */
  standaloneMenu: boolean;
  connecting: boolean;
  disconnectNotice: string | null;
  error: string | null;
  pending: boolean;
  /** Potência atual da mira (0..1) ou null quando não está mirando. */
  aimPower: number | null;
  cameraMode: CameraMode;
  /** Giro contínuo pelos botões de toque: -1 esquerda, 1 direita, 0 parado. */
  cameraSpin: -1 | 0 | 1;
  init: () => Promise<void>;
  createStandaloneRoom: (playerName: string) => Promise<void>;
  joinStandaloneRoom: (playerName: string, roomCode: string) => Promise<void>;
  leaveStandaloneRoom: (notice?: string | null) => void;
  load: () => Promise<void>;
  join: () => Promise<boolean>;
  command: (input: {
    type: string;
    angleRad?: number;
    power?: number;
    name?: string;
    botId?: string;
    skin?: string;
  }) => Promise<void>;
  setAimPower: (power: number | null) => void;
  toggleCameraMode: () => void;
  setCameraSpin: (spin: -1 | 0 | 1) => void;
  setCanvasMounted: (mounted: boolean) => void;
  revealShotOutcome: (event: RevealedShotEvent) => void;
  clearRevealedShot: () => void;
  commitDisplaySnapshot: () => void;
  dispose: () => void;
}

let inFlightLoad: Promise<void> | null = null;
let queuedRefresh = false;
let unsubscribeTransport: (() => void) | null = null;
/** Saída pedida: o `left` no próximo estado não é uma queda a reconectar. */
let leaving = false;
let lastSyncAt = 0;
let lastLoadFailed = false;
let serverClockOffsetMs = 0;

const RESYNC_CHECK_MS = 3_000;
const RESYNC_IDLE_MS = 30_000;

/**
 * O Veyvox mantém o jogo aberto enquanto a chamada reconecta, mas os avisos de
 * jogada desse intervalo se perdem. Pede o estado de novo se o último pedido
 * falhou, se o tempo da vez já venceu sem novidade ou se faz tempo que não lê.
 */
export function needsResync(input: {
  snapshot: Pick<JolfSnapshot, 'turnDeadlineAt'> | null;
  lastLoadFailed: boolean;
  lastSyncAt: number;
  now: number;
  serverClockOffsetMs: number;
}): boolean {
  if (input.lastLoadFailed || input.now - input.lastSyncAt >= RESYNC_IDLE_MS) return true;
  const deadline = input.snapshot?.turnDeadlineAt;
  return !!deadline && input.now + input.serverClockOffsetMs > deadline + RESYNC_CHECK_MS;
}

function isNotMember(e: unknown): boolean {
  return (
    e instanceof TransportError &&
    (e.code === 'jolf_not_member' || /not_member/.test(e.message))
  );
}

function isAlreadyMember(e: unknown): boolean {
  return (
    e instanceof TransportError &&
    (e.code === 'already_member' || /already_member/.test(e.message))
  );
}

function errorCode(e: unknown): string {
  return e instanceof TransportError ? (e.code ?? e.message) : 'load_failed';
}

export const useJolfStore = create<JolfState>((set, get) => {
  const detachTransport = () => {
    unsubscribeTransport?.();
    unsubscribeTransport = null;
    setAudioBridge(null);
    get().transport?.dispose();
  };

  const applyIncomingSnapshot = (
    next: JolfSnapshot,
    extra: Partial<JolfState> = {},
  ) => {
    lastSyncAt = Date.now();
    lastLoadFailed = false;
    if (next.serverNow !== undefined) serverClockOffsetMs = next.serverNow - lastSyncAt;
    const state = get();
    const curDisplay = state.displaySnapshot;
    const shouldHoldForAnimation =
      state.canvasMounted &&
      curDisplay !== null &&
      curDisplay.phase === 'playing' &&
      next.phase !== 'lobby' &&
      (state.animatingShot ||
        (next.lastShot !== null &&
          next.lastShot.id > (curDisplay.lastShot?.id ?? 0) &&
          next.lastShot.holeIndex === curDisplay.holeIndex) ||
        // Aviso de regra pode fechar o buraco sem tacada (tempo esgotado).
        (!!next.lastNotice &&
          next.lastNotice.id > (curDisplay.lastNotice?.id ?? 0) &&
          next.lastNotice.holeIndex === curDisplay.holeIndex));

    if (shouldHoldForAnimation) {
      set({
        ...extra,
        snapshot: next,
        animatingShot: true,
      });
    } else {
      set({
        ...extra,
        snapshot: next,
        displaySnapshot: next,
        animatingShot: false,
      });
    }
  };

  const attachTransport = async (transport: JolfTransport) => {
    detachTransport();
    leaving = false;

    set({
      transport,
      loading: true,
      connecting: true,
      error: null,
      disconnectNotice: null,
    });

    try {
      const ctx = await transport.ready();
      if (transport.storage) {
        void useJolfPreferences.getState().hydrateFromStorage(transport.storage);
      }
      set({
        context: ctx,
        loading: false,
        connecting: false,
        standaloneMenu: false,
      });
    } catch (e) {
      transport.dispose();
      set({
        transport: null,
        context: null,
        loading: false,
        connecting: false,
        error: e instanceof Error ? e.message : 'init_failed',
      });
      return;
    }

    setAudioBridge(transport.audio ?? null);
    const offInvalidated = transport.onInvalidated(() => {
      void get().load();
    });
    const offContext = transport.onContextChanged((context) => set({ context }));
    lastSyncAt = Date.now();
    lastLoadFailed = false;
    const resync =
      transport.mode === 'veyvox'
        ? setInterval(() => {
            const { snapshot } = get();
            const now = Date.now();
            if (needsResync({ snapshot, lastLoadFailed, lastSyncAt, now, serverClockOffsetMs })) {
              void get().load();
            }
          }, RESYNC_CHECK_MS)
        : undefined;
    unsubscribeTransport = () => {
      offInvalidated();
      offContext();
      clearInterval(resync);
    };
    await get().load();
    const snapAfterLoad = get().snapshot;
    const meId = get().context?.userId;
    if (!snapAfterLoad) {
      await get().join();
    } else if (
      snapAfterLoad.phase === 'lobby' &&
      meId &&
      !snapAfterLoad.players.some((p) => p.userId === meId && !p.left)
    ) {
      await get().join();
    }
  };

  return {
    transport: null,
    context: null,
    snapshot: null,
    displaySnapshot: null,
    animatingShot: false,
    canvasMounted: false,
    revealedShot: null,
    loading: true,
    standaloneMenu: false,
    connecting: false,
    disconnectNotice: null,
    error: null,
    pending: false,
    aimPower: null,
    cameraMode: 'follow',
    cameraSpin: 0,

    init: async () => {
      if (get().transport || get().standaloneMenu) return;
      const params = new URLSearchParams(window.location.search);
      if (params.has('local')) {
        await attachTransport(new LocalTransport());
        return;
      }
      if (window.parent === window) {
        // Standalone no navegador (GitHub Pages / dev): mostra tela de sala com código (padrão Juno).
        set({ loading: false, standaloneMenu: true });
        return;
      }
      await attachTransport(new VeyvoxBridgeTransport());
    },

    createStandaloneRoom: async (playerName) => {
      const transport = new StandaloneHostTransport({
        playerName,
        onLeave: () => get().leaveStandaloneRoom(null),
      });
      await attachTransport(transport);
    },

    joinStandaloneRoom: async (playerName, roomCode) => {
      const transport = new StandaloneClientTransport({
        playerName,
        roomCode,
        onHostDisconnected: () =>
          get().leaveStandaloneRoom('O anfitrião desconectou da sala.'),
        onLeave: () => get().leaveStandaloneRoom(null),
      });
      await attachTransport(transport);
    },

    leaveStandaloneRoom: (notice = null) => {
      detachTransport();
      set({
        transport: null,
        context: null,
        snapshot: null,
        displaySnapshot: null,
        animatingShot: false,
        revealedShot: null,
        loading: false,
        connecting: false,
        standaloneMenu: true,
        disconnectNotice: notice,
        error: null,
        aimPower: null,
      });
    },

    join: async () => {
      const { transport } = get();
      if (!transport) return false;
      set({ pending: true });
      try {
        const next = await transport.sendCommand({ type: 'join', gameId: GAME_ID });
        applyIncomingSnapshot(next, { pending: false, error: null });
        return true;
      } catch (e) {
        set({ pending: false });
        if (isAlreadyMember(e)) {
          await get().load();
          if (get().snapshot) return true;
        }
        set({ error: errorCode(e) });
        return false;
      }
    },

    load: async () => {
      const { transport } = get();
      if (!transport || leaving) return;
      if (inFlightLoad) {
        queuedRefresh = true;
        return inFlightLoad;
      }
      if (!get().snapshot) set({ loading: true });
      inFlightLoad = (async () => {
        try {
          const next = await transport.readState();
          const prev = get().snapshot;
          if (!prev || next.revision >= prev.revision) {
            applyIncomingSnapshot(next, { loading: false, error: null });
          } else {
            lastSyncAt = Date.now();
            lastLoadFailed = false;
            set({ loading: false, error: null });
          }
          const meId = get().context?.userId;
          const cur = get().snapshot;
          if (cur && meId && cur.phase === 'playing') {
            const mine = cur.players.find((p) => p.userId === meId);
            // Só tenta reconectar quem JÁ era jogador da partida e saiu; espectadores assistem direto!
            if (mine && mine.left && !leaving) {
              void get().join();
            }
          }
        } catch (e) {
          if (
            e instanceof TransportError &&
            // game_crashed (Veyvox 1.18+): o processo do jogo caiu e levou a sala junto.
            (e.code === 'game_room_not_found' || e.code === 'game_crashed' || e.status === 404)
          ) {
            transport.leaveRoom();
            return;
          }
          lastLoadFailed = true;
          set({
            error: e instanceof TransportError ? (e.code ?? e.message) : 'load_failed',
            loading: false,
          });
        } finally {
          inFlightLoad = null;
          if (queuedRefresh) {
            queuedRefresh = false;
            void get().load();
          }
        }
      })();
      return inFlightLoad;
    },

    command: async (input) => {
      const { transport, snapshot } = get();
      if (!transport || !snapshot) return;
      const body: JolfCommandBody = {
        type: input.type,
        gameId: GAME_ID,
        revision: snapshot.revision,
        ...(input.angleRad !== undefined ? { angleRad: input.angleRad } : {}),
        ...(input.power !== undefined ? { power: input.power } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.skin !== undefined ? { skin: input.skin } : {}),
        ...(input.botId !== undefined ? { botId: input.botId } : {}),
      };
      if (input.type === 'leave') leaving = true;
      set({ pending: true, error: null });
      try {
        const next = await transport.sendCommand(body);
        const prev = get().snapshot;
        if (!prev || next.revision >= prev.revision) {
          applyIncomingSnapshot(next, { aimPower: null });
        }
        set({ pending: false, error: null });
      } catch (e) {
        set({
          pending: false,
          error: errorCode(e),
        });
        if (isNotMember(e) && input.type !== 'leave') {
          const joined = await get().join();
          if (joined) return;
        }
        void get().load();
      }
    },

    setAimPower: (power) => set({ aimPower: power }),

    toggleCameraMode: () =>
      set((s) => ({ cameraMode: s.cameraMode === 'follow' ? 'overview' : 'follow' })),

    setCameraSpin: (cameraSpin) => set({ cameraSpin }),

    setCanvasMounted: (mounted) =>
      set((s) =>
        mounted
          ? { canvasMounted: true }
          : {
              canvasMounted: false,
              displaySnapshot: s.snapshot,
              animatingShot: false,
            },
      ),

    revealShotOutcome: (event) => set({ revealedShot: event }),

    clearRevealedShot: () => set({ revealedShot: null }),

    commitDisplaySnapshot: () =>
      set((s) => ({
        displaySnapshot: s.snapshot,
        animatingShot: false,
      })),

    dispose: () => {
      detachTransport();
      leaving = false;
      set({
        transport: null,
        context: null,
        snapshot: null,
        displaySnapshot: null,
        animatingShot: false,
        revealedShot: null,
        standaloneMenu: false,
        connecting: false,
      });
    },
  };
});
