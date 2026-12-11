import {
  chooseBotShot,
  generateHole,
  JulfMatch,
  type JulfPerson,
  type JulfSnapshot,
} from '@julf/engine';
import { Peer, type DataConnection } from 'peerjs';
import {
  estimateLastShotAnimMs,
  parseCommandBody,
  toTransportError,
} from './localTransport';
import {
  TransportError,
  type JulfCommandBody,
  type JulfHostContextState,
  type JulfTransport,
} from './types';

/**
 * Transporte P2P standalone (GitHub Pages / navegador fora do Veyvox),
 * no mesmo padrão do Juno:
 * - O anfitrião roda a `JulfMatch` autoritativa no navegador, gera um código
 *   de sala de 6 letras (`veyvox-jolf-<CODIGO>`), aceita amigos via PeerJS
 *   WebRTC DataChannels e roda a IA de até 6 bots/jogadores.
 * - Clientes entram usando o código da sala (ou link `?room=CODIGO`) e
 *   enviam comandos/recebem invalidações do anfitrião.
 */

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'veyvox-jolf-';

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[bytes[i]! % ROOM_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export interface P2PChannel {
  readonly peerId: string;
  send(data: unknown): void;
  onData(cb: (data: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

export interface P2PNetworkAdapter {
  openHost(peerId: string, onConnection: (channel: P2PChannel) => void): Promise<{ close(): void }>;
  connectToHost(hostPeerId: string): Promise<P2PChannel>;
}

function wrapDataConnection(conn: DataConnection): P2PChannel {
  return {
    peerId: conn.peer,
    send: (data) => {
      if (conn.open) conn.send(data);
    },
    onData: (cb) => {
      conn.on('data', cb);
    },
    onClose: (cb) => {
      conn.on('close', cb);
      conn.on('error', cb);
    },
    close: () => {
      conn.close();
    },
  };
}

export const defaultPeerJsAdapter: P2PNetworkAdapter = {
  openHost: (peerId, onConnection) =>
    new Promise((resolve, reject) => {
      const peer = new Peer(peerId);
      let settled = false;
      peer.on('open', () => {
        if (settled) return;
        settled = true;
        resolve({ close: () => peer.destroy() });
      });
      peer.on('connection', (conn) => {
        conn.on('open', () => onConnection(wrapDataConnection(conn)));
      });
      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      });
    }),
  connectToHost: (hostPeerId) =>
    new Promise((resolve, reject) => {
      const peer = new Peer();
      let settled = false;
      peer.on('open', () => {
        const conn = peer.connect(hostPeerId, { reliable: true });
        conn.on('open', () => {
          if (settled) return;
          settled = true;
          const wrapped = wrapDataConnection(conn);
          resolve({
            ...wrapped,
            close: () => {
              conn.close();
              peer.destroy();
            },
          });
        });
        conn.on('error', (err) => {
          if (!settled) {
            settled = true;
            peer.destroy();
            reject(err);
          }
        });
      });
      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          peer.destroy();
          reject(err);
        }
      });
    }),
};

type P2PWireRequest =
  | { type: 'hello'; name: string }
  | { type: 'read'; requestId: string }
  | { type: 'command'; requestId: string; body: JulfCommandBody };

type P2PWireResponse =
  | { type: 'welcome'; userId: string }
  | { type: 'invalidated' }
  | { type: 'response'; requestId: string; ok: true; data: JulfSnapshot }
  | { type: 'response'; requestId: string; ok: false; error: string; status: number; code?: string };

interface ConnectedGuest {
  person: JulfPerson;
  channel: P2PChannel;
}

export class StandaloneHostTransport implements JulfTransport {
  readonly mode = 'standalone' as const;
  readonly roomCode: string;
  private readonly hostPerson: JulfPerson;
  private readonly context: JulfHostContextState;
  private readonly match: JulfMatch;
  private readonly guests = new Map<P2PChannel, ConnectedGuest>();
  private readonly invalidationListeners = new Set<() => void>();
  private readonly contextListeners = new Set<(ctx: JulfHostContextState) => void>();
  private hostPeerHandle: { close(): void } | null = null;
  private readyPromise: Promise<JulfHostContextState>;
  private guestSeq = 0;
  private disposed = false;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private onLeaveCallback?: () => void;

