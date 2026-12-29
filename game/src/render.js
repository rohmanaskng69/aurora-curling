// Aurora Curling rendering: arena, sheet, house, stones, brush trail, HUD.
// Everything is drawn with Canvas 2D; the aurora bands and ice sparkle are
// seeded so screenshots reproduce exactly.
'use strict';
let _seed = 20261228;
function seededRandom() {
  _seed |= 0; _seed = _seed + 0x6D2B79F5 | 0;
  let t = Math.imul(_seed ^ _seed >>> 15, 1 | _seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const STARS = Array.from({ length: 110 }, () => ({ x: seededRandom() * 1280, y: seededRandom() * 150, r: seededRandom() * 1.8 + 0.4, p: seededRandom() * 6.28 }));
const PEBBLE = Array.from({ length: 700 }, () => ({ x: SHEET.left + seededRandom() * (SHEET.right - SHEET.left), y: SHEET.top + seededRandom() * (SHEET.bottom - SHEET.top), r: seededRandom() * 1.6 + 0.4 }));

function drawArena(ctx, frame) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#0a1730'); g.addColorStop(0.55, '#0d2148'); g.addColorStop(1, '#050b1a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  // Aurora bands drifting over the arena roof.
  const bands = [['rgba(64,224,208,', 46], ['rgba(96,165,250,', 84], ['rgba(192,132,252,', 122]];
  bands.forEach(([col, base], b) => {
    ctx.fillStyle = col + '0.13)';
    ctx.beginPath(); ctx.moveTo(0, base);
    for (let x = 0; x <= 1280; x += 16)
      ctx.lineTo(x, base + Math.sin(x * 0.005 + frame * 0.008 + b * 2.1) * 26);
    ctx.lineTo(1280, base + 90); ctx.lineTo(0, base + 90); ctx.closePath(); ctx.fill();
  });
  for (const s of STARS) {
    ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(frame * 0.02 + s.p));
    ctx.fillStyle = '#e8f4ff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Crowd silhouettes along the far boards.
  ctx.fillStyle = 'rgba(10,22,44,0.9)';
  for (let x = 24; x < 1280; x += 34) {
    const bob = Math.sin(frame * 0.05 + x) * 2;
    ctx.beginPath(); ctx.arc(x, 128 + bob, 9, 0, 6.283); ctx.fill();
    ctx.fillRect(x - 10, 134 + bob, 20, 16);
  }
}

function drawSheet(ctx) {
  // Ice slab with a soft edge and pebbled texture.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.5, '#eef7ff'); ice.addColorStop(1, '#d4e9fa');
  ctx.fillStyle = ice;
  ctx.beginPath(); ctx.roundRect(SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 22); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(120,170,220,0.35)';
  for (const p of PEBBLE) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
  // Centre line and hog lines.
  ctx.strokeStyle = 'rgba(70,120,190,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(SHEET.left, HOUSE.y); ctx.lineTo(SHEET.right, HOUSE.y); ctx.stroke();
  ctx.fillStyle = 'rgba(220,60,60,0.75)';
  ctx.fillRect(HOG_FAR - 3, SHEET.top, 6, SHEET.bottom - SHEET.top);
  ctx.fillRect(300 - 3, SHEET.top, 6, SHEET.bottom - SHEET.top);
  ctx.fillStyle = 'rgba(40,80,150,0.85)'; ctx.font = 'bold 13px system-ui';
  ctx.fillText('HOG LINE', HOG_FAR - 34, SHEET.top + 22);
  // Hack.
  ctx.fillStyle = '#334155'; ctx.fillRect(HACK.x - 26, HACK.y - 16, 10, 32);
  ctx.fillStyle = 'rgba(40,80,150,0.85)'; ctx.fillText('HACK', HACK.x - 24, SHEET.top + 22);
  // House rings: 12ft blue, 8ft white, 4ft red, button.
  const ring = (r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, 6.283); ctx.fill(); };
  ring(HOUSE.r12, '#2f6fd0'); ring(HOUSE.r8, '#f4f9ff'); ring(HOUSE.r4, '#e23b3b'); ring(HOUSE.button, '#f4f9ff');
  ctx.strokeStyle = 'rgba(30,60,110,0.35)'; ctx.lineWidth = 1.5;
  [HOUSE.r12, HOUSE.r8, HOUSE.r4].forEach(r => { ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, 6.283); ctx.stroke(); });
  // Tee line + back line.
  ctx.strokeStyle = 'rgba(70,120,190,0.5)';
  ctx.beginPath(); ctx.moveTo(HOUSE.x, SHEET.top); ctx.lineTo(HOUSE.x, SHEET.bottom); ctx.stroke();
  ctx.fillStyle = 'rgba(220,60,60,0.6)'; ctx.fillRect(BACK_LINE, SHEET.top, 4, SHEET.bottom - SHEET.top);
}

