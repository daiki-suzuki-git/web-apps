import { beforeEach, describe, expect, it, vi } from 'vitest';

/** スマホと同じく、許可されるまで suspended のままの AudioContext */
class FakeAudioContext {
  static instances = [];
  state = 'suspended';
  resume = vi.fn(async () => { this.state = 'running'; });
  silent = { connect: vi.fn(), start: vi.fn() };
  createBuffer = vi.fn();
  createBufferSource = () => this.silent;
  constructor() { FakeAudioContext.instances.push(this); }
}

describe('音の有効化', () => {
  let target;
  beforeEach(async () => {
    vi.resetModules();
    FakeAudioContext.instances = [];
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    vi.stubGlobal('navigator', { audioSession: { type: 'auto' } });
    target = new EventTarget();
    const { enableAudioOn } = await import('../src/ui/sound.js');
    enableAudioOn(target);
  });
  const fire = (type) => target.dispatchEvent(new Event(type));

  it('触れた瞬間はスマホで許可されないため、何もしない', () => {
    fire('pointerdown');
    fire('touchstart');
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it.each(['touchend', 'click', 'keydown'])('%s で有効になる', (type) => {
    fire(type);
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0].resume).toHaveBeenCalledTimes(1);
  });

  it('操作の瞬間に無音を再生して、音の出口を開く', () => {
    fire('touchend');
    expect(FakeAudioContext.instances[0].silent.start).toHaveBeenCalledTimes(1);
  });

  it('iPhoneの消音状態でも鳴るよう、音楽と同じ扱いにする', () => {
    fire('touchend');
    expect(navigator.audioSession.type).toBe('playback');
  });

  it('audioSession のないブラウザでもエラーにならない', () => {
    vi.stubGlobal('navigator', {});
    fire('click');
    expect(FakeAudioContext.instances[0].state).toBe('running');
  });

  it.each(['suspended', 'interrupted'])('電話などで %s になっても、次の操作で復帰する', (state) => {
    fire('click');
    const [ctx] = FakeAudioContext.instances;
    ctx.state = state;
    fire('click');
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(FakeAudioContext.instances).toHaveLength(1);
  });
});
