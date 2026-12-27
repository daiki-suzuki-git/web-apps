import { COINS } from './coins.js';
import { GENTLE, LIMIT_RANGE, TREMBLE_STEPS, getTremble, simulateDrops } from './game.js';
import { createWallet, walletCount } from './wallet.js';

const SMALLEST = Math.min(...COINS.map((c) => c.volume));
const ALL_IN_CHANCE = 0.03;
const AIMS = [GENTLE, { radius: 0.5, angle: 45 }, { radius: 0.9, angle: 10 }];

/** 人間にも見える情報（入れた量と震え）だけから、限界値のありうる範囲を推定する */
function estimateLimit(state) {
  const { min, max } = LIMIT_RANGE;
  const level = getTremble(state);
  const low = Math.max(min, state.volume, level < 3 ? state.volume / TREMBLE_STEPS[level] : 0);
  const high = level > 0 ? Math.min(max, state.volume / TREMBLE_STEPS[level - 1]) : max;
  return { low, high };
}

export function chooseMove(state, rng = Math.random) {
  const { wallet } = state.players[state.current];
  if (walletCount(wallet) === walletCount(createWallet()) && rng() < ALL_IN_CHANCE) {
    return { coins: { ...wallet }, aim: GENTLE };
  }

  const { low, high } = estimateLimit(state);
  const risk = (level) => Math.min(1, Math.max(0, (level - low) / Math.max(high - low, 1e-9)));

  let best = null;
  for (const { value, volume } of COINS) {
    for (let count = 1; count <= wallet[value]; count++) {
      for (const aim of AIMS) {
        const coins = { [value]: count };
        const steps = simulateDrops(state, coins, aim);
        const own = risk(Math.max(...steps.map((s) => s.peak)));
        const after = steps.at(-1);
        const pressure = risk(after.volume + after.wave + SMALLEST) - own;
        // 安全なうちは大きい硬貨を手放し、小さい硬貨を終盤に残す
        const saving = volume * 0.1 - count * 0.02;
        const score = -own + pressure * 0.5 + saving + rng() * 0.08;
        if (!best || score > best.score) best = { coins, aim, score };
      }
    }
  }
  return { coins: best.coins, aim: best.aim };
}
