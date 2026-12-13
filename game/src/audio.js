// Tiny WebAudio synth: every sound is generated, no audio files ship.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  if (ac.state === "suspended") ac.resume();
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, gain, lowpass) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  if (ac.state === "suspended") ac.resume();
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
  src.start();
}

export const sfx = {
  select() { tone(660, 0.08, "sine", 0.05, 880); },
  move() { noiseBurst(0.18, 0.05, 900); tone(220, 0.16, "sine", 0.03, 330); },
  hit() { noiseBurst(0.22, 0.16, 1400); tone(140, 0.22, "triangle", 0.14, 60); },
  crit() { noiseBurst(0.35, 0.22, 2200); tone(880, 0.3, "sawtooth", 0.07, 180); },
  miss() { noiseBurst(0.2, 0.06, 3000); tone(520, 0.18, "sine", 0.04, 240); },
  ink() { noiseBurst(0.5, 0.14, 700); tone(180, 0.45, "sine", 0.09, 70); },
  heal() { tone(523, 0.22, "sine", 0.06); setTimeout(() => tone(784, 0.3, "sine", 0.06), 110); },
  death() { tone(320, 0.5, "triangle", 0.1, 55); noiseBurst(0.4, 0.1, 600); },
  turn() { tone(392, 0.14, "sine", 0.05); setTimeout(() => tone(587, 0.18, "sine", 0.05), 100); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, "triangle", 0.08), i * 130)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, "triangle", 0.08), i * 160)); },
};
