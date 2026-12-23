// Procedural WebAudio for LANTERN GP: engine hum tied to speed, pickup and
// hit blips, countdown beeps and a little finish fanfare. No audio files.

let ctx = null;
let engineOsc = null;
let engineGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch (e) { ctx = null; }
}

export function engineSound(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(70 + speedRatio * 190, t, 0.05);
  engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.03 : 0, t, 0.08);
}

function tone(freq, dur, type, vol, delay) {
  if (!ctx) return;
  const t = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'square';
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol || 0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  pickup() { tone(880, 0.09, 'square', 0.07); tone(1320, 0.12, 'square', 0.07, 0.07); },
  use() { tone(520, 0.1, 'triangle', 0.09); tone(780, 0.14, 'triangle', 0.09, 0.06); },
  hit() { tone(160, 0.28, 'sawtooth', 0.12); tone(90, 0.32, 'sawtooth', 0.1, 0.05); },
  boost() { tone(300, 0.3, 'sawtooth', 0.06); },
  count(final) { tone(final ? 1046 : 523, final ? 0.45 : 0.18, 'square', 0.1); },
  lap() { tone(784, 0.12, 'square', 0.08); tone(1046, 0.18, 'square', 0.08, 0.1); },
  finish() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, i * 0.14)); },
};
