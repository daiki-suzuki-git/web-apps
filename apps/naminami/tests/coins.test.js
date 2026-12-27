import { describe, expect, it } from 'vitest';
import { COINS, getCoin } from '../src/core/coins.js';

describe('硬貨の定義', () => {
  it('6種類を額面の小さい順に持つ', () => {
    expect(COINS.map((c) => c.value)).toEqual([1, 5, 10, 50, 100, 500]);
  });

  it('体積(cm³)は実物の重さと材質からの概算に近い', () => {
    const expected = { 1: 0.37, 5: 0.44, 10: 0.51, 50: 0.45, 100: 0.54, 500: 0.84 };
    for (const [value, volume] of Object.entries(expected)) {
      expect(getCoin(Number(value)).volume).toBeCloseTo(volume, 1);
    }
  });

  it('1が最も小さく、500が最も大きい', () => {
    const volumes = COINS.map((c) => c.volume);
    expect(Math.min(...volumes)).toBe(getCoin(1).volume);
    expect(Math.max(...volumes)).toBe(getCoin(500).volume);
  });

  it('存在しない額面はエラーになる', () => {
    expect(() => getCoin(2)).toThrow();
  });
});

describe('オリジナルデザイン', () => {
  it('表記は数字だけで、国名や通貨単位を含まない', () => {
    for (const c of COINS) expect(c.label).toBe(String(c.value));
  });

  it('色・モチーフ・輪郭はすべて異なり、見分けられる', () => {
    for (const key of ['color', 'motif', 'outline']) {
      expect(new Set(COINS.map((c) => c.design[key])).size).toBe(COINS.length);
    }
  });

  it('金属色を避け、彩度の高い色を使う', () => {
    for (const c of COINS) {
      const rgb = c.design.color.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
      const saturation = (Math.max(...rgb) - Math.min(...rgb)) / Math.max(...rgb);
      expect(saturation).toBeGreaterThan(0.5);
    }
  });
});
