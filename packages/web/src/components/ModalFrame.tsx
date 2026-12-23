import { useEffect, type ReactNode } from 'react';
import { IconX } from './Icons';

interface ModalFrameProps {
  title: string;
  icon: ReactNode;
  closeLabel: string;
  onClose: () => void;
  /** Largura (e altura fixa, se houver) do painel. */
  className: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

/** Painel que nunca passa da tela: título e fechar ficam fixos, o miolo rola. */
export function ModalFrame({
  title,
  icon,
  closeLabel,
  onClose,
  className,
  headerAction,
  children,
}: ModalFrameProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`glass-strong flex max-h-full w-full flex-col rounded-3xl p-4 shadow-2xl sm:p-5 short:p-3 ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2 short:mb-2">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-black tracking-wide">
            {icon}
            <span className="truncate">{title}</span>
          </h2>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerAction}
            <button
              type="button"
              aria-label={closeLabel}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/85 hover:bg-white/20 coarse:h-11 coarse:w-11 coarse:rounded-xl"
              onClick={onClose}
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>
        </div>
        {children}
        <button
          type="button"
          className="mt-4 w-full shrink-0 rounded-xl bg-white/15 py-2.5 text-sm font-bold transition hover:bg-white/25 coarse:py-3 short:hidden"
          onClick={onClose}
        >
          {closeLabel}
        </button>
      </div>
    </div>
  );
}
