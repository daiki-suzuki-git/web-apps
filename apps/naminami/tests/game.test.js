import { describe, expect, it } from 'vitest';
import { getCoin } from '../src/core/coins.js';
import { createWallet, walletCount, walletVolume } from '../src/core/wallet.js';
import {
  MAX_PER_TURN,
  createGame,
  dropCoins,
  getBulge,
  getTremble,
  legalMoves,
  limitRange,
} from '../src/core/game.js';
import { seededRng } from './helpers.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, cpu: false }));
const newGame = (n = 2, seed = 1) => createGame({ players: players(n), rng: seededRng(seed) });
/** 限界値だけを差し替えて境界を検証する */
const withLimit = (limit, n = 2) => ({ ...newGame(n), limit });

describe('ゲーム開始', () => {
  it('全員が同じ財布を持ち、先頭のプレイヤーから始まる', () => {
    const g = newGame(3);
    expect(g.players).toHaveLength(3);
    for (const p of g.players) expect(p.wallet).toEqual(createWallet());
    expect(g).toMatchObject({ current: 0, volume: 0, status: 'playing', loser: null });
  });

  it.each([0, 1, 5])('%i人では始められない', (n) => {
    expect(() => newGame(n)).toThrow();
  });
});

describe('限界値', () => {
  it('ゲームごとに変わる', () => {
    const limits = new Set(Array.from({ length: 50 }, (_, i) => newGame(2, i).limit));
    expect(limits.size).toBeGreaterThan(40);
  });

  it.each([2, 3, 4])('%i人: 必ず範囲内で、全員の財布の合計より小さい', (n) => {
    const { min, max } = limitRange(n);
    expect(max).toBeLessThan(walletVolume(createWallet()) * n);
    for (let seed = 0; seed < 200; seed++) {
      const { limit } = newGame(n, seed);
      expect(limit).toBeGreaterThanOrEqual(min);
      expect(limit).toBeLessThanOrEqual(max);
    }
  });

  it('最初の一手で溢れることはない', () => {
    expect(limitRange(2).min).toBeGreaterThan(getCoin(500).volume * MAX_PER_TURN);
  });
});

describe('硬貨を入れる', () => {
  it('体積が増え、財布が減り、次の人に回る', () => {
    const g = dropCoins(withLimit(100), 100, 2).state;
    expect(g.volume).toBeCloseTo(getCoin(100).volume * 2);
    expect(g.players[0].wallet[100]).toBe(createWallet()[100] - 2);
    expect(g.players[1].wallet).toEqual(createWallet());
    expect(g.current).toBe(1);
  });

  it('最後の人の次は最初の人に戻る', () => {
    let g = withLimit(100, 3);
    for (let i = 0; i < 3; i++) g = dropCoins(g, 1, 1).state;
    expect(g.current).toBe(0);
  });

  it('元の状態を変更しない', () => {
    const g = newGame();
    const snapshot = structuredClone(g);
    dropCoins(g, 5, 1);
    expect(g).toEqual(snapshot);
  });

  it.each([0, -1, 1.5, MAX_PER_TURN + 1])('枚数 %s は不正', (count) => {
    const g = withLimit(100);
    g.players[0].wallet[1] = 10;
    expect(() => dropCoins(g, 1, count)).toThrow();
  });

  it('財布にない枚数は入れられない', () => {
    const g = withLimit(100);
    g.players[0].wallet[500] = 1;
    expect(() => dropCoins(g, 500, 2)).toThrow();
  });
});

describe('溢れる判定', () => {
  it('限界ちょうどまでは耐える', () => {
    const { state, overflowed } = dropCoins(withLimit(getCoin(1).volume), 1, 1);
    expect(overflowed).toBe(false);
    expect(state.status).toBe('playing');
  });

  it('限界を超えると入れた人の負け', () => {
    const { state, overflowed } = dropCoins(withLimit(0.1), 1, 1);
    expect(overflowed).toBe(true);
    expect(state).toMatchObject({ status: 'over', loser: 0 });
  });

  it('複数枚の途中で溢れたら、残りは入れず財布に残る', () => {
    const { state, dropped } = dropCoins(withLimit(getCoin(1).volume * 1.5), 1, 3);
    expect(dropped).toBe(2);
    expect(state.players[0].wallet[1]).toBe(createWallet()[1] - 2);
  });

  it('終了後は入れられない', () => {
    const { state } = dropCoins(withLimit(0.1), 1, 1);
    expect(() => dropCoins(state, 1, 1)).toThrow();
  });
});

describe('財布が空のプレイヤー', () => {
  it('手番を飛ばされる', () => {
    const g = withLimit(100, 3);
    g.players[1].wallet = { 1: 0, 5: 0, 10: 0, 50: 0, 100: 0, 500: 0 };
    expect(dropCoins(g, 1, 1).state.current).toBe(2);
  });
});

describe('打てる手', () => {
  it('持っている枚数と上限の範囲だけを返す', () => {
    const g = withLimit(100);
    g.players[0].wallet = { 1: 5, 5: 0, 10: 1, 50: 0, 100: 0, 500: 0 };
    expect(legalMoves(g)).toEqual([
      ...Array.from({ length: MAX_PER_TURN }, (_, i) => ({ value: 1, count: i + 1 })),
      { value: 10, count: 1 },
    ]);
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
    const g = { ...newGame(), volume: 4 };
    expect(getBulge({ ...g, limit: 6 })).toBe(getBulge({ ...g, limit: 12 }));
  });

  it('限界に近づくほど震えが0から3へ強くなる', () => {
    const levels = [0, 0.5, 0.7, 0.85, 0.99].map((r) => getTremble({ ...withLimit(10), volume: 10 * r }));
    expect(levels).toEqual([0, 0, 1, 2, 3]);
  });
});

describe('必ず決着がつく', () => {
  it.each([2, 3, 4])('%i人でランダムに打っても必ず1人が負ける', (n) => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = seededRng(seed);
      let g = createGame({ players: players(n), rng });
      for (let turn = 0; g.status === 'playing' && turn < 100; turn++) {
        expect(walletCount(g.players[g.current].wallet)).toBeGreaterThan(0);
        const moves = legalMoves(g);
        const m = moves[Math.floor(rng() * moves.length)];
        g = dropCoins(g, m.value, m.count).state;
      }
      expect(g.status).toBe('over');
      expect(g.loser).not.toBeNull();
    }
  });
});
