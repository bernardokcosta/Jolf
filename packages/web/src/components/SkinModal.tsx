import { useState } from 'react';
import type { TranslationStrings } from '../i18n/translations';
import { useJulfPreferences } from '../stores/julfPreferences';
import {
  BALL_COLORS,
  BALL_HATS,
  BALL_SKINS,
  BALL_TRAILS,
  encodeBallCosmetics,
  parseBallCosmetics,
  type BallCosmetics,
} from '../three/ballSkins';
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
  const rawSkin = useJulfPreferences((s) => s.ballSkin);
  const setBallSkin = useJulfPreferences((s) => s.setBallSkin);
  const [tab, setTab] = useState<TabId>('skin');

  const cos = parseBallCosmetics(rawSkin);
  const activeSkin = BALL_SKINS.find((s) => s.id === cos.skin) ?? BALL_SKINS[0]!;
  const activeColor = BALL_COLORS.find((c) => c.id === cos.color) ?? BALL_COLORS[0]!;
  const activeHat = BALL_HATS.find((h) => h.id === cos.hat) ?? BALL_HATS[0]!;
  const activeTrail = BALL_TRAILS.find((tr) => tr.id === cos.trail) ?? BALL_TRAILS[0]!;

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

  const previewBg =
    activeSkin.tintable && activeColor.hex !== null
      ? `radial-gradient(circle at 32% 28%, #ffffff 0%, ${activeColor.css} 55%, #0f172a 120%)`
      : activeSkin.previewBg;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t.skins}
        className="glass-strong w-full max-w-lg rounded-3xl p-5 shadow-2xl"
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

        {/* Live Preview Banner */}
        <div className="mb-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
          <div className="relative flex h-16 w-24 shrink-0 items-center justify-end pr-2">
            {/* Trail streak behind preview ball */}
            <div
              className="absolute left-1 top-1/2 h-3.5 w-14 -translate-y-1/2 rounded-full opacity-90 blur-[1px]"
              style={{ background: activeTrail.previewCss }}
            />
            {/* Ball preview */}
            <div className="relative z-10 flex flex-col items-center">
              {activeHat.id !== 'none' && (
                <div className="-mb-2.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]">
                  <HatIcon id={activeHat.id} className="h-7 w-7" />
                </div>
              )}
              <div
                className="relative flex h-12 w-12 items-center justify-center rounded-full shadow-[inset_-4px_-6px_12px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.5)]"
                style={{ background: previewBg }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2 top-1.5 h-3 w-4 rounded-full bg-white/45 blur-[1px]"
                />
                {activeSkin.previewBadge && (
                  <span className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-black text-black shadow">
                    {activeSkin.previewBadge}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="min-w-0 flex-1 text-xs">
            <div className="truncate text-sm font-black text-white">{activeSkin.label}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-white/80">
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/30"
                  style={{ background: activeColor.css }}
                />
                {activeColor.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5">
                <HatIcon id={activeHat.id} className="h-3.5 w-3.5" />
                {activeHat.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5">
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
        <div className="max-h-[44vh] overflow-y-auto pr-1">
          {tab === 'skin' && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {BALL_SKINS.map((skin) => {
                const active = cos.skin === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ skin: skin.id })}
                    className={`group relative flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition ${
                      active
                        ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg shadow-accent-primary/20'
                        : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    <div
                      className="relative flex h-11 w-11 items-center justify-center rounded-full shadow-[inset_-4px_-6px_12px_rgba(0,0,0,0.45),0_4px_10px_rgba(0,0,0,0.4)] transition-transform group-hover:scale-105"
                      style={{ background: skin.previewBg }}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-2 top-1.5 h-2.5 w-3.5 rounded-full bg-white/45 blur-[1px]"
                      />
                      {skin.previewBadge && (
                        <span className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-black text-black shadow">
                          {skin.previewBadge}
                        </span>
                      )}
                    </div>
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
                      className="h-10 w-10 rounded-full border-2 border-white/25 shadow-md"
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
                return (
                  <button
                    key={hat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ hat: hat.id })}
                    className={`relative flex flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition ${
                      active
                        ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg'
                        : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    <HatIcon id={hat.id} className="h-9 w-9 text-white/90" />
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
