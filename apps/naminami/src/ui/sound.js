let ctx = null;
let muted = false;

export const setMuted = (value) => { muted = value; };

/** ブラウザの制限により、最初のタップ時に呼ぶ必要がある */
export function unlockAudio() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!ctx && Audio) ctx = new Audio();
  if (ctx?.state === 'suspended') ctx.resume();
}

function tone(from, to, duration, gain) {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration);
}

/** 大きい硬貨ほど低い「ぽちゃん」 */
export function playPlop(volume) {
  if (!ctx || muted) return;
  const base = 420 / volume ** 0.6;
  tone(base, base * 2.1, 0.13, 0.25);
}

export function playSpill() {
  if (!ctx || muted) return;
  const length = ctx.sampleRate * 1.4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  amp.gain.value = 0.5;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}
