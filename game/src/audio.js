// Tiny WebAudio synth: no audio files, everything is oscillators + noise.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure(); if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0) {
  const ac = ensure(); if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const g = ac.createGain(); g.gain.value = gain;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
  draw() { noise(0.12, 0.05); tone(660, 0.08, 'triangle', 0.05, 880); },
  play() { tone(220, 0.16, 'triangle', 0.14, 440); noise(0.1, 0.06); },
  spell() { tone(880, 0.3, 'sine', 0.12, 1760); tone(1320, 0.3, 'sine', 0.07, 2200, 0.06); },
  hit() { noise(0.18, 0.16); tone(140, 0.18, 'square', 0.08, 70); },
  hurt() { tone(320, 0.22, 'sawtooth', 0.09, 140); },
  heal() { tone(523, 0.25, 'sine', 0.1); tone(784, 0.35, 'sine', 0.1, null, 0.1); },
  death() { tone(400, 0.4, 'triangle', 0.12, 60); noise(0.3, 0.1, 0.05); },
  turn() { tone(440, 0.12, 'triangle', 0.09); tone(587, 0.16, 'triangle', 0.09, null, 0.09); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, null, i * 0.14)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.12, null, i * 0.17)); },
  select() { tone(740, 0.07, 'triangle', 0.06); },
  error() { tone(180, 0.15, 'square', 0.07, 150); },
};
