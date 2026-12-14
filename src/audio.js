// All sound effects are synthesized with the Web Audio API: no audio files needed.
let ctx = null;
let muted = false;

/** Browsers only allow audio after a user gesture, so call this from one. */
export function initAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  } else if (ctx.state === 'suspended') {
    ctx.resume();
  }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, duration, type = 'sine', volume = 0.1, slide = 0, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration);
}

export const sfx = {
  pickup: () => tone(520, 0.12, 'square', 0.06, 300),
  deliver: () => { tone(660, 0.1, 'triangle', 0.12); tone(990, 0.2, 'triangle', 0.12, 0, 0.09); },
  hit: () => tone(200, 0.25, 'sawtooth', 0.1, -140),
  bump: () => tone(110, 0.1, 'square', 0.05),
  late: () => tone(320, 0.35, 'triangle', 0.1, -160),
  over: () => tone(420, 0.7, 'sawtooth', 0.09, -360),
};
