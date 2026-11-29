let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainValue = 0.08,
  delaySec = 0,
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const platformSfx = {
  join(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.1, "triangle", 0.07, 0);
    playTone(659.25, 0.14, "triangle", 0.07, 0.08);
  },
  ready(muted: boolean) {
    if (muted) return;
    playTone(587.33, 0.1, "sine", 0.07, 0);
  },
  countdownTick(muted: boolean, isGo = false) {
    if (muted) return;
    playTone(isGo ? 880 : 440, isGo ? 0.24 : 0.11, "triangle", 0.09, 0);
  },
  chat(muted: boolean) {
    if (muted) return;
    playTone(740, 0.07, "sine", 0.045, 0);
  },
  reaction(muted: boolean) {
    if (muted) return;
    playTone(660, 0.08, "sine", 0.05, 0);
    playTone(880, 0.09, "sine", 0.05, 0.05);
  },
  victory(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.12, "triangle", 0.08, 0);
    playTone(659.25, 0.12, "triangle", 0.08, 0.11);
    playTone(783.99, 0.14, "triangle", 0.08, 0.22);
    playTone(1046.5, 0.32, "triangle", 0.09, 0.34);
  },
};
