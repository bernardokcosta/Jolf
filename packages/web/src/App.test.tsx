import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('mostra título e, após o init local, o lobby com limite de jogadores', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(document.getElementById('root')!);
    act(() => {
      root.render(<App />);
    });
    expect(document.body.textContent).toContain('JOLF');
    await vi.waitFor(() => {
      expect(document.body.textContent).toMatch(/Criar nova sala|Create new room/);
    });
    act(() => root.unmount());
  });
});
