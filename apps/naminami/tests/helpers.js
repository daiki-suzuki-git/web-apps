/** 再現可能な乱数（mulberry32） */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 1種類をランダムな枚数だけ選ぶ */
export function randomCoins(wallet, rng) {
  const values = Object.keys(wallet).filter((v) => wallet[v] > 0);
  const value = values[Math.floor(rng() * values.length)];
  return { [value]: 1 + Math.floor(rng() * wallet[value]) };
}
