import { COINS, getCoin } from './coins.js';
import { TREMBLE_STEPS, getTremble, legalMoves, limitRange } from './game.js';

const SMALLEST = Math.min(...COINS.map((c) => c.volume));

/** 人間にも見える情報（入れた量と震え）だけから、限界値のありうる範囲を推定する */
function estimateLimit(state) {
  const { min, max } = limitRange(state.players.length);
  const level = getTremble(state);
  const low = Math.max(min, state.volume, level < 3 ? state.volume / TREMBLE_STEPS[level] : 0);
  const high = level > 0 ? Math.min(max, state.volume / TREMBLE_STEPS[level - 1]) : max;
  return { low, high };
}

export function chooseMove(state, rng = Math.random) {
  const { low, high } = estimateLimit(state);
  const risk = (volume) => Math.min(1, Math.max(0, (volume - low) / Math.max(high - low, 1e-9)));

  let best = null;
  for (const move of legalMoves(state)) {
    const added = getCoin(move.value).volume * move.count;
    const own = risk(state.volume + added);
    const pressure = risk(state.volume + added + SMALLEST) - own;
    // 安全なうちは大きい硬貨を手放し、小さい硬貨を終盤に残す
    const saving = getCoin(move.value).volume * 0.1 - move.count * 0.02;
    const score = -own + pressure * 0.5 + saving + rng() * 0.08;
    if (!best || score > best.score) best = { move, score };
  }
  return best.move;
}
