import { create } from 'zustand';
import { isSupportedLanguage, type SupportedLanguage } from '../i18n/languages';
import { GRAPHICS_PREFERENCES, type GraphicsPreference } from '../three/quality';
import type { JolfStorageBridge } from '../transport/types';
import { createAudio, resumeAudioContext, setAudioVolume } from './audioOutput';

export type LanguagePreference = 'auto' | SupportedLanguage;

const STORAGE_KEY = 'jolf-prefs:v1';
let activeBridge: JolfStorageBridge | null = null;

interface PersistedPrefs {
  language: LanguagePreference;
  musicEnabled: boolean;
  musicVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  ballSkin: string;
  graphics: GraphicsPreference;
}

function parsePrefs(raw: string | null): PersistedPrefs {
  const defaults: PersistedPrefs = {
    language: 'auto',
    musicEnabled: true,
    musicVolume: 0.7,
    sfxEnabled: true,
    sfxVolume: 0.8,
    ballSkin: 'classic',
    graphics: 'auto',
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
    const lang =
      parsed.language === 'auto' || isSupportedLanguage(parsed.language)
        ? parsed.language
        : 'auto';
    return {
      language: lang,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : defaults.musicEnabled,
      musicVolume:
        typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : defaults.musicVolume,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : defaults.sfxEnabled,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : defaults.sfxVolume,
      ballSkin:
        typeof parsed.ballSkin === 'string' && parsed.ballSkin.trim().length > 0
          ? parsed.ballSkin.trim().slice(0, 96)
          : defaults.ballSkin,
      graphics: GRAPHICS_PREFERENCES.find((g) => g === parsed.graphics) ?? defaults.graphics,
    };
  } catch {
    return defaults;
  }
}

function loadPrefs(): PersistedPrefs {
  try {
    return parsePrefs(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parsePrefs(null);
  }
}

function savePrefs(p: PersistedPrefs): void {
  const serialized = JSON.stringify(p);
  if (activeBridge) {
    void activeBridge.set(STORAGE_KEY, serialized).catch(() => {});
  }
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    /* ignore blocked storage in opaque Veyvox iframe */
  }
}

interface JolfPreferencesState extends PersistedPrefs {
  hydrateFromStorage: (bridge: JolfStorageBridge) => Promise<void>;
  setLanguage: (lang: LanguagePreference) => void;
  setMusicEnabled: (enabled: boolean) => void;
  setMusicVolume: (vol: number) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setSfxVolume: (vol: number) => void;
  setBallSkin: (skin: string) => void;
  setGraphics: (graphics: GraphicsPreference) => void;
}

const initial = loadPrefs();

export const useJolfPreferences = create<JolfPreferencesState>((set, get) => {
  const persist = () => {
    const s = get();
    savePrefs({
      language: s.language,
      musicEnabled: s.musicEnabled,
      musicVolume: s.musicVolume,
      sfxEnabled: s.sfxEnabled,
      sfxVolume: s.sfxVolume,
      ballSkin: s.ballSkin,
      graphics: s.graphics,
    });
  };
  return {
    ...initial,
    hydrateFromStorage: async (bridge) => {
      activeBridge = bridge;
      try {
        const raw = await bridge.get(STORAGE_KEY);
        if (raw) {
          set(parsePrefs(raw));
        }
      } catch {
        /* ignore */
      }
    },
    setLanguage: (language) => {
      set({ language });
      persist();
    },
    setMusicEnabled: (musicEnabled) => {
      set({ musicEnabled });
      persist();
    },
    setMusicVolume: (musicVolume) => {
      set({ musicVolume: Math.max(0, Math.min(1, musicVolume)) });
      persist();
    },
    setSfxEnabled: (sfxEnabled) => {
      set({ sfxEnabled });
      persist();
    },
    setSfxVolume: (sfxVolume) => {
      set({ sfxVolume: Math.max(0, Math.min(1, sfxVolume)) });
      persist();
    },
    setBallSkin: (ballSkin) => {
      const clean = ballSkin.trim().slice(0, 96) || 'classic';
      set({ ballSkin: clean });
      persist();
    },
    setGraphics: (graphics) => {
      set({ graphics });
      persist();
    },
  };
});

/**
 * Controlador de música de fundo (`./assets/audio/bgm.mp3`).
 * Quando o arquivo existir em `packages/web/public/assets/audio/bgm.mp3`,
 * toca automaticamente em loop após a primeira interação do usuário,
 * respeitando `musicEnabled`, `musicVolume` e o estado `deafened` do Veyvox.
 */
