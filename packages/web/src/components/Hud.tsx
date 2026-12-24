import type { JolfSnapshot } from '@jolf/engine';
import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import { useJolfStore } from '../stores/jolfStore';
import { IconMenu, IconRotate } from './Icons';

export const SEAT_HEX = ['#ffffff', '#ff5e6c', '#4da3ff', '#ffd84d', '#b26bff', '#3ddc97'];

export interface MenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

const COMPACT_BUTTON =
  'glass inline-flex h-11 w-11 items-center justify-center rounded-xl text-white/90 shadow active:bg-white/20';

export function CompactIconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} className={COMPACT_BUTTON} onClick={onClick}>
      {children}
    </button>
  );
}

/** Camada invisível que fecha o painel aberto ao tocar fora dele. */
function Dismiss({ onDismiss }: { onDismiss: () => void }) {
  return <div aria-hidden="true" className="fixed inset-0" onClick={onDismiss} />;
}

/** Ações secundárias da tela pequena, longe do polegar que mira. */
export function CompactMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      {open && <Dismiss onDismiss={() => setOpen(false)} />}
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`relative ${COMPACT_BUTTON}`}
        onClick={() => setOpen(!open)}
      >
        <IconMenu className="h-5 w-5" />
      </button>
      {open && (
        <div
          role="menu"
          className="glass-strong absolute end-0 top-full mt-2 max-h-[calc(100dvh-5.5rem)] w-60 overflow-y-auto rounded-2xl p-1.5 shadow-2xl"
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-start text-sm font-bold active:bg-white/15 disabled:opacity-50 ${
                item.danger ? 'text-rose-300' : 'text-white'
              }`}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Placar em uma linha; tocar abre a lista completa. */
export function ScoreStrip({
  snapshot,
  label,
  strokesOf,
  children,
}: {
  snapshot: JolfSnapshot;
  label: string;
  strokesOf: (player: JolfSnapshot['players'][number]) => number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="hud-scores pointer-events-auto relative order-last w-full landscape:order-none landscape:w-auto landscape:min-w-0 landscape:flex-1">
      {open && <Dismiss onDismiss={() => setOpen(false)} />}
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        className="glass relative flex h-11 w-full items-center gap-1 rounded-xl p-1 shadow"
        onClick={() => setOpen(!open)}
      >
        {snapshot.players.map((p, seat) => (
          <span
            key={p.userId}
            className={`flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-1 text-sm ${
              snapshot.currentPlayerId === p.userId
                ? 'bg-accent-primary/25 font-black text-white ring-1 ring-accent-primary/70'
                : 'font-semibold text-white/85'
            } ${p.left ? 'opacity-40' : ''}`}
          >
            <span
              className="h-3 w-3 shrink-0 rounded-full border border-black/40"
              style={{ backgroundColor: SEAT_HEX[seat % SEAT_HEX.length] }}
            />
            <span className="font-mono">{strokesOf(p)}</span>
            {p.holedHole && <span className="text-xs text-accent-primary">✓</span>}
          </span>
        ))}
      </button>
      {open && (
        <div className="glass-strong absolute inset-x-0 top-full mt-2 max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-2xl p-3 shadow-2xl landscape:max-h-[calc(100dvh-5.5rem)]">
          {children}
        </div>
      )}
    </div>
  );
}

/** Segurar gira a câmera: o toque não tem botão direito nem teclado. */
export function SpinButton({ side, label }: { side: 'left' | 'right'; label: string }) {
  const setCameraSpin = useJolfStore((s) => s.setCameraSpin);
  useEffect(() => () => setCameraSpin(0), [setCameraSpin]);
  const start = (e: PointerEvent<HTMLButtonElement>) => {
    setCameraSpin(side === 'left' ? -1 : 1);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const stop = () => setCameraSpin(0);
  return (
    <button
      type="button"
      aria-label={label}
      className="glass pointer-events-auto flex h-14 w-14 shrink-0 touch-none items-center justify-center rounded-full text-white/90 shadow-lg active:bg-white/25 short:h-12 short:w-12"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <IconRotate className={`h-6 w-6 ${side === 'left' ? '-scale-x-100' : ''}`} />
    </button>
  );
}
