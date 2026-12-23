import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

/** Celular (em pé ou deitado) ou janela pequena: HUD enxuto. */
const COMPACT_QUERY = '(max-width: 767px), (max-height: 479px)';
const TOUCH_QUERY = '(pointer: coarse)';

function matches(query: string): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
}

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matches(query));
}

/** Aparelho cujo ponteiro principal é o dedo. */
export function isTouchDevice(): boolean {
  return matches(TOUCH_QUERY);
}

export function useCompactLayout(): boolean {
  return useMediaQuery(COMPACT_QUERY);
}

/** Segue o último ponteiro usado: notebook com tela sensível alterna entre mouse e dedo. */
export function useTouchInput(): boolean {
  const [touch, setTouch] = useState(isTouchDevice);
  useEffect(() => {
    const onDown = (e: PointerEvent) => setTouch(e.pointerType === 'touch');
    window.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    return () => window.removeEventListener('pointerdown', onDown, { capture: true });
  }, []);
  return touch;
}
