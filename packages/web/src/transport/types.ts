import type { JulfSnapshot } from '@julf/engine';

export const GAME_ID = 'julf';

export interface JulfHostContextState {
  mode: 'veyvox' | 'local' | 'standalone';
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  roomId: string;
  roomCode?: string;
  channelId: string;
  spaceId: string;
  locale: string;
  reducedMotion: boolean;
  audio: {
    deafened: boolean;
    sfxVolume: number;
  };
  focused: boolean;
  capabilities: {
    ranking: boolean;
    bots: boolean;
  };
}

export class TransportError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'TransportError';
    this.status = status;
    this.code = code;
  }
}

/** Corpo de comando como o cliente monta (gameId + revision inclusos). */
export type JulfCommandBody = Record<string, unknown>;

export interface JulfRankingUserProfile {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface JulfRankingEntry {
  rank: number;
  user?: JulfRankingUserProfile;
  userId?: string;
  nickname?: string | null;
  displayName?: string | null;
  username?: string | null;
  totalXp?: number;
  xp?: number;
  wins?: number;
  completedRounds?: number;
}

export interface JulfRankingPage {
  entries: JulfRankingEntry[];
  total: number;
  me?: JulfRankingEntry | null;
}

export interface JulfStorageBridge {
  get(key: string): Promise<string | null>;
  set(key: string, value: string | null): Promise<void>;
}

export interface JulfTransport {
  readonly mode: 'veyvox' | 'local' | 'standalone';
  readonly storage?: JulfStorageBridge;
  ready(): Promise<JulfHostContextState>;
  getContext(): JulfHostContextState | null;
  readState(): Promise<JulfSnapshot>;
  sendCommand(body: JulfCommandBody): Promise<JulfSnapshot>;
  readRanking?: (limit: number, offset: number) => Promise<JulfRankingPage>;
  onInvalidated(listener: () => void): () => void;
  onContextChanged(listener: (ctx: JulfHostContextState) => void): () => void;
  leaveRoom(): void;
  minimize(): void;
  dispose(): void;
}
