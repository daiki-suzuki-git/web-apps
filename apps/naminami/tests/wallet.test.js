import { describe, expect, it } from 'vitest';
import { COINS } from '../src/core/coins.js';
import { createWallet, spend, walletCount, walletVolume } from '../src/core/wallet.js';

describe('お財布', () => {
  it('全種類の硬貨が入っている', () => {
    const wallet = createWallet();
    for (const c of COINS) expect(wallet[c.value]).toBeGreaterThan(0);
  });

  it('毎回同じ中身で、互いに独立している', () => {
    const a = createWallet();
    const b = createWallet();
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
  });

  it('使うと減り、元の財布は変わらない', () => {
    const before = createWallet();
    const after = spend(before, 10, 2);
    expect(after[10]).toBe(before[10] - 2);
    expect(before).toEqual(createWallet());
  });

  it('持っている枚数を超えて使えない', () => {
    const wallet = createWallet();
    expect(() => spend(wallet, 500, wallet[500] + 1)).toThrow();
  });

  it('一部の種類だけの選択も数えられる', () => {
    expect(walletCount({ 5: 2 })).toBe(2);
  });

  it('合計枚数と合計体積を計算する', () => {
    const wallet = { 1: 2, 5: 0, 10: 0, 50: 0, 100: 0, 500: 1 };
    const vol = (v) => COINS.find((c) => c.value === v).volume;
    expect(walletCount(wallet)).toBe(3);
    expect(walletVolume(wallet)).toBeCloseTo(vol(1) * 2 + vol(500));
  });
});
