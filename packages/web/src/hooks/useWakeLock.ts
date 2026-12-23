import { useEffect } from 'react';

/** Mantém a tela do celular acesa durante a partida (a vez dos outros é longa). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let disposed = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((next) => {
          if (disposed) void next.release();
          else lock = next;
        })
        // Recusado em iframe sem permissão ou com bateria fraca: segue sem.
        .catch(() => {});
    };
    acquire();
    // O navegador solta a trava sempre que a aba sai de vista.
    document.addEventListener('visibilitychange', acquire);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
