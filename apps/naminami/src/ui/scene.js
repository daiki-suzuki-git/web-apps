import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COINS } from '../core/coins.js';
import { drawCoin, drawMotif, outlinePoints } from './coinArt.js';

const R = 1.25; // コップの内側の半径
const H = 3; // コップの高さ = 満水の高さ
const DOME = 0.4; // 水面の盛り上がりの最大の高さ
const COIN_T = 0.09;
const FALL_FROM = H + 0.95;
const AIM_RADIUS = R * 0.72; // 狙える範囲。縁に寄せても硬貨がコップに収まる
export const FALL_SECONDS = 0.38;
const SINK_SECONDS = 1;
const DROPLETS = 160;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function coinPrototype(coin) {
  const radius = 0.32 * Math.sqrt(coin.volume / 0.51);
  const shape = new THREE.Shape(outlinePoints(coin.design.outline).map(([x, y]) => new THREE.Vector2(x * radius, y * radius)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: COIN_T - 0.03, bevelThickness: 0.015, bevelSize: 0.015, bevelOffset: -0.015, bevelSegments: 2, curveSegments: 1,
  });
  geometry.translate(0, 0, -COIN_T / 2 + 0.015);
  geometry.rotateX(-Math.PI / 2);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  drawCoin(canvas.getContext('2d'), 256, coin, { clip: false });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.repeat.setScalar(1 / (radius * 2)); // Extrude のUVは座標そのものなので 0〜1 に直す
  map.offset.setScalar(0.5);
  return {
    geometry,
    materials: [
      new THREE.MeshStandardMaterial({ map, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ color: coin.design.color, roughness: 0.4 }),
    ],
  };
}

/** コップの側面に巻く柄。回したことが分かるよう、向きごとに違う絵にする */
function printTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const step = canvas.width / COINS.length;
  COINS.forEach((c, i) => drawMotif(ctx, c.design.motif, step * (i + 0.5), 128, 62));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** 放射状のしま模様の敷物 */
function matTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 ? '#f08a4b' : '#f7b267';
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.arc(256, 256, 256, (i / 24) * Math.PI * 2, ((i + 1.02) / 24) * Math.PI * 2);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** 底から7枚ずつ積む */
function restingPlace(index) {
  const layer = Math.floor(index / 7);
  const slot = index % 7;
  const angle = (slot / 6) * Math.PI * 2 + layer * 0.5;
  const radius = slot === 6 ? 0 : 0.8;
  return new THREE.Vector3(Math.cos(angle) * radius, 0.06 + layer * (COIN_T + 0.012), Math.sin(angle) * radius);
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  pmrem.dispose();
  const sun = new THREE.DirectionalLight('#fff4dd', 1.8);
  sun.position.set(3, 7, 4);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  const orbit = { yaw: 0, pitch: 0.24 };

  const table = new THREE.Mesh(
    new THREE.CircleGeometry(2.3, 64),
    new THREE.MeshStandardMaterial({ map: matTexture(), roughness: 0.9 }),
  );
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.13;
  scene.add(table);

  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(1, 64),
    new THREE.MeshStandardMaterial({ color: '#58c4f5', roughness: 0.05, transparent: true, opacity: 0.65 }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = -0.12;
  scene.add(puddle);

  const glass = new THREE.Mesh(
    new THREE.LatheGeometry(
      [[0, -0.12], [R + 0.05, -0.12], [R + 0.08, -0.04], [R + 0.08, H - 0.02], [R + 0.05, H + 0.015], [R + 0.01, H], [R + 0.01, 0], [0, 0]]
        .map(([x, y]) => new THREE.Vector2(x, y)), 72,
    ),
    new THREE.MeshStandardMaterial({
      color: '#e4f8ff', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  glass.renderOrder = 3;
  scene.add(glass);

  const print = new THREE.Mesh(
    new THREE.CylinderGeometry(R + 0.085, R + 0.085, (Math.PI * 2 * R) / 8, 72, 1, true).translate(0, H * 0.62, 0),
    new THREE.MeshBasicMaterial({ map: printTexture(), transparent: true, opacity: 0.8, depthWrite: false }),
  );
  print.renderOrder = 4;
  scene.add(print);

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, H, 72, 1, true).translate(0, H / 2, 0),
    new THREE.MeshBasicMaterial({ color: '#38b6f0', transparent: true, opacity: 0.44, depthWrite: false }),
  );
  water.renderOrder = 1;
  scene.add(water);

  const surfaceGeometry = new THREE.RingGeometry(0.0001, R, 72, 26).rotateX(-Math.PI / 2);
  const surface = new THREE.Mesh(
    surfaceGeometry,
    new THREE.MeshStandardMaterial({
      color: '#1fa8ea', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  surface.renderOrder = 2;
  scene.add(surface);

  const droplets = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#43bdf5', roughness: 0.1 }),
    DROPLETS,
  );
  droplets.frustumCulled = false;
  scene.add(droplets);
  const drops = Array.from({ length: DROPLETS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, life: 0 }));
  let nextDrop = 0;

  const prototypes = new Map(COINS.map((c) => [c.value, coinPrototype(c)]));
  const coinGroup = new THREE.Group();
  scene.add(coinGroup);

  // これから入れる硬貨の見本。場所と角度を確かめられる
  const preview = new THREE.Mesh();
  preview.rotation.order = 'YXZ';
  preview.visible = false;
  scene.add(preview);
  const aim = { x: 0, z: 0, tilt: Math.PI / 2 };

  let coins = [];
  let ripples = [];
  let bulge = 0;
  let bulgeTarget = 0;
  let tremble = 0;
  let wave = 0;
  let waveTarget = 0;
  let spin = 0;
  let spill = -1; // 溢れ始めてからの秒数。-1 は溢れていない
  let shake = 0;
  let time = 0;

  function emit(p, v, size, life) {
    const d = drops[nextDrop];
    nextDrop = (nextDrop + 1) % DROPLETS;
    d.p.copy(p);
    d.v.copy(v);
    d.size = size;
    d.life = life;
  }

  function splash(x, z, strength) {
    ripples.push({ x, z, t: 0, amp: 0.04 + 0.14 * strength });
    for (let i = 0; i < 3 + strength * 12; i++) {
      const a = Math.random() * Math.PI * 2;
      emit(
        new THREE.Vector3(x, H + bulge * DOME + 0.05, z),
        new THREE.Vector3(Math.cos(a) * (0.4 + strength), 1.4 + Math.random() * (1 + strength), Math.sin(a) * (0.4 + strength)),
        0.025 + Math.random() * 0.02, 0.45,
      );
    }
  }

  function updateCoins(dt) {
    for (const c of coins) {
      if (c.done) continue;
      c.t += dt;
      const surfaceY = H + c.bulge * DOME;
      if (c.t < FALL_SECONDS) {
        const k = c.t / FALL_SECONDS;
        c.mesh.position.set(c.x, FALL_FROM + (surfaceY - FALL_FROM) * k * k, c.z);
        
        continue;
      }
      if (!c.splashed) {
        c.splashed = true;
        splash(c.x, c.z, c.strength);
      }
      const k = Math.min(1, (c.t - FALL_SECONDS) / c.sink);
      const sway = Math.sin(k * 9) * (1 - k);
      c.mesh.position.set(
        c.x + (c.rest.x - c.x) * k + sway * 0.1,
        surfaceY + (c.rest.y - surfaceY) * (1 - (1 - k) ** 1.6),
        c.z + (c.rest.z - c.z) * k,
      );
      c.mesh.rotation.set(c.tilt * (1 - k) ** 2 + sway * 0.4, c.yaw + k * 1.5, sway * 0.4);
      c.done = k === 1;
    }
  }

  function updateSurface(dt) {
    ripples = ripples.filter((r) => (r.t += dt) < 1.6);
    bulge += (bulgeTarget - bulge) * (1 - Math.exp(-dt * (spill >= 0 ? 5 : 9)));
    wave += (waveTarget - wave) * (1 - Math.exp(-dt * 6));
    // 震えは唯一のヒントなので、動きを減らす設定でも消さず、ゆっくりにする
    const wobble = [0, 0.012, 0.026, 0.045][tremble];
    const speed = reducedMotion ? 0.25 : 1;
    const slosh = Math.sin(time * 6 * speed) * Math.min(0.32, wave * 0.45);
    const pos = surfaceGeometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r2 = (x * x + z * z) / (R * R);
      let y = bulge * DOME * (1 - r2 * r2);
      let height = wobble * (Math.sin(x * 9 + time * 23 * speed) + Math.sin(z * 11 - time * 19 * speed));
      height += slosh * (x * 0.8 + z * 0.6) * 2;
      for (const r of ripples) {
        const d = Math.hypot(x - r.x, z - r.z);
        height += r.amp * Math.exp(-r.t * 3 - d * 1.2) * Math.sin(d * 13 - r.t * 17);
      }
      y += height * (1 - r2);
      pos.setY(i, H + y);
    }
    pos.needsUpdate = true;
    surfaceGeometry.computeVertexNormals();
  }

  function updateSpill(dt) {
    if (spill >= 0) {
      spill += dt;
      if (spill < 1.3) {
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = 0.5 + Math.random() * 0.9;
          emit(
            new THREE.Vector3(Math.cos(a) * (R + 0.1), H + 0.03, Math.sin(a) * (R + 0.1)),
            new THREE.Vector3(Math.cos(a) * speed, 0.6 * Math.random(), Math.sin(a) * speed),
            0.05 + Math.random() * 0.06, 1.2,
          );
        }
      }
    }
    const size = spill < 0 ? 0 : 1.2 + 0.85 * Math.min(1, Math.max(0, spill - 0.4) / 1.6);
    puddle.visible = size > 0;
    puddle.scale.setScalar(size || 1);

    const m = new THREE.Matrix4();
    drops.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt;
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < -0.12) d.life = 0;
      }
      const s = d.life > 0 ? d.size : 0;
      m.makeScale(s, s, s).setPosition(d.p);
      droplets.setMatrixAt(i, m);
    });
    droplets.instanceMatrix.needsUpdate = true;
  }

  /** 手前・奥・左右は、いま見ている向きを基準にする */
  function toWorld(x, z) {
    const c = Math.cos(orbit.yaw);
    const s = Math.sin(orbit.yaw);
    return { x: (x * c + z * s) * AIM_RADIUS, z: (z * c - x * s) * AIM_RADIUS };
  }

  function updatePreview() {
    const p = toWorld(aim.x, aim.z);
    preview.position.set(p.x, FALL_FROM + (reducedMotion ? 0 : Math.sin(time * 3) * 0.04), p.z);
    preview.rotation.set(aim.tilt, orbit.yaw, 0);
  }

  function updateCamera(dt) {
    if (!dragging) {
      orbit.yaw += spin * dt;
      spin *= Math.exp(-dt * 4);
    }
    shake = Math.max(0, shake - dt * 1.6);
    // 縦長でも横長でもコップ全体が入る距離にする
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(3.2 / half, 1.95 / (half * camera.aspect));
    const target = new THREE.Vector3(0, 2.4, 0);
    camera.position.set(
      Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * distance,
      target.y + Math.sin(orbit.pitch) * distance,
      Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * distance,
    );
    if (!reducedMotion && shake > 0) {
      camera.position.x += Math.sin(time * 70) * 0.06 * shake;
      camera.position.y += Math.sin(time * 57) * 0.06 * shake;
    }
    camera.lookAt(target);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ドラッグで左右にぐるぐる回し、上下に見下ろす角度を変える
  let dragging = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (dragging) return;
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    spin = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging?.id !== e.pointerId) return;
    const turn = (dragging.x - e.clientX) * 0.012;
    orbit.yaw += turn;
    orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + (e.clientY - dragging.y) * 0.006, 0.02, 1.2);
    const dt = (e.timeStamp - dragging.t) / 1000;
    if (dt > 0) spin = THREE.MathUtils.clamp(turn / dt, -8, 8);
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  const release = (e) => {
    if (dragging?.id !== e.pointerId) return;
    if (e.timeStamp - dragging.t > 80) spin = 0; // 止めてから離したら滑らせない
    dragging = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    updateCoins(dt);
    updateSurface(dt);
    updateSpill(dt);
    updateCamera(dt);
    updatePreview();
    renderer.render(scene, camera);
  });

  return {
    reset() {
      coinGroup.clear();
      coins = [];
      ripples = [];
      for (const d of drops) d.life = 0;
      bulge = bulgeTarget = 0;
      tremble = 0;
      waveTarget = 0;
      spill = -1;
      shake = 0;
    },
    /** 狙いを変える。x, z は -1〜1（z は手前が正）、angle は平ら0〜縦90 */
    setAim(x, z, angle) {
      aim.x = x;
      aim.z = z;
      aim.tilt = THREE.MathUtils.degToRad(angle);
    },
    /** 見本の硬貨を替える。null で隠す */
    setPreview(value) {
      preview.visible = value !== null;
      if (value === null) return;
      const { geometry, materials } = prototypes.get(value);
      preview.geometry = geometry;
      preview.material = materials;
    },
    /** 狙った場所に落とす。FALL_SECONDS 後に着水する。rough は入れ方の荒さ 0〜1 */
    drop(value, rough) {
      const { geometry, materials } = prototypes.get(value);
      const mesh = new THREE.Mesh(geometry, materials);
      const coin = {
        mesh, t: 0, done: false, splashed: false, bulge,
        ...toWorld(aim.x, aim.z), yaw: orbit.yaw, tilt: aim.tilt,
        sink: SINK_SECONDS * (1.3 - 0.5 * Math.sin(aim.tilt)), // 縦だと速く沈む
        strength: rough * (COINS.find((c) => c.value === value).volume / 0.84),
        rest: restingPlace(coins.length),
      };
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(coin.tilt, coin.yaw, 0);
      mesh.position.set(coin.x, FALL_FROM, coin.z);
      coins.push(coin);
      coinGroup.add(mesh);
    },
    setWater(nextBulge, nextTremble, nextWave) {
      bulgeTarget = nextBulge;
      tremble = nextTremble;
      waveTarget = nextWave;
    },
    overflow() {
      bulgeTarget = 0;
      tremble = 0;
      waveTarget = 0;
      spill = 0;
      shake = 1;
    },
  };
}
