import { useEffect, useState } from 'react';
import type { TranslationStrings } from '../i18n/translations';
import { useJolfPreferences } from '../stores/jolfPreferences';
import { BallPreview3D } from '../three/BallPreview3D';
import {
  BALL_COLORS,
  BALL_HATS,
  BALL_SKINS,
  BALL_TRAILS,
  encodeBallCosmetics,
  parseBallCosmetics,
  type BallCosmetics,
} from '../three/ballSkins';
import { generateHatThumbnails, generateSkinThumbnails } from '../three/ballThumbnails';
import {
  HatIcon,
  IconCheck,
  IconCrown,
  IconDroplet,
  IconPalette,
  IconShuffle,
  IconSparkles,
  IconX,
} from './Icons';

interface SkinModalProps {
  t: TranslationStrings;
  onClose: () => void;
  onSelectSkin?: (encodedSkin: string) => void;
}

type TabId = 'skin' | 'color' | 'hat' | 'trail';

export function SkinModal({ t, onClose, onSelectSkin }: SkinModalProps) {
  const rawSkin = useJolfPreferences((s) => s.ballSkin);
  const setBallSkin = useJolfPreferences((s) => s.setBallSkin);
  const [tab, setTab] = useState<TabId>('skin');
  const [skinThumbs, setSkinThumbs] = useState<Record<string, string>>({});
  const [hatThumbs, setHatThumbs] = useState<Record<string, string>>({});

  const cos = parseBallCosmetics(rawSkin);
  const activeSkin = BALL_SKINS.find((s) => s.id === cos.skin) ?? BALL_SKINS[0]!;
  const activeColor = BALL_COLORS.find((c) => c.id === cos.color) ?? BALL_COLORS[0]!;
  const activeHat = BALL_HATS.find((h) => h.id === cos.hat) ?? BALL_HATS[0]!;
  const activeTrail = BALL_TRAILS.find((tr) => tr.id === cos.trail) ?? BALL_TRAILS[0]!;

  // Gera miniaturas 3D reais sob demanda para a aba ativa (0 KB de rede, cacheadas em memória).
  useEffect(() => {
    if (tab === 'skin') {
      const id = window.requestAnimationFrame(() => {
        setSkinThumbs(generateSkinThumbnails(cos.color));
      });
      return () => window.cancelAnimationFrame(id);
    }
    if (tab === 'hat') {
      const id = window.requestAnimationFrame(() => {
        setHatThumbs(generateHatThumbnails(cos.skin, cos.color));
      });
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [tab, cos.skin, cos.color]);

  const update = (patch: Partial<BallCosmetics>) => {
    const next: BallCosmetics = { ...cos, ...patch };
    const encoded = encodeBallCosmetics(next);
    setBallSkin(encoded);
    onSelectSkin?.(encoded);
  };

  const randomize = () => {
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
    update({
      skin: pick(BALL_SKINS).id,
      color: pick(BALL_COLORS).id,
      hat: pick(BALL_HATS).id,
      trail: pick(BALL_TRAILS).id,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t.skins}
        className="glass-strong w-full max-w-xl rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-black tracking-wide">
            <IconPalette className="h-5 w-5 text-accent-primary" />
            <span>{t.skins}</span>
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={randomize}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/20"
            >
              <IconShuffle className="h-3.5 w-3.5" />
              <span>Aleatório</span>
            </button>
            <button
              type="button"
              aria-label={t.close}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/85 hover:bg-white/20"
              onClick={onClose}
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live 3D Studio Showcase */}
        <div className="relative mb-4 flex flex-col items-center gap-3 overflow-hidden rounded-2xl border border-white/15 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.18),_rgba(15,23,42,0.88)_70%)] p-3 sm:flex-row sm:gap-4 sm:px-4">
          <div className="relative h-36 w-44 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/30 shadow-inner sm:h-40 sm:w-48">
            <BallPreview3D rawSkin={rawSkin} className="h-full w-full" />
            <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/75 backdrop-blur-sm">
              Arraste para girar 360°
            </span>
          </div>

          <div className="min-w-0 flex-1 text-center text-xs sm:text-left">
            <div className="text-[10px] font-bold uppercase tracking-widest text-accent-primary/90">
              Preview 3D ao vivo
            </div>
            <div className="mt-0.5 truncate text-base font-black text-white">{activeSkin.label}</div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-[11px] text-white/85 sm:justify-start">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/10 px-2.5 py-1">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/30"
                  style={{ background: activeColor.css }}
                />
                {activeColor.label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/10 px-2.5 py-1">
                <IconCrown className="h-3 w-3 text-amber-300" />
                {activeHat.label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/10 px-2.5 py-1">
                <span
                  className="h-2 w-4 rounded-full"
                  style={{ background: activeTrail.previewCss }}
                />
                {activeTrail.label}
              </span>
            </div>
          </div>
        </div>

        {/* 4 Category Tabs */}
        <div className="mb-3 grid grid-cols-4 gap-1.5 rounded-2xl bg-white/5 p-1">
          {(
            [
              ['skin', 'Estampa', IconPalette],
              ['color', 'Cor', IconDroplet],
              ['hat', 'Chapéu', IconCrown],
              ['trail', 'Rastro', IconSparkles],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition ${
                tab === id
                  ? 'bg-accent-primary text-black shadow'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="max-h-[40vh] overflow-y-auto pr-1">
          {tab === 'skin' && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {BALL_SKINS.map((skin) => {
                const active = cos.skin === skin.id;
                const thumb = skinThumbs[skin.id];
                return (
                  <button
                    key={skin.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ skin: skin.id })}
                    className={`group relative flex flex-col items-center gap-1 rounded-2xl p-2 text-center transition ${
                      active
                        ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg shadow-accent-primary/20'
                        : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={skin.label}
                        className="h-14 w-14 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)] transition-transform group-hover:scale-110"
                      />
                    ) : (
                      <div
                        className="relative flex h-12 w-12 items-center justify-center rounded-full shadow-[inset_-4px_-6px_12px_rgba(0,0,0,0.45),0_4px_10px_rgba(0,0,0,0.4)] transition-transform group-hover:scale-105"
                        style={{ background: skin.previewBg }}
                      >
                        {skin.previewBadge && (
                          <span className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-black text-black shadow">
                            {skin.previewBadge}
                          </span>
                        )}
                      </div>
                    )}
                    <span className="w-full truncate text-[11px] font-bold text-white/95">
                      {skin.label}
                    </span>
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent-primary text-black">
                        <IconCheck className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'color' && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {BALL_COLORS.map((c) => {
                const active = cos.color === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ color: c.id })}
                    className={`relative flex flex-col items-center gap-2 rounded-2xl p-2.5 text-center transition ${
                      active
                        ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg'
                        : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="h-10 w-10 rounded-full border-2 border-white/25 shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.35),0_4px_10px_rgba(0,0,0,0.35)]"
                      style={{ background: c.css }}
                    />
                    <span className="w-full truncate text-[11px] font-bold text-white/95">
                      {c.label}
                    </span>
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent-primary text-black">
                        <IconCheck className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'hat' && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {BALL_HATS.map((hat) => {
                const active = cos.hat === hat.id;
                const thumb = hatThumbs[hat.id];
                return (
                  <button
                    key={hat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ hat: hat.id })}
                    className={`group relative flex flex-col items-center gap-1 rounded-2xl p-2 text-center transition ${
                      active
                        ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg shadow-accent-primary/20'
                        : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={hat.label}
                        className="h-14 w-14 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] transition-transform group-hover:scale-110"
                      />
                    ) : (
                      <HatIcon id={hat.id} className="h-10 w-10 text-white/90" />
                    )}
                    <span className="w-full truncate text-[11px] font-bold text-white/95">
                      {hat.label}
                    </span>
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent-primary text-black">
                        <IconCheck className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'trail' && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {BALL_TRAILS.map((tr) => {
                const active = cos.trail === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ trail: tr.id })}
                    className={`relative flex flex-col items-center gap-2 rounded-2xl p-2.5 text-center transition ${
                      active
                        ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg'
                        : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    <div
                      className="h-4 w-full rounded-full shadow-inner"
                      style={{ background: tr.previewCss }}
                    />
                    <span className="w-full truncate text-[11px] font-bold text-white/95">
                      {tr.label}
                    </span>
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent-primary text-black">
                        <IconCheck className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-accent-primary py-2.5 text-sm font-black text-black shadow-lg shadow-accent-primary/25 transition hover:brightness-110"
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
