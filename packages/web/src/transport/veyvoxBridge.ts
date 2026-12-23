import { isJolfRejection, type JolfRejection, type JolfSnapshot } from '@jolf/engine';
import {
  TransportError,
  type JolfCommandBody,
  type JolfHostContextState,
  type JolfRankingEntry,
  type JolfRankingPage,
  type JolfStorageBridge,
  type JolfTransport,
} from './types';

/**
 * Bridge iframe <-> host do Veyvox, adaptada da bridge do Juno
 * (protocolVersion 1): api_request/api_response para state+command,
 * invalidação via ws do host, leave/minimize, storage e ranking.
 */

interface HostInitMessage {
  type: 'host:init';
  protocolVersion: 1;
  gameId: string;
  version: string;
  roomId: string;
  channelId: string;
  spaceId: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  locale: string;
  reducedMotion: boolean;
  audio: { deafened: boolean; sfxVolume: number };
  focused: boolean;
  capabilities: { ranking?: boolean; bots?: boolean };
}

/** O ranking do host traz `user.avatar` cru: nome de arquivo enviado ou URL. */
interface HostRankingEntry extends Omit<JolfRankingEntry, 'user'> {
  user: { id: string; username: string; displayName: string | null; avatar: string | null };
}

function toRankingEntry(entry: HostRankingEntry): JolfRankingEntry {
  const { avatar, ...user } = entry.user;
  const avatarUrl = !avatar || /^(https?:\/\/|\/)/.test(avatar) ? avatar : `/api/uploads/${avatar}`;
  return { ...entry, user: { ...user, avatarUrl } };
}

type HostMessage =
  | HostInitMessage
  | { type: 'host:ws_invalidated'; channelId: string; gameId: string; roomId?: string }
  | { type: 'host:audio_changed'; deafened: boolean; sfxVolume: number }
  | { type: 'host:focus_changed'; focused: boolean }
  | { type: 'host:locale_changed'; locale: string }
  | {
      type: 'host:api_response';
      requestId: string;
      ok: boolean;
      status: number;
      data?: unknown;
      error?: string;
      code?: string;
    }
  | {
      type: 'host:storage_response';
      requestId: string;
      key: string;
      value: string | null;
    };

interface PendingApi {
  resolve: (data: unknown) => void;
  reject: (err: TransportError) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface PendingStorage {
  resolve: (value: string | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

const REQUEST_TIMEOUT_MS = 15_000;

export class VeyvoxBridgeTransport implements JolfTransport {
  readonly mode = 'veyvox' as const;
  private context: JolfHostContextState | null = null;
  private readyPromise: Promise<JolfHostContextState>;
  private resolveReady!: (ctx: JolfHostContextState) => void;
  private rejectReady!: (err: Error) => void;
  private nextRequestId = 1;
  private readonly pendingApi = new Map<string, PendingApi>();
  private readonly pendingStorage = new Map<string, PendingStorage>();
  private readonly invalidationListeners = new Set<() => void>();
  private readonly contextListeners = new Set<(ctx: JolfHostContextState) => void>();
  private readonly hostWindow: Window;
  private readonly targetWindow: Window;
  private disposed = false;

  constructor(hostWindow: Window = window, targetWindow: Window = window.parent) {
    this.hostWindow = hostWindow;
    this.targetWindow = targetWindow;
    this.readyPromise = new Promise<JolfHostContextState>((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    this.hostWindow.addEventListener('message', this.handleMessage);
    this.post({ type: 'game:ready', protocolVersion: 1 });
  }

  private post(message: Record<string, unknown>): void {
    if (this.disposed) return;
    this.targetWindow.postMessage(message, '*');
  }

  private readonly handleMessage = (event: MessageEvent): void => {
    if (this.disposed) return;
    if (event.source !== this.targetWindow) return;
    const msg = event.data as HostMessage | null;
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'host:init': {
        this.context = {
          mode: 'veyvox',
          userId: msg.user.id,
          username: msg.user.username,
          displayName: msg.user.displayName,
          avatarUrl: msg.user.avatarUrl,
          roomId: msg.roomId,
          channelId: msg.channelId,
          spaceId: msg.spaceId,
          locale: msg.locale,
          reducedMotion: msg.reducedMotion,
          audio: { ...msg.audio },
          focused: msg.focused,
          capabilities: {
            ranking: msg.capabilities.ranking === true,
            bots: msg.capabilities.bots === true,
          },
        };
        this.resolveReady(this.context);
        this.emitContext();
        break;
      }
      case 'host:ws_invalidated': {
        if (this.context && (!msg.roomId || msg.roomId === this.context.roomId)) {
          for (const listener of this.invalidationListeners) listener();
        }
        break;
      }
      case 'host:audio_changed': {
        if (this.context) {
          this.context = {
            ...this.context,
            audio: { deafened: msg.deafened, sfxVolume: msg.sfxVolume },
          };
          this.emitContext();
        }
        break;
      }
      case 'host:focus_changed': {
        if (this.context) {
          this.context = { ...this.context, focused: msg.focused };
          this.emitContext();
        }
        break;
      }
      case 'host:locale_changed': {
        if (this.context) {
          this.context = { ...this.context, locale: msg.locale };
          this.emitContext();
        }
        break;
      }
      case 'host:api_response': {
        const pending = this.pendingApi.get(msg.requestId);
        if (!pending) return;
        this.pendingApi.delete(msg.requestId);
        clearTimeout(pending.timer);
        if (msg.ok) {
          pending.resolve(msg.data);
        } else {
          pending.reject(new TransportError(msg.error || 'Request failed', msg.status, msg.code));
        }
        break;
      }
      case 'host:storage_response': {
        const pending = this.pendingStorage.get(msg.requestId);
        if (!pending) return;
        this.pendingStorage.delete(msg.requestId);
        clearTimeout(pending.timer);
        pending.resolve(msg.value);
        break;
      }
    }
  };

  private emitContext(): void {
    if (!this.context) return;
    for (const listener of this.contextListeners) listener(this.context);
  }

  private apiRequest<T>(
    endpoint: 'state' | 'command' | 'ranking',
    method: 'GET' | 'POST',
    body?: unknown,
    query?: Record<string, string>,
  ): Promise<T> {
    if (this.disposed) return Promise.reject(new TransportError('Transport disposed', 0));
    const requestId = `req_${this.nextRequestId++}`;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingApi.delete(requestId);
        reject(new TransportError('Request timeout', 504));
      }, REQUEST_TIMEOUT_MS);
      this.pendingApi.set(requestId, {
        resolve: (data) => resolve(data as T),
        reject,
        timer,
      });
      this.post({
        type: 'game:api_request',
        requestId,
        endpoint,
        method,
        ...(query !== undefined ? { query } : {}),
        ...(body !== undefined ? { body } : {}),
      });
    });
  }

