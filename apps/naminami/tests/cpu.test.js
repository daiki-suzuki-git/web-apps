import { describe, expect, it } from 'vitest';
import { chooseMove } from '../src/core/cpu.js';
import { createGame, dropCoins, legalMoves } from '../src/core/game.js';
import { seededRng } from './helpers.js';

const pair = [{ name: 'A', cpu: true }, { name: 'B', cpu: true }];

describe('CPU', () => {
  it('常に打てる手を選ぶ', () => {
    for (let seed = 0; seed < 100; seed++) {
      const rng = seededRng(seed);
      let g = createGame({ players: pair, rng });
      while (g.status === 'playing') {
        const move = chooseMove(g, rng);
        expect(legalMoves(g)).toContainEqual(move);
        g = dropCoins(g, move.value, move.count).state;
      }
    }
  });

  it('限界値を盗み見ない（見た目が同じ局面なら同じ手を選ぶ）', () => {
    const g = { ...createGame({ players: pair, rng: seededRng(1) }), volume: 3 };
    const a = chooseMove({ ...g, limit: 8 }, seededRng(7));
    const b = chooseMove({ ...g, limit: 12 }, seededRng(7));
    expect(a).toEqual(b);
  });

  it('ランダムな相手には勝ち越すが、必勝ではない', () => {
    let wins = 0;
    const games = 1000;
    for (let seed = 0; seed < games; seed++) {
      const rng = seededRng(seed);
      const cpu = seed % 2;
      let g = createGame({ players: pair, rng });
      while (g.status === 'playing') {
        const moves = legalMoves(g);
        const move = g.current === cpu ? chooseMove(g, rng) : moves[Math.floor(rng() * moves.length)];
        g = dropCoins(g, move.value, move.count).state;
      }
      if (g.loser !== cpu) wins++;
    }
    expect(wins / games).toBeGreaterThan(0.55);
    expect(wins / games).toBeLessThan(0.95);
  });
});