function drawStone(ctx, s, highlight) {
  if (s.removed) return;
  const red = s.team === 'you';
  ctx.save();
  ctx.shadowColor = 'rgba(20,40,80,0.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  const body = ctx.createRadialGradient(s.x - 7, s.y - 8, 4, s.x, s.y, STONE_R + 2);
  body.addColorStop(0, '#f8fafc'); body.addColorStop(0.7, '#cbd5e1'); body.addColorStop(1, '#94a3b8');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R, 0, 6.283); ctx.fill();
  ctx.restore();
  // Running band + coloured handle that rotates with the stone's turn.
  ctx.strokeStyle = 'rgba(71,85,105,0.65)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R - 3, 0, 6.283); ctx.stroke();
  ctx.fillStyle = red ? '#e11d48' : '#f59e0b';
  ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, 6.283); ctx.fill();
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.roundRect(-9, -3, 18, 6, 3); ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = 'rgba(250,204,21,0.95)'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 7, 0, 6.283); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// The brush trail: a fading swept path ahead of the sliding stone, plus the
// broom head itself. This is the visible proof of sweeping in a still frame.
function drawBrushTrail(ctx, trail, sweeping) {
  if (!trail.length) return;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1], b = trail[i];
    ctx.strokeStyle = `rgba(56,189,248,${0.10 + 0.5 * i / trail.length})`;
    ctx.lineWidth = 4 + 14 * i / trail.length; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  const head = trail[trail.length - 1];
  ctx.save(); ctx.translate(head.x + 34, head.y); ctx.rotate(0.5);
  ctx.fillStyle = sweeping ? '#facc15' : '#38bdf8';
  ctx.beginPath(); ctx.roundRect(-6, -26, 12, 52, 6); ctx.fill();
  ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 3;
  for (let y = -22; y <= 22; y += 7) { ctx.beginPath(); ctx.moveTo(-6, y); ctx.lineTo(6, y); ctx.stroke(); }
  ctx.restore();
}

function drawAimGuide(ctx, angle, spin, power) {
  // Fading aim line to the broom: reading the curl is the skill, so the guide
  // shows the start of the bend, never the full predicted path.
  const sim = simulateThrow([], 'you', angle, DRAW_SPEED * (0.72 + power * 0.55), spin, null);
  const pts = sim.path.slice(0, 26);
  ctx.save();
  for (let i = 1; i < pts.length; i++) {
    ctx.strokeStyle = `rgba(225,29,72,${0.75 * (1 - i / pts.length)})`;
    ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
  }
  ctx.setLineDash([]);
  const broom = pts[pts.length - 1];
  if (broom) {
    ctx.fillStyle = '#e11d48';
    ctx.beginPath(); ctx.arc(broom.x, broom.y, 7, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui'; ctx.fillText('BROOM', broom.x - 22, broom.y - 14);
  }
  ctx.restore();
}

function drawHud(ctx, game) {
  ctx.fillStyle = 'rgba(6,18,38,0.88)';
  ctx.beginPath(); ctx.roundRect(28, 18, 1224, 86, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(96,165,250,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#f0f9ff'; ctx.font = '900 34px system-ui';
  ctx.fillText('AURORA CURLING', 52, 58);
  ctx.font = '600 15px system-ui'; ctx.fillStyle = '#93c5fd';
  ctx.fillText('Sweep the house · late curl · hammer wins ends', 54, 84);
  const cell = (x, label, value, colour) => {
    ctx.fillStyle = '#7dd3fc'; ctx.font = 'bold 13px system-ui'; ctx.fillText(label, x, 42);
    ctx.fillStyle = colour || '#fff'; ctx.font = '900 30px system-ui'; ctx.fillText(value, x, 78);
  };
  cell(560, 'END', `${Math.min(game.end, game.ends)} / ${game.ends}`);
  cell(680, 'HAMMER', game.hammer === 'you' ? 'YOU' : 'RIVAL', game.hammer === 'you' ? '#fda4af' : '#fcd34d');
  cell(830, 'YOU', String(game.score.you), '#fda4af');
  cell(930, 'RIVAL', String(game.score.rival), '#fcd34d');
  cell(1050, 'STONES LEFT', `${game.left.you} – ${game.left.rival}`);
  // Message strip under the sheet.
  ctx.fillStyle = 'rgba(6,18,38,0.88)';
  ctx.beginPath(); ctx.roundRect(28, 656, 1224, 48, 14); ctx.fill();
  ctx.fillStyle = '#e0f2fe'; ctx.font = '600 19px system-ui';
  ctx.fillText(game.message, 52, 687);
  if (game.phase === 'aim' || game.phase === 'charge') {
    // Power meter with the draw-weight sweet spot marked.
    const x = 880, y = 668, w = 330;
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.roundRect(x, y, w, 18, 9); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#38bdf8'); grad.addColorStop(0.55, '#4ade80'); grad.addColorStop(0.8, '#facc15'); grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(x, y, w * game.power, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(x + w * 0.51 - 2, y - 4, 4, 26);
    ctx.font = 'bold 12px system-ui'; ctx.fillText('DRAW', x + w * 0.51 - 16, y - 8);
    ctx.fillText('TAKEOUT', x + w - 58, y - 8);
  }
  if (game.phase === 'slide') {
    // Sweep stamina.
    const x = 880, y = 668, w = 330;
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.roundRect(x, y, w, 18, 9); ctx.fill();
    ctx.fillStyle = game.sweeping ? '#facc15' : '#38bdf8';
    ctx.beginPath(); ctx.roundRect(x, y, w * game.stamina, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui';
    ctx.fillText(game.sweeping ? 'SWEEPING — farther + straighter' : 'HOLD SPACE TO SWEEP', x + 60, y - 8);
  }
}
