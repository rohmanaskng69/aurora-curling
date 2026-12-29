// Aurora Curling physics: late-loaded curl, sweeping, elastic stone collisions.
// Sheet coordinates are canvas pixels. The house centre (button) is HOUSE.x/y.
// A draw-weight stone released from the hack should stop near the button:
// distance hack->button is about 880px, so with friction decel F the release
// speed for a dead draw is sqrt(2*F*880). F=52 gives ~302 px/s and a ~5.8s slide.
'use strict';
const SHEET = { left: 70, right: 1210, top: 150, bottom: 640 };
const HOUSE = { x: 1015, y: 395, r12: 150, r8: 100, r4: 52, button: 16 };
const HACK = { x: 135, y: 395 };
const HOG_FAR = 745;          // far hog line x: a stone must cross it (or touch a stone in play)
const BACK_LINE = 1192;       // fully past this and the stone is removed
const STONE_R = 21;
const FRICTION = 52;          // px/s^2 constant deceleration on pebbled ice
const DRAW_SPEED = Math.sqrt(2 * FRICTION * (HOUSE.x - HACK.x)); // ~302

function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 1, moving: false, removed: false, angle: 0, touched: false };
}
function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }

// One physics step. sweep=true while the brush works ahead of the stone:
// friction drops (stone travels farther) and curl is held straighter.
// Sweeping can never brake a stone or add curl.
function stepStone(s, dt, sweep) {
  if (!s.moving || s.removed) return;
  const v = stoneSpeed(s);
  if (v <= 0) { s.moving = false; return; }
  const ux = s.vx / v, uy = s.vy / v;
  // Late-loaded curl: lateral accel grows as the stone slows, so most of the
  // bend happens in the last stretch, exactly like a real curling stone.
  const curlC = sweep ? 2600 : 5200;
  const aLat = s.spin * curlC / (v + 90);
  s.vx += -uy * aLat * dt;
  s.vy += ux * aLat * dt;
  const fric = sweep ? FRICTION * 0.72 : FRICTION;
  const nv = Math.max(0, stoneSpeed(s) - fric * dt);
  const w = stoneSpeed(s) || 1;
  s.vx = s.vx / w * nv; s.vy = s.vy / w * nv;
  s.x += s.vx * dt; s.y += s.vy * dt;
  s.angle += s.spin * dt * (0.6 + v / 220);
  if (nv <= 0.5) { s.vx = 0; s.vy = 0; s.moving = false; }
}

// Equal-mass elastic disc collision: nose hit stops the shooter, offset hits
// deflect both stones. Returns true when a collision was resolved.
function collideStones(a, b) {
  if (a.removed || b.removed) return false;
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy, min = STONE_R * 2;
  if (d2 >= min * min || d2 === 0) return false;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return true;
  const rest = 0.92; // granite on granite keeps most of the energy
  const impulse = rel * (1 + rest) / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.moving = stoneSpeed(a) > 0.5; b.moving = stoneSpeed(b) > 0.5;
  a.touched = true; b.touched = true;
  return true;
}

// Stones that never crossed the far hog line (and touched nothing in play),
// crossed the back line, or left the sheet sideways are removed.
function applyLineRules(stones, thrown) {
  for (const s of stones) {
    if (s.removed || s.moving) continue;
    if (s.x - STONE_R > BACK_LINE) s.removed = true;
    if (s.y < SHEET.top + 6 || s.y > SHEET.bottom - 6) s.removed = true;
    if (s === thrown && s.x + STONE_R < HOG_FAR && !s.touched) s.removed = true;
  }
}

// Only one team scores per end: one point per own stone closer to the button
// than the opponent's closest stone. A blank end scores nothing.
function scoreEnd(stones) {
  const live = stones.filter(s => !s.removed &&
    Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) <= HOUSE.r12 + STONE_R);
  if (!live.length) return { team: null, points: 0, counting: [] };
  const dist = s => Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
  const sorted = [...live].sort((a, b) => dist(a) - dist(b));
  const winner = sorted[0].team;
  const bestOther = sorted.find(s => s.team !== winner);
  const limit = bestOther ? dist(bestOther) : Infinity;
  const counting = sorted.filter(s => s.team === winner && dist(s) < limit);
  return { team: winner, points: counting.length, counting };
}

// Simulate a throw headlessly; the AI uses this to pick weight and line, and
// the aim guide uses it to show where the stone starts to bend.
function simulateThrow(stones, team, angle, speed, spin, sweepPlan) {
  const ghost = makeStone(team, HACK.x, HACK.y);
  ghost.vx = Math.cos(angle) * speed; ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin; ghost.moving = true;
  const field = stones.filter(s => !s.removed).map(s => ({ ...s, vx: 0, vy: 0, moving: false }));
  const path = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 120;
  for (let t = 0; t < 14 && (ghost.moving || field.some(s => s.moving)); t += dt) {
    const sweep = sweepPlan ? sweepPlan(ghost, t) : false;
    stepStone(ghost, dt, sweep);
    for (const s of field) stepStone(s, dt, false);
    for (const s of field) collideStones(ghost, s);
    for (let i = 0; i < field.length; i++)
      for (let j = i + 1; j < field.length; j++) collideStones(field[i], field[j]);
    if (path.length < 400 && Math.hypot(ghost.x - path[path.length - 1].x, ghost.y - path[path.length - 1].y) > 14)
      path.push({ x: ghost.x, y: ghost.y });
  }
  return { stone: ghost, field, path };
}
