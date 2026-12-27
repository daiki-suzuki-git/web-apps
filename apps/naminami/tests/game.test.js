import { describe, expect, it } from 'vitest';
import { getCoin } from '../src/core/coins.js';
import { createWallet, walletCount, walletVolume } from '../src/core/wallet.js';
import {
  GENTLE,
  LIMIT_RANGE,
  createGame,
  dropCoins,
  getBulge,
  getTremble,
  roughness,
} from '../src/core/game.js';
import { randomCoins, seededRng } from './helpers.js';

const ROUGH = { radius: 1, angle: 0 };
const EMPTY = { 1: 0, 5: 0, 10: 0, 50: 0, 100: 0, 500: 0 };
const vol = (value) => getCoin(value).volume;
const players = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, cpu: false }));
const newGame = (n = 2, seed = 1) => createGame({ players: players(n), rng: seededRng(seed) });
/** 限界値だけを差し替えて境界を検証する */
const withLimit = (limit, n = 2) => ({ ...newGame(n), limit });

describe('ゲーム開始', () => {
  it.each([2, 10])('%i人で始められ、全員が同じ財布を持つ', (n) => {
    const g = newGame(n);
    expect(g.players).toHaveLength(n);
    for (const p of g.players) expect(p.wallet).toEqual(createWallet());
    expect(g).toMatchObject({ current: 0, volume: 0, wave: 0, status: 'playing', loser: null });
  });

  it.each([0, 1, 11])('%i人では始められない', (n) => {
    expect(() => newGame(n)).toThrow();
  });
});

describe('限界値', () => {
  it('ゲームごとに変わる', () => {
    const limits = new Set(Array.from({ length: 50 }, (_, i) => newGame(2, i).limit));
    expect(limits.size).toBeGreaterThan(40);
  });

  it.each([2, 10])('%i人でも同じ範囲に収まる', (n) => {
    for (let seed = 0; seed < 200; seed++) {
      const { limit } = newGame(n, seed);
      expect(limit).toBeGreaterThanOrEqual(LIMIT_RANGE.min);
      expect(limit).toBeLessThanOrEqual(LIMIT_RANGE.max);
    }
  });

  it('2人分の財布より小さいので、必ず誰かが溢れさせる', () => {
    expect(LIMIT_RANGE.max).toBeLessThan(walletVolume(createWallet()) * 2);
  });

  it('最初の1枚は、どう入れても溢れない', () => {
    const g = withLimit(LIMIT_RANGE.min);
    expect(dropCoins(g, { 500: 1 }, ROUGH).overflowed).toBe(false);
  });
});

describe('漢気（1ターン目に全部入れる）', () => {
  it('大体溢れるが、1〜2割は耐える', () => {
    const games = 5000;
    const rng = seededRng(3);
    let survived = 0;
    for (let i = 0; i < games; i++) {
      const g = createGame({ players: players(2), rng });
      if (!dropCoins(g, createWallet(), GENTLE).overflowed) survived++;
    }
    expect(survived / games).toBeGreaterThan(0.1);
    expect(survived / games).toBeLessThan(0.2);
  });

  it('満タンの財布を一度に入れたときだけ漢気になる', () => {
    expect(dropCoins(withLimit(100), createWallet(), GENTLE).allIn).toBe(true);
    expect(dropCoins(withLimit(1), createWallet(), GENTLE).allIn).toBe(true);
    expect(dropCoins(withLimit(100), { 1: 3 }, GENTLE).allIn).toBe(false);
    const g = withLimit(100);
    g.players[0].wallet = { ...EMPTY, 1: 1 };
    expect(dropCoins(g, { 1: 1 }, GENTLE).allIn).toBe(false);
  });

  it('耐えたら財布が空になり、以後の手番は回ってこない', () => {
    let g = dropCoins(withLimit(100), createWallet(), GENTLE).state;
    expect(walletCount(g.players[0].wallet)).toBe(0);
    g = dropCoins(g, { 1: 1 }, GENTLE).state;
    expect(g.current).toBe(1);
  });
});

describe('硬貨を入れる', () => {
  it('複数の種類をまとめて入れられ、次の人に回る', () => {
    const { state, steps } = dropCoins(withLimit(100), { 1: 2, 500: 1 }, GENTLE);
    expect(steps.map((s) => s.value)).toEqual([1, 1, 500]);
    expect(state.volume).toBeCloseTo(vol(1) * 2 + vol(500));
    expect(state.players[0].wallet).toEqual({ ...createWallet(), 1: 1, 500: 1 });
    expect(state.players[1].wallet).toEqual(createWallet());
    expect(state.current).toBe(1);
  });

  it('最後の人の次は、財布が空の人を飛ばして回る', () => {
    const g = { ...withLimit(100, 3), current: 2 };
    g.players[0].wallet = { ...EMPTY };
    expect(dropCoins(g, { 1: 1 }, GENTLE).state.current).toBe(1);
  });

  it('元の状態を変更しない', () => {
    const g = newGame();
    const snapshot = structuredClone(g);
    dropCoins(g, { 5: 1 }, ROUGH);
    expect(g).toEqual(snapshot);
  });

  it.each([[{}], [{ 1: 0 }], [{ 1: -1, 5: 2 }], [{ 1: 1.5 }], [{ 1: 4 }], [{ 2: 1 }]])('不正な選び方 %j', (coins) => {
    expect(() => dropCoins(withLimit(100), coins, GENTLE)).toThrow();
  });
});

