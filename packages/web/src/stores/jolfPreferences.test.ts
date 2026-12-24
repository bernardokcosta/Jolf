import { afterEach, describe, expect, it, vi } from 'vitest';
import { playSfx, setAudioBridge, syncBackgroundMusic, useJolfPreferences } from './jolfPreferences';

describe('som pelo Veyvox', () => {
  afterEach(() => {
    setAudioBridge(null);
    vi.restoreAllMocks();
  });

  it('manda efeitos e música ao host, sem repetir o pedido da música', () => {
    vi.spyOn(performance, 'now').mockReturnValue(10_000);
    const bridge = {
      playSfx: vi.fn(),
      playMusic: vi.fn(),
      setMusicVolume: vi.fn(),
      pauseMusic: vi.fn(),
    };
    setAudioBridge(bridge);
    useJolfPreferences.setState({ sfxEnabled: true, sfxVolume: 1 });

    // O volume do host não entra na conta: quem aplica é ele.
    playSfx('turn', { deafened: false, sfxVolume: 0.5 });
    expect(bridge.playSfx).toHaveBeenCalledWith('assets/audio/turn.wav', 0.3);

    syncBackgroundMusic({ enabled: true, volume: 1 });
    syncBackgroundMusic({ enabled: true, volume: 1 });
    expect(bridge.playMusic).toHaveBeenCalledTimes(1);
    syncBackgroundMusic({ enabled: true, volume: 0.5 });
    expect(bridge.setMusicVolume).toHaveBeenCalledWith(0.1);
    syncBackgroundMusic({ enabled: false, volume: 0.5 });
    expect(bridge.pauseMusic).toHaveBeenCalledTimes(1);
  });
});
