/** 硬貨のオリジナルデザイン。3Dモデルとボタンの両方で使う */
const TAU = Math.PI * 2;

const polygon = (n) => (a) => {
  const step = TAU / n;
  const local = ((((a - Math.PI / 2) % step) + step) % step) - step / 2;
  // 角を少し落とした正多角形
  return Math.min(1, (Math.cos(Math.PI / n) / Math.cos(local)) * 1.04);
};

const OUTLINES = {
  circle: () => 1,
  pentagon: polygon(5),
  hexagon: polygon(6),
  octagon: polygon(8),
  scallop: (a) => 0.95 + 0.05 * Math.cos(a * 14),
  flower: (a) => 0.92 + 0.08 * Math.cos(a * 8),
};

/** 半径1に収まる輪郭の点列 */
export function outlinePoints(outline, segments = 96) {
  const radius = OUTLINES[outline];
  return Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * TAU;
    return [Math.cos(a) * radius(a), Math.sin(a) * radius(a)];
  });
}

// 原点中心、およそ ±1 の範囲に描く
const MOTIFS = {
  drop(c) {
    c.moveTo(0, -1);
    c.bezierCurveTo(0.25, -0.45, 0.7, -0.05, 0.7, 0.35);
    c.arc(0, 0.35, 0.7, 0, Math.PI);
    c.bezierCurveTo(-0.7, -0.05, -0.25, -0.45, 0, -1);
  },
  star(c) {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.5 : 1;
      const a = (i / 10) * TAU - Math.PI / 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
  },
  fish(c) {
    c.ellipse(-0.2, 0, 0.75, 0.48, 0, 0, TAU);
    c.moveTo(0.4, 0);
    c.lineTo(1, -0.5);
    c.lineTo(1, 0.5);
    c.closePath();
  },
  leaf(c) {
    c.moveTo(-0.85, 0.7);
    c.bezierCurveTo(-0.9, -0.6, 0.1, -0.95, 0.95, -0.8);
    c.bezierCurveTo(0.95, 0.2, 0.3, 0.95, -0.85, 0.7);
  },
  jelly(c) {
    c.arc(0, -0.15, 0.75, Math.PI, 0);
    for (let i = 0; i < 3; i++) {
      const x = 0.75 - i * 0.5;
      c.lineTo(x, 0.75);
      c.arc(x - 0.125, 0.75, 0.125, 0, Math.PI);
      c.lineTo(x - 0.25, 0.1);
      if (i < 2) c.lineTo(x - 0.5, 0.1);
    }
    c.lineTo(-0.75, 0.1);
    c.closePath();
  },
  whale(c) {
    c.moveTo(-1, 0.1);
    c.bezierCurveTo(-0.95, -0.75, 0.25, -0.75, 0.5, 0);
    c.lineTo(0.62, -0.25);
    c.lineTo(0.4, -0.7);
    c.lineTo(0.75, -0.5);
    c.lineTo(1.05, -0.75);
    c.lineTo(0.9, -0.2);
    c.bezierCurveTo(0.9, 0.9, -0.95, 0.9, -1, 0.1);
  },
};

/** (x, y) を中心に、およそ半径 r の白いモチーフを描く */
export function drawMotif(ctx, motif, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.beginPath();
  MOTIFS[motif](ctx);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
}

/** size×size に面を描く。clip=false なら全面を塗る（3Dテクスチャ用） */
export function drawCoin(ctx, size, coin, { clip = true } = {}) {
  const { color, motif, outline } = coin.design;
  const r = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(r, r);
  const trace = (scale) => {
    ctx.beginPath();
    for (const [x, y] of outlinePoints(outline)) ctx.lineTo(x * r * scale, -y * r * scale);
    ctx.closePath();
  };
  ctx.fillStyle = color;
  if (clip) {
    trace(0.98);
    ctx.fill();
  } else {
    ctx.fillRect(-r, -r, size, size);
  }
  trace(0.84);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = size * 0.03;
  ctx.stroke();

  drawMotif(ctx, motif, 0, -r * 0.3, r * 0.36);

  ctx.fillStyle = '#17324d';
  ctx.font = `900 ${size * (coin.label.length > 2 ? 0.27 : 0.33)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.07;
  ctx.strokeStyle = '#fff';
  ctx.strokeText(coin.label, 0, r * 0.37);
  ctx.fillText(coin.label, 0, r * 0.37);
  ctx.restore();
}
