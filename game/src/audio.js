// Tiny WebAudio synth — no audio files, everything is oscillators and noise.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0, lowpass = 1200) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  click() { tone(660, 0.06, "triangle", 0.05); },
  cardPlay() { noiseBurst(0.12, 0.06, 0, 2400); tone(440, 0.1, "triangle", 0.05, 660); },
  draw() { noiseBurst(0.08, 0.035, 0, 3000); },
  hit() { noiseBurst(0.16, 0.16, 0, 900); tone(140, 0.16, "square", 0.07, 70); },
  bigHit() { noiseBurst(0.3, 0.22, 0, 600); tone(90, 0.32, "sawtooth", 0.1, 45); },
  block() { tone(320, 0.12, "triangle", 0.09, 240); noiseBurst(0.06, 0.05, 0, 1800); },
  poison() { tone(520, 0.25, "sine", 0.07, 180); },
  buff() { tone(392, 0.14, "triangle", 0.08); tone(587, 0.18, "triangle", 0.08, null, 0.09); },
  debuff() { tone(392, 0.2, "triangle", 0.08, 262); },
  heal() { tone(523, 0.16, "sine", 0.08); tone(659, 0.16, "sine", 0.08, null, 0.1); tone(784, 0.24, "sine", 0.08, null, 0.2); },
  coin() { tone(988, 0.09, "square", 0.045); tone(1319, 0.16, "square", 0.045, null, 0.07); },
  death() { tone(220, 0.5, "sawtooth", 0.08, 55); noiseBurst(0.4, 0.1, 0, 500); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, "triangle", 0.09, null, i * 0.13)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, "triangle", 0.09, null, i * 0.17)); },
  turn() { tone(494, 0.1, "triangle", 0.06); },
  select() { tone(880, 0.07, "sine", 0.05); },
};
