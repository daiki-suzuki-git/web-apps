import { beforeEach, describe, expect, it, vi } from 'vitest';

/** スマホと同じく、許可されるまで suspended のままの AudioContext */
class FakeAudioContext {
  static instances = [];
  state = 'suspended';
  resume = vi.fn(async () => { this.state = 'running'; });
  constructor() { FakeAudioContext.instances.push(this); }
}

describe('音の有効化', () => {
  let target;
  beforeEach(async () => {
    vi.resetModules();
    FakeAudioContext.instances = [];
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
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

  it.each(['suspended', 'interrupted'])('電話などで %s になっても、次の操作で復帰する', (state) => {
    fire('click');
    const [ctx] = FakeAudioContext.instances;
    ctx.state = state;
    fire('click');
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(FakeAudioContext.instances).toHaveLength(1);
  });
});
