import type { TranslationStrings } from '../i18n/translations';
import { useJulfPreferences } from '../stores/julfPreferences';
import { BALL_SKINS, normalizeSkinId } from '../three/ballSkins';

interface SkinModalProps {
  t: TranslationStrings;
  onClose: () => void;
  onSelectSkin?: (skinId: string) => void;
}

export function SkinModal({ t, onClose, onSelectSkin }: SkinModalProps) {
  const currentSkin = normalizeSkinId(useJulfPreferences((s) => s.ballSkin));
  const setBallSkin = useJulfPreferences((s) => s.setBallSkin);

  const handlePick = (skinId: string) => {
    setBallSkin(skinId);
    onSelectSkin?.(skinId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t.skins}
        className="glass-strong w-full max-w-md rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-black tracking-wide">
            <span>🎨</span>
            <span>{t.skins}</span>
          </h2>
          <button
            type="button"
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="grid max-h-[60vh] grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4">
          {BALL_SKINS.map((skin) => {
            const active = currentSkin === skin.id;
            return (
              <button
                key={skin.id}
                type="button"
                aria-pressed={active}
                onClick={() => handlePick(skin.id)}
                className={`group relative flex flex-col items-center gap-2 rounded-2xl p-2.5 text-center transition ${
                  active
                    ? 'border-2 border-accent-primary bg-accent-primary/15 shadow-lg shadow-accent-primary/20'
                    : 'border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                }`}
              >
                {/* Esfera 3D estilizada com brilho especular */}
                <div
                  className="relative flex h-12 w-12 items-center justify-center rounded-full shadow-[inset_-4px_-6px_12px_rgba(0,0,0,0.45),0_4px_10px_rgba(0,0,0,0.4)] transition-transform group-hover:scale-105"
                  style={{ background: skin.previewBg }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2 top-1.5 h-3 w-4 rounded-full bg-white/45 blur-[1px]"
                  />
                  {skin.previewBadge && (
                    <span className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-black text-black shadow">
                      {skin.previewBadge}
                    </span>
                  )}
                </div>
                <span className="w-full truncate text-[11px] font-bold text-white/95">
                  {skin.label}
                </span>
                {active && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent-primary text-[10px] font-black text-black shadow">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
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
