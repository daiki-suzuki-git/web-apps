import { COINS } from './coins.js';
import { createWallet, spend, walletCount } from './wallet.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
/**
 * あふれる限界 (cm³) の範囲。人数によらず同じコップを使う。
 * 財布1つ分の体積 (約7.6) を少し上回る所までなので、全部入れても約15%は耐える。
 */
export const LIMIT_RANGE = { min: 2.8, max: 8.5 };
/** 限界に対する割合がこの値に達するごとに、水面の震えが1段階強くなる */
export const TREMBLE_STEPS = [0.6, 0.8, 0.92];
/** 最も静かな入れ方: 中央に、縦向き */
export const GENTLE = { radius: 0, angle: 90 };

const WAVE_STRENGTH = 0.6;
const WAVE_DECAY = 0.5;

export function createGame({ players, rng = Math.random }) {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`プレイヤーは${MIN_PLAYERS}〜${MAX_PLAYERS}人です`);
  }
  return {
    players: players.map((p) => ({ ...p, wallet: createWallet() })),
    current: 0,
    volume: 0,
    wave: 0,
    limit: LIMIT_RANGE.min + (LIMIT_RANGE.max - LIMIT_RANGE.min) * rng(),
    status: 'playing',
    loser: null,
  };
}

/** 入れ方の荒さ 0〜1。radius は中心0〜縁1、angle は平ら0〜縦90 */
export function roughness({ radius, angle }) {
  return 0.6 * (1 - angle / 90) + 0.4 * radius;
}

/** 1枚ずつ入れたときの水量と波の推移。限界は考慮しない */
export function simulateDrops({ volume, wave }, coins, aim) {
  const rough = roughness(aim);
  return COINS.flatMap((coin) => Array(coins[coin.value] ?? 0).fill(coin)).map((coin) => {
    const splash = coin.volume * rough * WAVE_STRENGTH;
    volume += coin.volume;
    const peak = volume + wave + splash;
    wave = wave * WAVE_DECAY + splash;
    return { value: coin.value, volume, wave, peak };
  });
}

function assertMove(wallet, coins, { radius, angle }) {
  let total = 0;
  for (const [value, count] of Object.entries(coins)) {
    if (!Number.isInteger(count) || count < 0) throw new Error('枚数が不正です');
    if (!(wallet[value] >= count)) throw new Error('硬貨が足りません');
    total += count;
  }
  if (total === 0) throw new Error('1枚以上選んでください');
  if (!(radius >= 0 && radius <= 1 && angle >= 0 && angle <= 90)) throw new Error('入れ方が不正です');
}

function nextPlayer(players, current) {
  for (let i = 1; i <= players.length; i++) {
    const index = (current + i) % players.length;
    if (walletCount(players[index].wallet) > 0) return index;
  }
  return current;
}

/**
 * 選んだ硬貨を小さい順に1枚ずつ入れる。
 * 水量と波の合計が限界を超えた時点で止まり、残りは財布に残る。
 */
export function dropCoins(state, coins, aim) {
  if (state.status !== 'playing') throw new Error('ゲームは終了しています');
  const { current } = state;
  const { wallet } = state.players[current];
  assertMove(wallet, coins, aim);

  const all = simulateDrops(state, coins, aim);
  const spillAt = all.findIndex((s) => s.peak > state.limit);
  const overflowed = spillAt >= 0;
  const steps = overflowed ? all.slice(0, spillAt + 1) : all;
  const players = state.players.map((p, i) =>
    i === current ? { ...p, wallet: steps.reduce((w, s) => spend(w, s.value, 1), p.wallet) } : p,
  );
  const { volume, wave } = steps.at(-1);
  return {
    steps,
    overflowed,
    allIn: all.length === walletCount(createWallet()),
    state: {
      ...state,
      players,
      volume,
      wave,
      current: overflowed ? current : nextPlayer(players, current),
      status: overflowed ? 'over' : 'playing',
      loser: overflowed ? current : null,
    },
  };
}

/** 水面の盛り上がり 0〜1。入れた量だけで決まり、限界値は漏らさない */
export function getBulge(state) {
  return Math.min(1, state.volume / LIMIT_RANGE.max);
}

/** 水面の震え 0〜3。限界が近いことだけを大まかに伝える */
export function getTremble(state) {
  const ratio = state.volume / state.limit;
  return TREMBLE_STEPS.filter((step) => ratio >= step).length;
}
