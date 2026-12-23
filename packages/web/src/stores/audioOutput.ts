/**
 * Volume que funciona também no iPhone/iPad: lá `audio.volume` é ignorado e fica
 * sempre em 1, então a música (20% de ganho) tocaria cinco vezes mais alta.
 * Nesses aparelhos o elemento passa por um GainNode. O CSP do Veyvox bloqueia
 * `fetch`, por isso o som continua vindo de elementos <audio>.
 */

let volumeWorks: boolean | null = null;
let audioContext: AudioContext | null = null;
const gains = new WeakMap<HTMLAudioElement, GainNode>();

function elementVolumeWorks(): boolean {
  if (volumeWorks === null) {
    const probe = new Audio();
    probe.volume = 0.5;
    volumeWorks = probe.volume === 0.5;
  }
  return volumeWorks;
}

export function createAudio(src: string): HTMLAudioElement {
  const el = new Audio();
  // Sem CORS o Web Audio entrega silêncio (o iframe do Veyvox tem origem opaca).
  if (!elementVolumeWorks()) el.crossOrigin = 'anonymous';
  el.src = src;
  return el;
}

export function setAudioVolume(el: HTMLAudioElement, volume: number): void {
  if (elementVolumeWorks()) {
    el.volume = volume;
    return;
  }
  let gain = gains.get(el);
  if (!gain) {
    audioContext ??= new AudioContext();
    gain = audioContext.createGain();
    audioContext.createMediaElementSource(el).connect(gain).connect(audioContext.destination);
    gains.set(el, gain);
  }
  gain.gain.value = volume;
}

/** Chamar dentro de um gesto do usuário; fora dele o navegador recusa. */
export function resumeAudioContext(): void {
  // O iOS também deixa o contexto em "interrupted" depois de uma ligação.
  if (audioContext && audioContext.state !== 'running') void audioContext.resume().catch(() => {});
}
