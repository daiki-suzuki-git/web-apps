import { COINS, getCoin } from './core/coins.js';
import { chooseMove } from './core/cpu.js';
import { MAX_PLAYERS, MIN_PLAYERS, createGame, dropCoins, getBulge, getTremble, roughness } from './core/game.js';
import { MAX_NAME_LENGTH, normalizeNames } from './core/names.js';
import { createWallet, walletCount } from './core/wallet.js';
import { drawCoin } from './ui/coinArt.js';
import { FALL_SECONDS, createScene } from './ui/scene.js';
import { enableAudioOn, playPlop, playSpill, setMuted } from './ui/sound.js';

const $ = (id) => document.getElementById(id);
const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

const scene = createScene($('scene'));
let lineup = [];
let game = null;
let session = 0; // 途中でやめたゲームの待ち処理を無効にするための番号
let busy = false;
let people = 4;
let chosen = {}; // これから入れる硬貨 { 額面: 枚数 }
let lastTouched = 1; // 見本に出す硬貨
const aim = { x: 0, z: 0, angle: 90 }; // x, z は -1〜1。画面の手前が z の正

const chosenCount = () => Object.values(chosen).reduce((sum, n) => sum + n, 0);
/** CPUの手番中も、手元には人間の財布を表示する */
const owner = () => {
  const player = game.players[game.current];
  return player.cpu ? game.players.find((p) => !p.cpu) : player;
};

function choose(value, diff) {
  const n = (chosen[value] ?? 0) + diff;
  if (n < 0 || n > owner().wallet[value]) return;
  chosen = { ...chosen, [value]: n };
  lastTouched = value;
  render();
}

const coinCards = COINS.map((coin) => {
  const card = document.createElement('div');
  card.className = 'coin';
  const add = document.createElement('button');
  add.className = 'add';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 132;
  drawCoin(canvas.getContext('2d'), 132, coin);
  const label = document.createElement('span');
  add.append(canvas, label);
  add.addEventListener('click', () => choose(coin.value, 1));
  const remove = document.createElement('button');
  remove.className = 'remove';
  remove.textContent = '−';
  remove.setAttribute('aria-label', `${coin.label}の硬貨を1枚減らす`);
  remove.addEventListener('click', () => choose(coin.value, -1));
  card.append(add, remove);
  $('coins').append(card);
  return { coin, card, add, remove, label };
});

function applyAim() {
  const dot = $('pad').firstElementChild;
  dot.style.left = `${50 + aim.x * 36}%`;
  dot.style.top = `${50 + aim.z * 36}%`;
  $('angle').value = aim.angle;
  scene.setAim(aim.x, aim.z, aim.angle);
}

function setPosition(x, z) {
  const r = Math.max(1, Math.hypot(x, z));
  aim.x = x / r;
  aim.z = z / r;
  applyAim();
}

function show(name) {
  for (const id of ['title', 'title-panel']) $(id).hidden = name !== 'title';
  $('setup-panel').hidden = name !== 'setup';
  for (const id of ['status', 'play-panel']) $(id).hidden = name !== 'play';
  for (const id of ['result', 'result-panel']) $(id).hidden = name !== 'result';
  $('hud').hidden = name === 'title' || name === 'setup';
}

function render() {
  const player = game.players[game.current];
  const locked = busy || player.cpu || game.status !== 'playing';
  const { wallet } = owner();
  const total = chosenCount();

  // 4人以上は2段に分けて、名前を読めるようにする
  const n = game.players.length;
  $('players').style.setProperty('--columns', n > 3 ? Math.ceil(n / 2) : n);
  $('players').replaceChildren(...game.players.map((p, i) => {
    const li = document.createElement('li');
    const n = walletCount(p.wallet);
    li.classList.toggle('active', i === game.current);
    li.classList.toggle('empty', n === 0);
    const small = document.createElement('small');
    small.textContent = `${n}枚`;
    li.append(p.name, small);
    return li;
  }));
  for (const { coin, card, add, remove, label } of coinCards) {
    const have = wallet[coin.value];
    const n = chosen[coin.value] ?? 0;
    card.classList.toggle('chosen', n > 0);
    label.textContent = `${n}/${have}`;
    add.disabled = locked || n >= have;
    add.setAttribute('aria-label', `${coin.label}の硬貨を1枚増やす。${have}枚中${n}枚を選択中`);
    remove.disabled = locked || n === 0;
  }
  const everything = total > 0 && total === walletCount(wallet);
  $('all').textContent = everything ? '選び直す' : '全部選ぶ';
  $('all').disabled = locked;
  $('aim').classList.toggle('locked', locked);
  $('aim').inert = locked;
  $('drop').disabled = locked || total === 0;
  $('drop').textContent = total ? `${total}枚入れる` : '入れる';
  scene.setPreview(locked ? null : lastTouched);
  if (!busy && game.status === 'playing') $('status').textContent = `${player.name}の番`;
}

function describe(coins) {
  return COINS.filter((c) => coins[c.value]).map((c) => `${c.label}×${coins[c.value]}`).join('　');
}

