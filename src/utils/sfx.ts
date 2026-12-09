// Lightweight Web Audio API sound synthesizer for combat impacts (offline-ready, zero external assets)

let audioCtx: AudioContext | null = null;
const SFX_KEY = 'xiuxian_sfx_enabled';

export function isSfxEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SFX_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setSfxEnabled(on: boolean): void {
  try {
    localStorage.setItem(SFX_KEY, on ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function getCtx(): AudioContext | null {
  if (!isSfxEnabled() || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playBattleSfx(
  kind: 'hit' | 'crit' | 'dodge' | 'enemyHit' | 'win' | 'lose'
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;

  const tone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peakGain = 0.08,
    delay = 0
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + delay + duration);

    gain.gain.setValueAtTime(0.001, now + delay);
    gain.gain.linearRampToValueAtTime(peakGain, now + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  try {
    if (kind === 'hit') {
      tone(520, 140, 0.11, 'triangle', 0.07);
    } else if (kind === 'crit') {
      tone(880, 210, 0.16, 'sawtooth', 0.09);
      tone(1240, 420, 0.14, 'triangle', 0.07, 0.03);
    } else if (kind === 'dodge') {
      tone(340, 680, 0.1, 'sine', 0.05);
    } else if (kind === 'enemyHit') {
      tone(210, 75, 0.13, 'sawtooth', 0.06);
    } else if (kind === 'win') {
      tone(523.25, 523.25, 0.14, 'triangle', 0.08, 0);
      tone(659.25, 659.25, 0.14, 'triangle', 0.08, 0.09);
      tone(783.99, 783.99, 0.24, 'triangle', 0.09, 0.18);
      tone(1046.5, 1046.5, 0.34, 'sine', 0.08, 0.28);
    } else if (kind === 'lose') {
      tone(320, 180, 0.22, 'sawtooth', 0.06, 0);
      tone(220, 110, 0.3, 'triangle', 0.06, 0.16);
    }
  } catch {
    // ignore Web Audio failure
  }
}
