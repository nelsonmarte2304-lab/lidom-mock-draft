let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  volume = 0.08,
  type: OscillatorType = 'sine',
  delaySec = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // ignore browser audio restrictions
  }
}

export function playWarning15s(): void {
  playTone(587.33, 0.14, 0.08, 'sine', 0);
  playTone(587.33, 0.18, 0.08, 'sine', 0.18);
}

export function playFinalTick(): void {
  playTone(880, 0.07, 0.05, 'triangle', 0);
}

export function playTimeExpired(): void {
  playTone(392, 0.18, 0.09, 'triangle', 0);
  playTone(311.13, 0.32, 0.09, 'triangle', 0.18);
}

export function playPickConfirm(): void {
  playTone(523.25, 0.11, 0.07, 'sine', 0);
  playTone(659.25, 0.16, 0.07, 'sine', 0.09);
}
