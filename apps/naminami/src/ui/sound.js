let ctx = null;
let muted = false;

export const setMuted = (value) => { muted = value; };

function unlockAudio() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  if (!ctx) {
    // iPhone では既定だと本体の消音状態に従うため、音楽と同じ扱いにする
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ctx = new Audio();
    // 操作の瞬間に何か再生しないと、音の出口が開かない端末がある
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, 22050);
    silent.connect(ctx.destination);
    silent.start(0);
  }
  // 着信などで止まると、iOS では suspended ではなく interrupted になる
  if (ctx.state !== 'running') ctx.resume();
}

/**
 * 操作に合わせて音を有効にする。スマホのブラウザは指を離した時点の
 * イベントでしか音を許可しないため、pointerdown や touchstart は使えない。
 */
export function enableAudioOn(target) {
  for (const type of ['touchend', 'click', 'keydown']) {
    target.addEventListener(type, unlockAudio, { capture: true });
  }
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
  tone(base, base * 2.1, 0.16, 0.6);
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
