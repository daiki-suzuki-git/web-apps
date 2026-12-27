import { COINS, getCoin } from './core/coins.js';
import { chooseMove } from './core/cpu.js';
import { MAX_PER_TURN, createGame, dropCoins, getBulge, getTremble } from './core/game.js';
import { createWallet, walletCount } from './core/wallet.js';
import { drawCoin } from './ui/coinArt.js';
import { FALL_SECONDS, createScene } from './ui/scene.js';
import { playPlop, playSpill, setMuted, unlockAudio } from './ui/sound.js';

const $ = (id) => document.getElementById(id);
const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
const HINTS = ['水面はおだやか', '水面がふるえてきた…', 'かなりあぶない！', 'もう限界かも！！'];

const scene = createScene($('scene'));
let lineup = [];
let game = null;
let session = 0; // 途中でやめたゲームの待ち処理を無効にするための番号
let busy = false;
let value = 1;
let count = 1;

const coinButtons = COINS.map((coin) => {
  const button = document.createElement('button');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 132;
  drawCoin(canvas.getContext('2d'), 132, coin);
  const left = document.createElement('span');
  button.append(canvas, left);
  button.addEventListener('click', () => { value = coin.value; render(); });
  $('coins').append(button);
  return { coin, button, left };
});

const countButtons = Array.from({ length: MAX_PER_TURN }, (_, i) => {
  const button = document.createElement('button');
  button.textContent = `${i + 1}枚`;
  button.addEventListener('click', () => { count = i + 1; render(); });
  $('counts').append(button);
  return button;
});

function show(name) {
  for (const id of ['title', 'title-panel']) $(id).hidden = name !== 'title';
  for (const id of ['status', 'play-panel']) $(id).hidden = name !== 'play';
  for (const id of ['result', 'result-panel']) $(id).hidden = name !== 'result';
  $('hud').hidden = name === 'title';
}

function render() {
  const player = game.players[game.current];
  // CPUの手番中も、手元には人間の財布を表示する
  const owner = player.cpu ? game.players.find((p) => !p.cpu) : player;
  const locked = busy || player.cpu;
  const { wallet } = owner;
  if (!wallet[value]) value = COINS.find((c) => wallet[c.value])?.value ?? value;
  count = Math.max(1, Math.min(count, wallet[value]));

  $('players').replaceChildren(...game.players.map((p, i) => {
    const li = document.createElement('li');
    li.classList.toggle('active', i === game.current);
    const small = document.createElement('small');
    small.textContent = `残り${walletCount(p.wallet)}枚`;
    li.append(p.name, small);
    return li;
  }));
  for (const { coin, button, left } of coinButtons) {
    const n = wallet[coin.value];
    left.textContent = `×${n}`;
    button.disabled = locked || n === 0;
    button.setAttribute('aria-label', `${coin.label}の硬貨、残り${n}枚`);
    button.setAttribute('aria-pressed', String(coin.value === value));
  }
  countButtons.forEach((button, i) => {
    button.disabled = locked || i + 1 > wallet[value];
    button.setAttribute('aria-pressed', String(i + 1 === count));
  });
  $('drop').disabled = locked;
  if (!busy && game.status === 'playing') $('status').textContent = `${player.name}の番　${HINTS[getTremble(game)]}`;
}

async function play(move) {
  const id = session;
  const before = game;
  const result = dropCoins(before, move.value, move.count);
  busy = true;
  render();
  $('status').textContent = `${before.players[before.current].name}：${move.value}を${move.count}枚`;

  const { volume } = getCoin(move.value);
  for (let i = 1; i <= result.dropped; i++) {
    scene.drop(move.value);
    await sleep(FALL_SECONDS);
    if (id !== session) return;
    playPlop(volume);
    const during = { ...before, volume: before.volume + volume * i };
    if (i === result.dropped && result.overflowed) break;
    scene.setWater(getBulge(during), getTremble(during));
    await sleep(0.25);
    if (id !== session) return;
  }

  game = result.state;
  if (result.overflowed) {
    scene.overflow();
    playSpill();
    navigator.vibrate?.(300);
    await sleep(1.5);
    if (id !== session) return;
    busy = false;
    showResult();
    return;
  }
  await sleep(0.5); // 揺れを見守る間
  if (id !== session) return;
  busy = false;
  value = 1;
  count = 1;
  nextTurn();
}

async function nextTurn() {
  render();
  if (!game.players[game.current].cpu) return;
  const id = session;
  await sleep(1);
  if (id === session) play(chooseMove(game));
}

function summary() {
  const wallets = game.players.map((p) => p.wallet);
  const start = createWallet();
  let coins = 0;
  let total = 0;
  for (const c of COINS) {
    const used = wallets.reduce((sum, w) => sum + start[c.value] - w[c.value], 0);
    coins += used;
    total += used * c.value;
  }
  return { coins, total };
}

function resultTitle() {
  const loser = game.players[game.loser];
  if (loser.cpu) return 'あなたの勝ち！';
  return game.players.some((p) => p.cpu) ? 'あふれた！ あなたの負け' : `あふれた！ ${loser.name}の負け`;
}

function showResult() {
  const { coins, total } = summary();
  $('result-title').textContent = resultTitle();
  $('result-detail').textContent = `${coins}枚目（合計${total.toLocaleString()}）であふれました`;
  render();
  show('result');
  $('again').focus({ preventScroll: true });
}

function start(players) {
  lineup = players;
  session++;
  busy = false;
  value = 1;
  count = 1;
  game = createGame({ players });
  scene.reset();
  show('play');
  nextTurn();
}

function toTitle() {
  session++;
  busy = false;
  scene.reset();
  show('title');
}

document.addEventListener('pointerdown', unlockAudio);
document.addEventListener('keydown', unlockAudio);

for (const button of document.querySelectorAll('[data-start]')) {
  button.addEventListener('click', () => {
    const mode = button.dataset.start;
    start(mode === 'cpu'
      ? [{ name: 'あなた', cpu: false }, { name: 'CPU', cpu: true }]
      : Array.from({ length: Number(mode) }, (_, i) => ({ name: `P${i + 1}`, cpu: false })));
  });
}
$('drop').addEventListener('click', () => { if (!busy) play({ value, count }); });
$('again').addEventListener('click', () => start([...lineup.slice(1), lineup[0]])); // 先手を交代する
$('quit').addEventListener('click', toTitle);
$('home').addEventListener('click', toTitle);
$('mute').addEventListener('click', () => {
  const muted = $('mute').classList.toggle('off');
  setMuted(muted);
  $('mute').setAttribute('aria-label', muted ? '音を出す' : '音を消す');
});
$('share').addEventListener('click', async () => {
  const { coins } = summary();
  const text = `${resultTitle()}\n硬貨${coins}枚目でコップの水があふれた💧 #なみなみ`;
  const url = location.href;
  if (navigator.share) {
    await navigator.share({ text, url }).catch(() => {}); // キャンセルは無視する
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    $('share').textContent = 'コピーしました';
  } catch {
    $('share').textContent = 'コピーできませんでした';
  }
  setTimeout(() => { $('share').textContent = '結果をシェア'; }, 1500);
});

show('title');
