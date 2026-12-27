import { COINS, getCoin } from './coins.js';
import { createWallet, spend, walletCount, walletVolume } from './wallet.js';

export const MAX_PER_TURN = 3;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
/** 限界に対する割合がこの値に達するごとに、水面の震えが1段階強くなる */
export const TREMBLE_STEPS = [0.6, 0.8, 0.92];

/** 限界値の範囲。全員の財布の合計より小さいので、必ず誰かが溢れさせる */
export function limitRange(playerCount) {
  const total = walletVolume(createWallet()) * playerCount;
  return { min: total * 0.35, max: total * 0.85 };
}

export function createGame({ players, rng = Math.random }) {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`プレイヤーは${MIN_PLAYERS}〜${MAX_PLAYERS}人です`);
  }
  const { min, max } = limitRange(players.length);
  return {
    players: players.map((p) => ({ ...p, wallet: createWallet() })),
    current: 0,
    volume: 0,
    limit: min + (max - min) * rng(),
    status: 'playing',
    loser: null,
  };
}

function nextPlayer(players, current) {
  for (let i = 1; i <= players.length; i++) {
    const index = (current + i) % players.length;
    if (walletCount(players[index].wallet) > 0) return index;
  }
  return current;
}

/** 硬貨を1枚ずつ入れる。溢れた時点で止まり、残りは財布に残る */
export function dropCoins(state, value, count) {
  if (state.status !== 'playing') throw new Error('ゲームは終了しています');
  if (!Number.isInteger(count) || count < 1 || count > MAX_PER_TURN) {
    throw new Error(`1〜${MAX_PER_TURN}枚を選んでください`);
  }
  const { current } = state;
  if (state.players[current].wallet[value] < count) throw new Error('硬貨が足りません');

  const coin = getCoin(value);
  let { volume } = state;
  let dropped = 0;
  while (dropped < count && volume <= state.limit) {
    volume += coin.volume;
    dropped++;
  }
  const overflowed = volume > state.limit;
  const players = state.players.map((p, i) =>
    i === current ? { ...p, wallet: spend(p.wallet, value, dropped) } : p,
  );
  return {
    dropped,
    overflowed,
    state: {
      ...state,
      players,
      volume,
      current: overflowed ? current : nextPlayer(players, current),
      status: overflowed ? 'over' : 'playing',
      loser: overflowed ? current : null,
    },
  };
}

export function legalMoves(state) {
  const { wallet } = state.players[state.current];
  return COINS.flatMap(({ value }) =>
    Array.from({ length: Math.min(MAX_PER_TURN, wallet[value]) }, (_, i) => ({ value, count: i + 1 })),
  );
}

/** 水面の盛り上がり 0〜1。入れた量だけで決まり、限界値は漏らさない */
export function getBulge(state) {
  return Math.min(1, state.volume / limitRange(state.players.length).max);
}

/** 水面の震え 0〜3。限界が近いことだけを大まかに伝える */
export function getTremble(state) {
  const ratio = state.volume / state.limit;
  return TREMBLE_STEPS.filter((step) => ratio >= step).length;
}
