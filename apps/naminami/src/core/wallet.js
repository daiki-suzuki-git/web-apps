import { COINS } from './coins.js';

export function createWallet() {
  return { 1: 3, 5: 3, 10: 3, 50: 2, 100: 2, 500: 2 };
}

export function spend(wallet, value, count) {
  if (!(wallet[value] >= count)) throw new Error('硬貨が足りません');
  return { ...wallet, [value]: wallet[value] - count };
}

export function walletCount(wallet) {
  return COINS.reduce((sum, c) => sum + (wallet[c.value] ?? 0), 0);
}

export function walletVolume(wallet) {
  return COINS.reduce((sum, c) => sum + wallet[c.value] * c.volume, 0);
}
