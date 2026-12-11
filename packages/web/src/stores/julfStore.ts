import { create } from 'zustand';
import type { JulfSnapshot } from '@julf/engine';
import { LocalTransport } from '../transport/localTransport';
import {
  GAME_ID,
  TransportError,
  type JulfCommandBody,
  type JulfHostContextState,
  type JulfTransport,
} from '../transport/types';
import { VeyvoxBridgeTransport } from '../transport/veyvoxBridge';

interface JulfState {
  transport: JulfTransport | null;
  context: JulfHostContextState | null;
  snapshot: JulfSnapshot | null;
  loading: boolean;
  error: string | null;
  pending: boolean;
  /** Potência atual da mira (0..1) ou null quando não está mirando. */
  aimPower: number | null;
  init: () => Promise<void>;
  load: () => Promise<void>;
  join: () => Promise<boolean>;
  command: (input: {
    type: string;
    angleRad?: number;
    power?: number;
  }) => Promise<void>;
  setAimPower: (power: number | null) => void;
  dispose: () => void;
}

let inFlightLoad: Promise<void> | null = null;
let queuedRefresh = false;
let unsubscribeInvalidated: (() => void) | null = null;

function isNotMember(e: unknown): boolean {
  // Só o código/mensagem de não-membro (403 genérico também é not_host etc).
  return (
    e instanceof TransportError &&
    (e.code === 'julf_not_member' || /not_member/.test(e.message))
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

export const useJulfStore = create<JulfState>((set, get) => ({
  transport: null,
  context: null,
  snapshot: null,
  loading: true,
  error: null,
  pending: false,
  aimPower: null,

  init: async () => {
    if (get().transport) return;
    const transport: JulfTransport =
      window.parent === window || new URLSearchParams(window.location.search).has('local')
        ? new LocalTransport()
        : new VeyvoxBridgeTransport();
    set({ transport });
    try {
      const ctx = await transport.ready();
      set({ context: ctx, loading: false });
    } catch (e) {
      set({
        loading: false,
        error: e instanceof Error ? e.message : 'init_failed',
      });
      return;
    }
    unsubscribeInvalidated = transport.onInvalidated(() => {
      void get().load();
    });
    await get().load();
    // Sem snapshot, tenta entrar explicitamente — NÃO depende do texto do
    // erro: no host real, códigos julf_* podem chegar como erro genérico
    // (o 2º jogador ficaria preso no loading se dependêssemos do código).
    if (!get().snapshot) {
      await get().join();
    }
  },

  join: async () => {
    const { transport } = get();
    if (!transport) return false;
    set({ pending: true });
    try {
      const next = await transport.sendCommand({ type: 'join', gameId: GAME_ID });
      set({ snapshot: next, pending: false, error: null });
      return true;
    } catch (e) {
      set({ pending: false });
      // Já é membro (ex.: criador cuja 1ª leitura falhou): recarregar resolve.
      if (isAlreadyMember(e)) {
        await get().load();
        if (get().snapshot) return true;
      }
      // O erro do JOIN é o acionável (voz/lotação/já começou): preserva-o.
      set({ error: errorCode(e) });
      return false;
    }
  },

  load: async () => {
    const { transport } = get();
    if (!transport) return;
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
          set({ snapshot: next, loading: false, error: null });
        } else {
          set({ loading: false, error: null });
        }
        // Reentrada automática: snapshot lido com sucesso mas eu estou
        // marcado `left` (saí da voz / poda do tick) jogando — a engine
        // aceita a volta, então chamamos join em vez de virar espectador.
        const meId = get().context?.userId;
        const cur = get().snapshot;
        if (cur && meId && cur.phase === 'playing') {
          const mine = cur.players.find((p) => p.userId === meId);
          if (!mine || mine.left) {
            void get().join();
          }
        }
      } catch (e) {
        if (e instanceof TransportError && (e.code === 'game_room_not_found' || e.status === 404)) {
          transport.leaveRoom();
          return;
        }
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
    const body: JulfCommandBody = {
      type: input.type,
      gameId: GAME_ID,
      revision: snapshot.revision,
      ...(input.angleRad !== undefined ? { angleRad: input.angleRad } : {}),
      ...(input.power !== undefined ? { power: input.power } : {}),
    };
    set({ pending: true, error: null });
    try {
      const next = await transport.sendCommand(body);
      const prev = get().snapshot;
      // Guarda de revisão também no command (um load mais novo pode ter
      // chegado antes da resposta): snapshot nunca regride.
      if (!prev || next.revision >= prev.revision) {
        set({ snapshot: next, aimPower: null });
      }
      set({ pending: false, error: null });
    } catch (e) {
      set({
        pending: false,
        error: errorCode(e),
      });
      // Saiu com "leave"? Nunca reentrar automaticamente por causa dele.
      if (isNotMember(e) && input.type !== 'leave') {
        const joined = await get().join();
        if (joined) return;
      }
      void get().load();
    }
  },

  setAimPower: (power) => set({ aimPower: power }),

  dispose: () => {
    unsubscribeInvalidated?.();
    unsubscribeInvalidated = null;
    get().transport?.dispose();
    set({ transport: null, context: null, snapshot: null });
  },
}));