  constructor(options: {
    playerName: string;
    roomCode?: string;
    locale?: string;
    adapter?: P2PNetworkAdapter;
    onLeave?: () => void;
  }) {
    this.roomCode = normalizeRoomCode(options.roomCode || generateRoomCode());
    this.onLeaveCallback = options.onLeave;
    const cleanName = options.playerName.trim().slice(0, 24) || 'Host';
    this.hostPerson = { userId: 'host', name: cleanName };
    this.context = {
      mode: 'standalone',
      userId: this.hostPerson.userId,
      username: cleanName,
      displayName: cleanName,
      avatarUrl: null,
      roomId: this.roomCode,
      roomCode: this.roomCode,
      channelId: this.roomCode,
      spaceId: 'standalone',
      locale: options.locale || (typeof navigator !== 'undefined' ? navigator.language : 'pt-BR'),
      reducedMotion: false,
      audio: { deafened: false, sfxVolume: 0.8 },
      focused: true,
      capabilities: { ranking: false, bots: true },
    };

    this.match = new JulfMatch(this.roomCode, this.roomCode, this.hostPerson, {
      now: () => Date.now(),
      present: () => true,
      changed: () => this.broadcastInvalidated(),
    });

    const adapter = options.adapter ?? defaultPeerJsAdapter;
    this.readyPromise = new Promise<JulfHostContextState>((resolve) => {
      const timeout = setTimeout(() => {
        // Se o broker PeerJS estiver indisponível, ainda permite jogar solo com bots!
        resolve(this.context);
      }, 6_000);

      void adapter
        .openHost(`${PEER_PREFIX}${this.roomCode}`, (ch) => this.handleGuestChannel(ch))
        .then((handle) => {
          clearTimeout(timeout);
          if (this.disposed) {
            handle.close();
          } else {
            this.hostPeerHandle = handle;
          }
          resolve(this.context);
        })
        .catch(() => {
          clearTimeout(timeout);
          resolve(this.context);
        });
    });

    this.tickTimer = setInterval(() => {
      if (this.disposed) return;
      this.match.tick();
      this.scheduleBotIfNeeded();
    }, 1000);
  }

  private handleGuestChannel(channel: P2PChannel): void {
    if (this.disposed) {
      channel.close();
      return;
    }
    channel.onData((raw) => {
      const msg = raw as P2PWireRequest | null;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'hello') {
        const name = String(msg.name || 'Player').trim().slice(0, 24) || 'Player';
        const userId = `p2p-${++this.guestSeq}`;
        const person: JulfPerson = { userId, name };
        this.guests.set(channel, { person, channel });
        channel.send({ type: 'welcome', userId } satisfies P2PWireResponse);
        try {
          this.match.command(person, { type: 'join' });
        } catch {
          // Pode já estar cheia ou iniciada; o cliente lerá o erro no read/join.
        }
        return;
      }

      const guest = this.guests.get(channel);
      if (!guest) return;

      if (msg.type === 'read') {
        try {
          const data = this.match.read(guest.person);
          channel.send({
            type: 'response',
            requestId: msg.requestId,
            ok: true,
            data,
          } satisfies P2PWireResponse);
        } catch (e) {
          const err = toTransportError(e);
          channel.send({
            type: 'response',
            requestId: msg.requestId,
            ok: false,
            error: err.message,
            status: err.status,
            code: err.code,
          } satisfies P2PWireResponse);
        }
        return;
      }

      if (msg.type === 'command') {
        try {
          const cmd = parseCommandBody(msg.body);
          const data = this.match.command(guest.person, cmd);
          this.scheduleBotIfNeeded();
          channel.send({
            type: 'response',
            requestId: msg.requestId,
            ok: true,
            data,
          } satisfies P2PWireResponse);
        } catch (e) {
          const err = toTransportError(e);
          channel.send({
            type: 'response',
            requestId: msg.requestId,
            ok: false,
            error: err.message,
            status: err.status,
            code: err.code,
          } satisfies P2PWireResponse);
        }
      }
    });

