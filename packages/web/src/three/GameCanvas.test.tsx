import { generateHole, type JolfSnapshot } from '@jolf/engine';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JolfHostContextState } from '../transport/types';

const gl = vi.hoisted(() => ({
  loop: null as ((time: number) => void) | null,
  renders: 0,
}));

// O jsdom não tem WebGL: o que importa aqui é quando o laço existe e desenha.
vi.mock('three', async (load) => {
  const three = await load<typeof import('three')>();
  class WebGLRenderer {
    domElement = document.createElement('canvas');
    shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
    info = { programs: [] };
    toneMapping = 0;
    toneMappingExposure = 1;
    setSize() {}
    setPixelRatio() {}
    setScissor() {}
    setScissorTest() {}
    compile() {}
    dispose() {}
    setAnimationLoop(loop: ((time: number) => void) | null) {
      gl.loop = loop;
    }
    render() {
      gl.renders++;
    }
  }
  return { ...three, WebGLRenderer };
});
vi.mock('./studioEnv', () => ({ buildStudioEnvMap: () => ({ texture: null, dispose() {} }) }));
vi.mock('./proceduralTextures', async (load) => ({
  ...(await load<typeof import('./proceduralTextures')>()),
  getPbrTextureSet: () => null,
  warmPbrTextures: () => true,
}));

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const { useJolfStore } = await import('../stores/jolfStore');
const { GameCanvas } = await import('./GameCanvas');

const context = (visible: boolean): JolfHostContextState =>
  ({ userId: 'p0', visible, focused: true, audio: undefined }) as unknown as JolfHostContextState;

/** Minha vez, com a bola no tee. */
const myTurn = (): JolfSnapshot => {
  const { hole } = generateHole('perf-a', 8);
  return {
    phase: 'playing',
    holeSeed: 'perf-a',
    holeIndex: 8,
    currentPlayerId: 'p0',
    revision: 1,
    turnDeadlineAt: null,
    players: [{ userId: 'p0', name: 'Ana', ball: { ...hole.tee }, strokes: 0 }],
  } as unknown as JolfSnapshot;
};

const pointer = (type: string, clientX: number, clientY: number): void => {
  const e = new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true });
  Object.assign(e, { pointerId: 1, pointerType: 'mouse' });
  document.querySelector('canvas')!.dispatchEvent(e);
};

describe('GameCanvas fora da tela', () => {
  let root: Root;
  let now = 0;
  /** Quadros do monitor; devolve quantos viraram desenho. */
  const frames = (n: number): number => {
    const before = gl.renders;
    for (let i = 0; i < n; i++) gl.loop?.((now += 16));
    return gl.renders - before;
  };
  const show = (visible: boolean) => act(() => useJolfStore.setState({ context: context(visible) }));

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    // Um contexto 2D que aceita qualquer chamada.
    const ctx: unknown = new Proxy(() => ctx, {
      get: (_t, key) => (key === Symbol.toPrimitive ? () => 0 : ctx),
      set: () => true,
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    gl.loop = null;
    gl.renders = 0;
    root = createRoot(document.body.appendChild(document.createElement('div')));
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
    useJolfStore.setState({ context: null, snapshot: null });
  });

  it('para de desenhar com visible: false e volta com visible: true', () => {
    useJolfStore.setState({ context: context(true) });
    act(() => root.render(<GameCanvas />));
    expect(frames(5)).toBeGreaterThan(0);

    show(false);
    expect(gl.loop).toBeNull();
    expect(frames(60)).toBe(0);

    show(true);
    expect(frames(5)).toBeGreaterThan(0);
  });

  it('aberto já minimizado, só começa quando aparece', () => {
    useJolfStore.setState({ context: context(false) });
    act(() => root.render(<GameCanvas />));
    expect(gl.loop).toBeNull();
    show(true);
    expect(frames(5)).toBeGreaterThan(0);
  });

  it('minimizar no meio da mira não bate a tacada', () => {
    const command = vi.fn(async () => {});
    useJolfStore.setState({ context: context(true), snapshot: myTurn(), command });
    act(() => root.render(<GameCanvas />));
    frames(5);
    const aim = () => {
      pointer('pointerdown', 100, 100);
      pointer('pointermove', 100, 200);
      expect(useJolfStore.getState().aimPower).toBeGreaterThan(0);
    };

    act(aim);
    show(false);
    expect(useJolfStore.getState().aimPower).toBeNull();
    act(() => pointer('pointerup', 100, 200));
    expect(command).not.toHaveBeenCalled();

    // A mesma mira com o jogo na tela bate.
    show(true);
    frames(5);
    act(aim);
    act(() => pointer('pointerup', 100, 200));
    expect(command).toHaveBeenCalledWith(expect.objectContaining({ type: 'shoot' }));
  });
});