/**
 * Escalas confortáveis de ganho:
 * - 100% da música = 20% do volume bruto (som de fundo relaxante, nunca estourado).
 * - 100% dos efeitos = 30% do volume bruto.
 */
const BGM_MAX_GAIN = 0.2;
const SFX_MAX_GAIN = 0.3;

let bgmEl: HTMLAudioElement | null = null;
let bgmFailed = false;

/** A trilha tem ~4 MB: não baixa em conexão lenta nem disputa banda com a abertura. */
const BGM_START_DELAY_MS = 4000;

function musicDownloadAllowed(): boolean {
  if (typeof performance !== 'undefined' && performance.now() < BGM_START_DELAY_MS) return false;
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  return !conn?.saveData && conn?.effectiveType !== '2g' && conn?.effectiveType !== 'slow-2g';
}

export function syncBackgroundMusic(opts: {
  enabled: boolean;
  volume: number;
  deafened?: boolean;
}): void {
  if (typeof Audio === 'undefined' || bgmFailed) return;
  // No celular a trilha continuaria tocando com a tela bloqueada ou em outro app.
  const shouldPlay =
    opts.enabled && !opts.deafened && opts.volume > 0.001 && !document.hidden;
  if (!shouldPlay) {
    bgmEl?.pause();
    return;
  }
  if (!bgmEl) {
    if (!musicDownloadAllowed()) return;
    bgmEl = createAudio('./assets/audio/bgm.mp3');
    bgmEl.loop = true;
    bgmEl.preload = 'none';
    bgmEl.addEventListener('error', () => {
      bgmFailed = true;
      bgmEl?.pause();
    });
  }
  setAudioVolume(bgmEl, Math.max(0, Math.min(1, opts.volume)) * BGM_MAX_GAIN);
  resumeAudioContext();
  if (bgmEl.paused) {
    try {
      const p = bgmEl.play() as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') {
        void p.catch(() => {
          /* Autoplay bloqueado até o primeiro clique — será retomado na próxima interação. */
        });
      }
    } catch {
      /* jsdom / ambiente sem suporte a áudio */
    }
  }
}

const SFX_PATHS = {
  shot: './assets/audio/shot.wav',
  hole: './assets/audio/hole.wav',
} as const;

type SfxKind = keyof typeof SFX_PATHS;
const sfxEls = new Map<SfxKind, HTMLAudioElement>();

function sfxElement(kind: SfxKind): HTMLAudioElement {
  let el = sfxEls.get(kind);
  if (!el) {
    el = createAudio(SFX_PATHS[kind]);
    el.preload = 'auto';
    sfxEls.set(kind, el);
  }
  return el;
}

/**
 * O iPhone só deixa tocar fora de um gesto (a tacada soa quando a animação começa)
 * elementos que já tocaram dentro de um. Chamar no primeiro toque.
 */
export function unlockSfx(): void {
  if (typeof Audio === 'undefined') return;
  for (const kind of Object.keys(SFX_PATHS) as SfxKind[]) {
    const el = sfxElement(kind);
    if (!el.paused) continue;
    el.muted = true;
    try {
      const p = el.play() as Promise<void> | undefined;
      void p
        ?.then(() => {
          // Se um efeito de verdade começou no meio tempo, playSfx já tirou o mudo.
          if (!el.muted) return;
          el.pause();
          el.currentTime = 0;
        })
        .catch(() => {})
        .finally(() => {
          el.muted = false;
        });
    } catch {
      /* jsdom / ambiente sem suporte a áudio */
    }
  }
}

export function playSfx(
  kind: SfxKind,
  hostAudio?: { deafened: boolean; sfxVolume: number } | null,
): void {
  if (typeof Audio === 'undefined') return;
  const prefs = useJolfPreferences.getState();
  if (!prefs.sfxEnabled || hostAudio?.deafened) return;
  const vol = Math.max(0, Math.min(1, prefs.sfxVolume * (hostAudio?.sfxVolume ?? 1))) * SFX_MAX_GAIN;
  if (vol <= 0.001) return;
  try {
    const el = sfxElement(kind);
    setAudioVolume(el, vol);
    resumeAudioContext();
    el.muted = false;
    el.currentTime = 0;
    const p = el.play() as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') void p.catch(() => {});
  } catch {
    /* ignore */
  }
}