    channel.onClose(() => {
      const guest = this.guests.get(channel);
      if (!guest) return;
      this.guests.delete(channel);
      try {
        this.match.command(guest.person, { type: 'leave' });
        this.scheduleBotIfNeeded();
      } catch {
        /* ignore */
      }
    });
  }

  private broadcastInvalidated(): void {
    for (const l of this.invalidationListeners) l();
    for (const guest of this.guests.values()) {
      guest.channel.send({ type: 'invalidated' } satisfies P2PWireResponse);
    }
  }

  private isBotTurn(snap: JulfSnapshot): boolean {
    if (snap.phase !== 'playing' || !snap.currentPlayerId) return false;
    const cur = snap.players.find((p) => p.userId === snap.currentPlayerId);
    return !!cur?.isBot;
  }

  private scheduleBotIfNeeded(): void {
    if (this.botTimer || this.disposed) return;
    const snap = this.match.snapshot();
    if (!this.isBotTurn(snap)) return;
    const delay = estimateLastShotAnimMs(snap);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.disposed) return;
      const curSnap = this.match.snapshot();
      if (!this.isBotTurn(curSnap) || !curSnap.holeSeed || !curSnap.currentPlayerId) return;
      const bot = curSnap.players.find((p) => p.userId === curSnap.currentPlayerId);
      if (!bot) return;
      const hole = generateHole(curSnap.holeSeed, curSnap.holeIndex).hole;
      const otherBalls = curSnap.players
        .filter(
          (q) =>
            q.userId !== bot.userId &&
            !q.left &&
            q.holeStrokes > 0 &&
            !q.holedHole &&
            !q.pickedUpHole,
        )
        .map((q) => ({ userId: q.userId, pos: { ...q.ball } }));
      const shot = chooseBotShot(
        hole,
        bot.ball,
        `${curSnap.holeSeed}:${bot.userId}:${bot.name}:${curSnap.revision}`,
        otherBalls,
      );
      try {
        this.match.command(
          { userId: bot.userId, name: bot.name },
          {
            type: 'shoot',
            revision: curSnap.revision,
            angleRad: shot.angleRad,
            power: shot.power,
          },
        );
      } catch {
        /* ignora corrida de revisão */
      }
      this.scheduleBotIfNeeded();
    }, delay);
  }

  ready(): Promise<JulfHostContextState> {
    return this.readyPromise;
  }

  getContext(): JulfHostContextState | null {
    return this.context;
  }

  async readState(): Promise<JulfSnapshot> {
    try {
      return this.match.read(this.hostPerson);
    } catch (e) {
      throw toTransportError(e);
    }
  }

  async sendCommand(body: JulfCommandBody): Promise<JulfSnapshot> {
    try {
      const snapshot = this.match.command(this.hostPerson, parseCommandBody(body));
      this.scheduleBotIfNeeded();
      return snapshot;
    } catch (e) {
      throw toTransportError(e);
    }
  }

  onInvalidated(listener: () => void): () => void {
    this.invalidationListeners.add(listener);
    return () => {
      this.invalidationListeners.delete(listener);
    };
  }

  onContextChanged(listener: (ctx: JulfHostContextState) => void): () => void {
    this.contextListeners.add(listener);
    return () => {
      this.contextListeners.delete(listener);
    };
  }

  leaveRoom(): void {
    this.dispose();
    this.onLeaveCallback?.();
  }

  minimize(): void {}

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.botTimer) clearTimeout(this.botTimer);
    for (const g of this.guests.values()) g.channel.close();
    this.guests.clear();
    this.hostPeerHandle?.close();
    this.hostPeerHandle = null;
    this.invalidationListeners.clear();
    this.contextListeners.clear();
  }
}