async function play(coins) {
  const id = session;
  const before = game;
  const rough = roughness(toCoreAim());
  const { state, steps, overflowed } = dropCoins(before, coins, toCoreAim());
  const { name } = before.players[before.current];
  busy = true;
  chosen = {};
  render();
  $('status').textContent = `${name}：${describe(coins)}`;

  const gap = steps.length > 4 ? 0.3 : 0.6;
  await Promise.all(steps.map(async (step, i) => {
    await sleep(i * gap);
    if (id !== session) return;
    scene.drop(step.value, rough);
    await sleep(FALL_SECONDS);
    if (id !== session) return;
    playPlop(getCoin(step.value).volume);
    if (overflowed && i === steps.length - 1) return;
    const during = { ...before, volume: step.volume };
    scene.setWater(getBulge(during), getTremble(during), step.wave);
  }));
  if (id !== session) return;

  game = state;
  if (overflowed) {
    scene.overflow();
    playSpill();
    navigator.vibrate?.(300);
    await sleep(1.5);
    if (id !== session) return;
    busy = false;
    showResult();
    return;
  }
  await sleep(0.8); // 水面を見守る間
  if (id !== session) return;
  busy = false;
  nextTurn();
}

const toCoreAim = () => ({ radius: Math.min(1, Math.hypot(aim.x, aim.z)), angle: aim.angle });

async function nextTurn() {
  chosen = {};
  aim.angle = 90;
  setPosition(0, 0);
  render();
  if (!game.players[game.current].cpu) return;
  const id = session;
  await sleep(1);
  if (id !== session) return;
  const move = chooseMove(game);
  const direction = Math.random() * Math.PI * 2;
  aim.angle = move.aim.angle;
  setPosition(Math.cos(direction) * move.aim.radius, Math.sin(direction) * move.aim.radius);
  play(move.coins);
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
  lastTouched = 1;
  game = createGame({ players });
  scene.reset();
  show('play');
  nextTurn();
}

function toTitle() {
  session++;
  busy = false;
  scene.reset();
  scene.setPreview(null);
  show('title');
}

enableAudioOn(document);

function setPeople(n) {
  people = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, n));
  $('people-count').textContent = `${people}人`;
  $('fewer').disabled = people === MIN_PLAYERS;
  $('more').disabled = people === MAX_PLAYERS;
}
$('fewer').addEventListener('click', () => setPeople(people - 1));
$('more').addEventListener('click', () => setPeople(people + 1));
$('start-cpu').addEventListener('click', () => start([{ name: 'あなた', cpu: false }, { name: 'CPU', cpu: true }]));

// 前回の名前を覚えておく。保存できない環境では毎回空欄から始める
const NAMES_KEY = 'naminami:names';
function loadNames() {
  try {
    const saved = JSON.parse(localStorage.getItem(NAMES_KEY));
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}
function saveNames(names) {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  } catch { /* 保存できなくても遊べる */ }
}
const nameInputs = () => [...$('names').querySelectorAll('input')];

$('start-people').addEventListener('click', () => {
  const saved = loadNames();
  $('names').replaceChildren(...Array.from({ length: people }, (_, i) => {
    const label = document.createElement('label');
    const number = document.createElement('span');
    number.textContent = i + 1;
    const input = document.createElement('input');
    input.maxLength = MAX_NAME_LENGTH * 2; // 絵文字は2文字分。正確には開始時に切り詰める
    input.placeholder = `P${i + 1}`;
    input.value = saved[i] ?? '';
    input.enterKeyHint = i === people - 1 ? 'done' : 'next';
    input.setAttribute('aria-label', `${i + 1}番目の人の名前`);
    label.append(number, input);
    return label;
  }));
  show('setup');
});
$('names').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault(); // 途中の欄で Enter を押してもゲームを始めない
  const inputs = nameInputs();
  const next = inputs[inputs.indexOf(e.target) + 1];
  if (next) next.focus();
  else e.target.blur();
});
$('setup-panel').addEventListener('submit', (e) => {
  e.preventDefault();
  const typed = nameInputs().map((input) => input.value);
  saveNames([...typed, ...loadNames().slice(typed.length)]);
  document.activeElement?.blur();
  start(normalizeNames(typed).map((name) => ({ name, cpu: false })));
});
$('back').addEventListener('click', toTitle);

const pad = $('pad');
const aimAt = (e) => {
  const box = pad.getBoundingClientRect();
  const half = box.width * 0.36;
  setPosition((e.clientX - box.left - box.width / 2) / half, (e.clientY - box.top - box.height / 2) / half);
};
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); aimAt(e); });
pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) aimAt(e); });
pad.addEventListener('keydown', (e) => {
  const move = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
  if (!move) return;
  e.preventDefault();
  setPosition(aim.x + move[0], aim.z + move[1]);
});
$('angle').addEventListener('input', () => { aim.angle = Number($('angle').value); applyAim(); });
$('all').addEventListener('click', () => {
  const { wallet } = owner();
  chosen = chosenCount() === walletCount(wallet) ? {} : { ...wallet };
  render();
});
$('drop').addEventListener('click', () => { if (!busy && chosenCount()) play(chosen); });
$('again').addEventListener('click', () => start([...lineup.slice(1), lineup[0]])); // 先手を交代する
$('quit').addEventListener('click', toTitle);
$('home').addEventListener('click', toTitle);
$('mute').addEventListener('click', () => {
  const muted = $('mute').classList.toggle('off');
  setMuted(muted);
  $('mute').setAttribute('aria-label', muted ? '音を出す' : '音を消す');
  playPlop(0.5); // 音が出ることをその場で確かめられる
});

setPeople(people);
applyAim();
show('title');
