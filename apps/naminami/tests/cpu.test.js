import { describe, expect, it } from 'vitest';
import { chooseMove } from '../src/core/cpu.js';
import { GENTLE, createGame, dropCoins } from '../src/core/game.js';
import { createWallet, walletCount } from '../src/core/wallet.js';
import { randomCoins, seededRng } from './helpers.js';

const pair = [{ name: 'A', cpu: true }, { name: 'B', cpu: true }];

describe('CPU', () => {
  it('最後まで正しい手を打ち続ける', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = seededRng(seed);
      let g = createGame({ players: pair, rng });
      while (g.status === 'playing') {
        const { coins, aim } = chooseMove(g, rng);
        g = dropCoins(g, coins, aim).state; // 不正な手なら例外になる
      }
    }
  });

  it('限界値を盗み見ない（見た目が同じ局面なら同じ手を選ぶ）', () => {
    const g = { ...createGame({ players: pair, rng: seededRng(1) }), volume: 2 };
    const a = chooseMove({ ...g, limit: 5 }, seededRng(7));
    const b = chooseMove({ ...g, limit: 8 }, seededRng(7));
    expect(a).toEqual(b);
  });

  it('ごくまれに全部入れてくる', () => {
    const rng = seededRng(5);
    let allIn = 0;
    for (let i = 0; i < 2000; i++) {
      const g = createGame({ players: pair, rng });
      const { coins } = chooseMove(g, rng);
      if (walletCount(coins) === walletCount(createWallet())) allIn++;
    }
    expect(allIn).toBeGreaterThan(0);
    expect(allIn / 2000).toBeLessThan(0.08);
  });

  it('ランダムな相手には勝ち越すが、必勝ではない', () => {
    let wins = 0;
    const games = 1000;
    for (let seed = 0; seed < games; seed++) {
      const rng = seededRng(seed);
      const cpu = seed % 2;
      let g = createGame({ players: pair, rng });
      while (g.status === 'playing') {
        const move = g.current === cpu
          ? chooseMove(g, rng)
          : { coins: randomCoins(g.players[g.current].wallet, rng), aim: GENTLE };
        g = dropCoins(g, move.coins, move.aim).state;
      }
      if (g.loser !== cpu) wins++;
    }
    expect(wins / games).toBeGreaterThan(0.55);
    expect(wins / games).toBeLessThan(0.95);
  });
});