export class StandaloneClientTransport implements JulfTransport {
  readonly mode = 'standalone' as const;
  readonly roomCode: string;
  private context: JulfHostContextState | null = null;
  private channel: P2PChannel | null = null;
  private readonly invalidationListeners = new Set<() => void>();
  private readonly contextListeners = new Set<(ctx: JulfHostContextState) => void>();
  private readonly pending = new Map<
    string,
    {
      resolve: (snap: JulfSnapshot) => void;
      reject: (err: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private nextReq = 1;
  private disposed = false;
  private readyPromise: Promise<JulfHostContextState>;
  private onHostDisconnected?: () => void;
  private onLeaveCallback?: () => void;

  constructor(options: {
    playerName: string;
    roomCode: string;
    locale?: string;
    adapter?: P2PNetworkAdapter;
    onHostDisconnected?: () => void;
    onLeave?: () => void;
  }) {
    this.roomCode = normalizeRoomCode(options.roomCode);
    this.onHostDisconnected = options.onHostDisconnected;
    this.onLeaveCallback = options.onLeave;
    const cleanName = options.playerName.trim().slice(0, 24) || 'Player';
    const adapter = options.adapter ?? defaultPeerJsAdapter;

    this.readyPromise = new Promise<JulfHostContextState>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new TransportError('Connection to host timed out', 504, 'connect_timeout')),
        15_000,
      );
      void adapter
        .connectToHost(`${PEER_PREFIX}${this.roomCode}`)
        .then((ch) => {
          if (this.disposed) {
            ch.close();
            clearTimeout(timeout);
            reject(new Error('Disposed'));
            return;
          }
          this.channel = ch;
          ch.onData((raw) => {
            const msg = raw as P2PWireResponse | null;
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'welcome') {
              clearTimeout(timeout);
              this.context = {
                mode: 'standalone',
                userId: msg.userId,
                username: cleanName,
                displayName: cleanName,
                avatarUrl: null,
                roomId: this.roomCode,
                roomCode: this.roomCode,
                channelId: this.roomCode,
                spaceId: 'standalone',
                locale:
                  options.locale || (typeof navigator !== 'undefined' ? navigator.language : 'pt-BR'),
                reducedMotion: false,
                audio: { deafened: false, sfxVolume: 0.8 },
                focused: true,
                capabilities: { ranking: false, bots: true },
              };
              resolve(this.context);
              for (const l of this.contextListeners) l(this.context);
              return;
            }
            if (msg.type === 'invalidated') {
              for (const l of this.invalidationListeners) l();
              return;
            }
            if (msg.type === 'response') {
              const p = this.pending.get(msg.requestId);
              if (!p) return;
              this.pending.delete(msg.requestId);
              clearTimeout(p.timer);
              if (msg.ok) p.resolve(msg.data);
              else p.reject(new TransportError(msg.error, msg.status, msg.code));
            }
          });
          ch.onClose(() => {
            if (!this.disposed) {
              this.onHostDisconnected?.();
            }
          });
          ch.send({ type: 'hello', name: cleanName } satisfies P2PWireRequest);
        })
        .catch((err) => {
          clearTimeout(timeout);
          reject(err instanceof Error ? err : new Error('Failed to connect to host'));
        });
    });
  }

  private request(
    msg: { type: 'read' } | { type: 'command'; body: JulfCommandBody },
  ): Promise<JulfSnapshot> {
    if (!this.channel || this.disposed) {
      return Promise.reject(new TransportError('Disconnected from host', 0));
    }
    const requestId = `p2p_${this.nextReq++}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new TransportError('Host did not respond', 504));
      }, 10_000);
      this.pending.set(requestId, { resolve, reject, timer });
      this.channel!.send({ ...msg, requestId });
    });
  }

  ready(): Promise<JulfHostContextState> {
    return this.readyPromise;
  }

  getContext(): JulfHostContextState | null {
    return this.context;
  }

  readState(): Promise<JulfSnapshot> {
    return this.request({ type: 'read' });
  }

  sendCommand(body: JulfCommandBody): Promise<JulfSnapshot> {
    return this.request({ type: 'command', body });
  }

  onInvalidated(listener: () => void): () => void {
    this.invalidationListeners.add(listener);
    return () => {
      this.invalidationListeners.delete(listener);
    };
  }

  onContextChanged(listener: (ctx: JulfHostContextState) => void): () => void {
    this.contextListeners.add(listener);
    return () => {
      this.contextListeners.delete(listener);
    };
  }

  leaveRoom(): void {
    this.dispose();
    this.onLeaveCallback?.();
  }

  minimize(): void {}

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.channel?.close();
    this.channel = null;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new TransportError('Disconnected', 0));
    }
    this.pending.clear();
    this.invalidationListeners.clear();
    this.contextListeners.clear();
  }
}