describe('溢れる判定', () => {
  it('限界ちょうどまでは耐え、超えると入れた人の負け', () => {
    expect(dropCoins(withLimit(vol(1)), { 1: 1 }, GENTLE).overflowed).toBe(false);
    const { state, overflowed } = dropCoins(withLimit(0.1), { 1: 1 }, GENTLE);
    expect(overflowed).toBe(true);
    expect(state).toMatchObject({ status: 'over', loser: 0 });
  });

  it('途中で溢れたら、残りは入れず財布に残る', () => {
    const { state, steps } = dropCoins(withLimit(vol(1) * 1.5), { 1: 3, 500: 1 }, GENTLE);
    expect(steps).toHaveLength(2);
    expect(state.players[0].wallet).toEqual({ ...createWallet(), 1: 1 });
  });

  it('終了後は入れられない', () => {
    const { state } = dropCoins(withLimit(0.1), { 1: 1 }, GENTLE);
    expect(() => dropCoins(state, { 1: 1 }, GENTLE)).toThrow();
  });
});

describe('入れる場所と角度', () => {
  it('中央に縦で入れると最も静か、端に平らだと最も荒い', () => {
    expect(roughness(GENTLE)).toBe(0);
    expect(roughness(ROUGH)).toBeCloseTo(1);
  });

  it('端に寄せるほど、平らにするほど荒くなる', () => {
    expect(roughness({ radius: 0.8, angle: 90 })).toBeGreaterThan(roughness({ radius: 0.2, angle: 90 }));
    expect(roughness({ radius: 0, angle: 20 })).toBeGreaterThan(roughness({ radius: 0, angle: 70 }));
  });

  it.each([{ radius: 1.1, angle: 0 }, { radius: 0, angle: 91 }, { radius: NaN, angle: 0 }])('範囲外 %j はエラー', (aim) => {
    expect(() => dropCoins(withLimit(100), { 1: 1 }, aim)).toThrow();
  });

  it('静かなら耐える水位でも、荒いと波で溢れる', () => {
    const g = withLimit(vol(500) + 0.1);
    expect(dropCoins(g, { 500: 1 }, GENTLE).overflowed).toBe(false);
    expect(dropCoins(g, { 500: 1 }, ROUGH).overflowed).toBe(true);
  });

  it('波は次の人にも残り、静かに入れても溢れることがある', () => {
    const limit = vol(500) + vol(1) + 0.1;
    const calm = dropCoins({ ...withLimit(limit), volume: 0 }, { 500: 1 }, GENTLE).state;
    expect(dropCoins(calm, { 1: 1 }, GENTLE).overflowed).toBe(false);
    const rough = { ...calm, wave: dropCoins(withLimit(100), { 500: 1 }, ROUGH).state.wave };
    expect(dropCoins(rough, { 1: 1 }, GENTLE).overflowed).toBe(true);
  });

  it('波は、静かに入れるたびに収まっていく', () => {
    let g = dropCoins(withLimit(100), { 500: 1 }, ROUGH).state;
    const waves = [g.wave];
    for (let i = 0; i < 3; i++) {
      g = dropCoins(g, { 1: 1 }, GENTLE).state;
      waves.push(g.wave);
    }
    expect(waves).toEqual([...waves].sort((a, b) => b - a));
    expect(waves[3]).toBeLessThan(waves[0] / 4);
  });
});

describe('水面のヒント', () => {
  it('盛り上がりは0から始まり、入れるほど増え、1を超えない', () => {
    const g = newGame();
    expect(getBulge(g)).toBe(0);
    expect(getBulge({ ...g, volume: 3 })).toBeGreaterThan(getBulge({ ...g, volume: 2 }));
    expect(getBulge({ ...g, volume: 999 })).toBe(1);
  });

  it('盛り上がりから限界値は分からない', () => {
    const g = { ...newGame(), volume: 2 };
    expect(getBulge({ ...g, limit: 3 })).toBe(getBulge({ ...g, limit: 8 }));
  });

  it('限界に近づくほど震えが0から3へ強くなる', () => {
    const levels = [0, 0.5, 0.7, 0.85, 0.99].map((r) => getTremble({ ...withLimit(10), volume: 10 * r }));
    expect(levels).toEqual([0, 0, 1, 2, 3]);
  });
});

describe('必ず決着がつく', () => {
  it.each([2, 5, 10])('%i人でランダムに打っても必ず1人が負ける', (n) => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = seededRng(seed);
      let g = createGame({ players: players(n), rng });
      for (let turn = 0; g.status === 'playing' && turn < 200; turn++) {
        const { wallet } = g.players[g.current];
        expect(walletCount(wallet)).toBeGreaterThan(0);
        g = dropCoins(g, randomCoins(wallet, rng), { radius: rng(), angle: rng() * 90 }).state;
      }
      expect(g.status).toBe('over');
      expect(g.loser).not.toBeNull();
    }
  });
});