  readonly storage: JolfStorageBridge = {
    get: (key: string): Promise<string | null> => {
      if (this.disposed) return Promise.resolve(null);
      const requestId = `stg_${this.nextRequestId++}`;
      return new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => {
          this.pendingStorage.delete(requestId);
          resolve(null);
        }, 5_000);
        this.pendingStorage.set(requestId, { resolve, timer });
        this.post({ type: 'game:storage_get', requestId, key });
      });
    },
    set: (key: string, value: string | null): Promise<void> => {
      this.post({ type: 'game:storage_set', key, value });
      return Promise.resolve();
    },
  };

  ready(): Promise<JolfHostContextState> {
    return this.readyPromise;
  }

  getContext(): JolfHostContextState | null {
    return this.context;
  }

  readState(): Promise<JolfSnapshot> {
    return this.apiRequest<JolfSnapshot>('state', 'GET');
  }

  async sendCommand(body: JolfCommandBody): Promise<JolfSnapshot> {
    const result = await this.apiRequest<JolfSnapshot | JolfRejection>('command', 'POST', body);
    if (isJolfRejection(result)) {
      throw new TransportError(result.rejected, result.status, result.rejected);
    }
    return result;
  }

  async readRanking(limit: number, offset: number): Promise<JolfRankingPage> {
    const page = await this.apiRequest<{ entries: HostRankingEntry[]; total: number; me: HostRankingEntry }>(
      'ranking',
      'GET',
      undefined,
      { limit: String(limit), offset: String(offset) },
    );
    return {
      total: page.total,
      entries: page.entries.map(toRankingEntry),
      me: toRankingEntry(page.me),
    };
  }

  onInvalidated(listener: () => void): () => void {
    this.invalidationListeners.add(listener);
    return () => {
      this.invalidationListeners.delete(listener);
    };
  }

  onContextChanged(listener: (ctx: JolfHostContextState) => void): () => void {
    this.contextListeners.add(listener);
    return () => {
      this.contextListeners.delete(listener);
    };
    }

  leaveRoom(): void {
    this.post({ type: 'game:leave_room' });
  }

  minimize(): void {
    this.post({ type: 'game:minimize' });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.hostWindow.removeEventListener('message', this.handleMessage);
    for (const [, pending] of this.pendingApi) {
      clearTimeout(pending.timer);
      pending.reject(new TransportError('Transport disposed', 0));
    }
    this.pendingApi.clear();
    for (const [, pending] of this.pendingStorage) {
      clearTimeout(pending.timer);
      pending.resolve(null);
    }
    this.pendingStorage.clear();
    this.invalidationListeners.clear();
    this.contextListeners.clear();
    this.rejectReady(new Error('Transport disposed'));
  }
}
