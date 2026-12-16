import type { JolfSnapshot } from '@jolf/engine';

export const GAME_ID = 'jolf';

export interface JolfHostContextState {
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
export type JolfCommandBody = Record<string, unknown>;

export interface JolfRankingUserProfile {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface JolfRankingEntry {
  rank: number;
  user?: JolfRankingUserProfile;
  userId?: string;
  nickname?: string | null;
  displayName?: string | null;
  username?: string | null;
  totalXp?: number;
  xp?: number;
  wins?: number;
  completedRounds?: number;
}

export interface JolfRankingPage {
  entries: JolfRankingEntry[];
  total: number;
  me?: JolfRankingEntry | null;
}

export interface JolfStorageBridge {
  get(key: string): Promise<string | null>;
  set(key: string, value: string | null): Promise<void>;
}

export interface JolfTransport {
  readonly mode: 'veyvox' | 'local' | 'standalone';
  readonly storage?: JolfStorageBridge;
  ready(): Promise<JolfHostContextState>;
  getContext(): JolfHostContextState | null;
  readState(): Promise<JolfSnapshot>;
  sendCommand(body: JolfCommandBody): Promise<JolfSnapshot>;
  readRanking?: (limit: number, offset: number) => Promise<JolfRankingPage>;
  onInvalidated(listener: () => void): () => void;
  onContextChanged(listener: (ctx: JolfHostContextState) => void): () => void;
  leaveRoom(): void;
  minimize(): void;
  dispose(): void;
}
