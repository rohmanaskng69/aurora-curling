// Aurora Curling — a complete curling match against the Rival skip.
// Mouse aims the broom, hold mouse to charge weight, release to throw.
// Q/E (or A/D) choose the turn. Hold SPACE while your stone slides to sweep:
// it travels farther and holds its line, but stamina drains. Four ends,
// four stones each per end, hammer throws last, only one team scores per end.
'use strict';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const game = {
  phase: 'title',           // title | aim | charge | slide | ai-think | end-card | over
  frame: 0, end: 1, ends: 4, stonesPerEnd: 4,
  hammer: 'rival', turn: 'you',
  score: { you: 0, rival: 0 }, left: { you: 4, rival: 4 },
  stones: [], thrown: null, trail: [], particles: [],
  aimAngle: 0, spin: 1, power: 0.51, chargeDir: 1,
  sweeping: false, stamina: 1, message: '', timer: 0, lastResult: null,
  mouse: { x: HOUSE.x, y: HOUSE.y }, keys: {},
};
window.__GAME__ = game;

function resetEnd() {
  game.stones = []; game.thrown = null; game.trail = [];
  game.left = { you: game.stonesPerEnd, rival: game.stonesPerEnd };
  game.turn = game.hammer === 'you' ? 'rival' : 'you'; // hammer throws last
  game.stamina = 1; game.power = 0.51;
  beginTurn();
}
function resetMatch() {
  game.end = 1; game.hammer = 'rival';
  game.score = { you: 0, rival: 0 }; game.lastResult = null;
  resetEnd();
}
function beginTurn() {
  if (game.left.you + game.left.rival === 0) return finishEnd();
  game.phase = game.turn === 'you' ? 'aim' : 'ai-think';
  game.timer = 0; game.power = 0.51; game.stamina = 1;
  game.message = game.turn === 'you'
    ? `End ${game.end}: your stone — aim with mouse, Q/E turn, hold mouse for weight`
    : `End ${game.end}: Rival skip is reading the ice…`;
}
function throwStone(team, angle, speed, spin) {
  const s = makeStone(team, HACK.x, HACK.y);
  s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed;
  s.spin = spin; s.moving = true;
  game.stones.push(s); game.thrown = s; game.trail = [];
  game.left[team]--; game.phase = 'slide'; game.sweeping = false;
  game.message = team === 'you' ? 'Stone away — HOLD SPACE to sweep it farther and straighter!'
                                : 'Rival stone sliding… watch the late curl.';
  playTone(team === 'you' ? 520 : 392, 0.12, 'sine');
}

// The Rival skip plans with the same physics the player faces: it tries
// draws, guards and takeouts in simulation and picks the shot that leaves
// it counting, with human-sized error so it can be beaten.
function planAiShot() {
  const candidates = [];
  const live = game.stones.filter(s => !s.removed);
  const bestYou = live.filter(s => s.team === 'you')
    .sort((a, b) => Math.hypot(a.x - HOUSE.x, a.y - HOUSE.y) - Math.hypot(b.x - HOUSE.x, b.y - HOUSE.y))[0];
  const targets = [];
  if (bestYou && Math.hypot(bestYou.x - HOUSE.x, bestYou.y - HOUSE.y) < HOUSE.r12 + STONE_R)
    targets.push({ kind: 'takeout', x: bestYou.x, y: bestYou.y, speed: DRAW_SPEED * 1.28 });
  targets.push({ kind: 'draw', x: HOUSE.x, y: HOUSE.y, speed: DRAW_SPEED });
  targets.push({ kind: 'draw', x: HOUSE.x - 46, y: HOUSE.y + 58, speed: DRAW_SPEED * 0.985 });
  targets.push({ kind: 'guard', x: HOUSE.x - 215, y: HOUSE.y - 10, speed: DRAW_SPEED * 0.86 });
  for (const t of targets) {
    for (const spin of [1, -1]) {
      for (let da = -0.05; da <= 0.05; da += 0.01) {
        for (let ds = 0.96; ds <= 1.045; ds += 0.021) {
          const angle = Math.atan2(t.y - HACK.y, t.x - HACK.x) + da - spin * 0.045;
          const sim = simulateThrow(game.stones, 'rival', angle, t.speed * ds, spin, null);
          const after = [...sim.field, sim.stone];
          const sc = scoreEnd(after);
          let value = sc.team === 'rival' ? sc.points * 100 : sc.team === 'you' ? -sc.points * 100 : 0;
          const d = Math.hypot(sim.stone.x - HOUSE.x, sim.stone.y - HOUSE.y);
          value += Math.max(0, 60 - d * 0.25);
          if (t.kind === 'guard' && sim.stone.x > HOG_FAR && sim.stone.x < HOUSE.x - 130) value += 18;
          candidates.push({ angle, speed: t.speed * ds, spin, value });
        }
      }
    }
  }
  candidates.sort((a, b) => b.value - a.value);
  const pick = candidates[Math.floor(Math.random() * Math.min(6, candidates.length))] || candidates[0];
  const errA = (Math.random() - 0.5) * 0.012, errS = 1 + (Math.random() - 0.5) * 0.016;
  return { angle: pick.angle + errA, speed: pick.speed * errS, spin: pick.spin };
}

function finishEnd() {
  const result = scoreEnd(game.stones);
  game.lastResult = result;
  if (result.team) {
    game.score[result.team] += result.points;
    game.hammer = result.team === 'you' ? 'rival' : 'you'; // loser gets hammer
    burst(HOUSE.x, HOUSE.y, result.team === 'you' ? '#fda4af' : '#fcd34d');
    playTone(result.team === 'you' ? 784 : 330, 0.35, 'triangle');
  }
  game.phase = 'end-card'; game.timer = 0;
  game.message = result.team
    ? `End ${game.end}: ${result.team === 'you' ? 'YOU' : 'RIVAL'} score ${result.points} — click to continue`
    : `End ${game.end}: blank end, hammer stays — click to continue`;
}
function nextEnd() {
  if (game.end >= game.ends) {
    game.phase = 'over';
    const won = game.score.you > game.score.rival, tied = game.score.you === game.score.rival;
    game.message = tied ? `Match tied ${game.score.you}–${game.score.rival}. Click to play again.`
      : won ? `YOU WIN THE MATCH ${game.score.you}–${game.score.rival}! Click to play again.`
            : `Rival takes the match ${game.score.rival}–${game.score.you}. Click for a rematch.`;
    if (won) { burst(640, 300, '#facc15'); burst(420, 380, '#38bdf8'); burst(860, 380, '#fda4af'); }
    return;
  }
  game.end++; resetEnd();
}

function burst(x, y, colour) {
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * 6.283, sp = 60 + Math.random() * 260;
    game.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, life: 1, colour, r: 2 + Math.random() * 3.5 });
  }
}
let audio = null;
function playTone(freq, seconds, type) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
    osc.connect(gain).connect(audio.destination); osc.start(); osc.stop(audio.currentTime + seconds);
  } catch (e) { /* sound is a bonus, never a blocker */ }
}

function update(dt) {
  game.frame++;
  for (const p of game.particles) {
    p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 0.8;
  }
  game.particles = game.particles.filter(p => p.life > 0);
  if (game.phase === 'aim') {
    game.aimAngle = Math.atan2(game.mouse.y - HACK.y, Math.max(game.mouse.x, HACK.x + 60) - HACK.x);
    game.aimAngle = Math.max(-0.22, Math.min(0.22, game.aimAngle));
  } else if (game.phase === 'charge') {
    game.power += game.chargeDir * dt * 0.85;
    if (game.power > 1) { game.power = 1; game.chargeDir = -1; }
    if (game.power < 0.08) { game.power = 0.08; game.chargeDir = 1; }
  } else if (game.phase === 'ai-think') {
    game.timer += dt;
    if (game.timer > 0.9) { const shot = planAiShot(); throwStone('rival', shot.angle, shot.speed, shot.spin); }
  } else if (game.phase === 'slide') {
    const wantSweep = game.thrown && game.thrown.team === 'you' && (game.keys[' '] || game.keys['Space']);
    game.sweeping = !!(wantSweep && game.stamina > 0 && game.thrown.moving);
    if (game.sweeping) game.stamina = Math.max(0, game.stamina - dt * 0.34);
    else game.stamina = Math.min(1, game.stamina + dt * 0.10);
    const steps = 4, sdt = dt / steps;
    for (let i = 0; i < steps; i++) {
      for (const s of game.stones) stepStone(s, sdt, s === game.thrown && game.sweeping);
      for (let a = 0; a < game.stones.length; a++)
        for (let b = a + 1; b < game.stones.length; b++)
          if (collideStones(game.stones[a], game.stones[b])) playTone(180, 0.07, 'square');
    }
    if (game.thrown && game.thrown.moving) {
      game.trail.push({ x: game.thrown.x, y: game.thrown.y });
      if (game.trail.length > 46) game.trail.shift();
    }
    if (!game.stones.some(s => s.moving)) {
      applyLineRules(game.stones, game.thrown);
      game.turn = game.turn === 'you' ? 'rival' : 'you';
      if (game.left[game.turn] === 0 && game.left[game.turn === 'you' ? 'rival' : 'you'] > 0)
        game.turn = game.turn === 'you' ? 'rival' : 'you';
      game.sweeping = false;
      setTimeout(beginTurn, SHOT ? 0 : 650);
      game.phase = 'settle';
    }
  }
}

function drawTitle() {
  ctx.fillStyle = 'rgba(5,14,30,0.72)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0f9ff'; ctx.font = '900 92px system-ui';
  ctx.fillText('AURORA CURLING', 640, 252);
  ctx.fillStyle = '#7dd3fc'; ctx.font = '700 30px system-ui';
  ctx.fillText('Sweep the house. Read the late curl. Steal the hammer.', 640, 306);
  ctx.fillStyle = '#e0f2fe'; ctx.font = '600 23px system-ui';
  const lines = [
    'Mouse aims the broom · Q/E choose the turn · hold mouse for weight, release to throw',
    'Hold SPACE while your stone slides to sweep — farther and straighter, stamina permitting',
    'Draw to the button, guard the house, or take out the Rival shot stone',
    '4 ends · 4 stones each · only one team scores per end · hammer throws last',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 386 + i * 40));
  ctx.fillStyle = '#facc15'; ctx.font = '900 34px system-ui';
  ctx.fillText('CLICK TO PLAY', 640, 600);
  ctx.textAlign = 'left';
}

function draw() {
  drawArena(ctx, game.frame);
  drawSheet(ctx);
  drawBrushTrail(ctx, game.trail, game.sweeping);
  const counting = game.lastResult && game.phase === 'end-card' ? game.lastResult.counting : [];
  for (const s of game.stones) drawStone(ctx, s, counting.includes(s));
  if (game.phase === 'aim' || game.phase === 'charge') {
    const ready = makeStone('you', HACK.x, HACK.y); ready.angle = game.frame * 0.02;
    drawStone(ctx, ready, true);
    drawAimGuide(ctx, game.aimAngle - game.spin * 0.045, game.spin, game.power);
    ctx.fillStyle = '#be123c'; ctx.font = '900 22px system-ui';
    ctx.fillText(game.spin > 0 ? 'TURN: CURLS DOWN ↘' : 'TURN: CURLS UP ↗', 120, 620);
  }
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawHud(ctx, game);
  if (game.phase === 'title') drawTitle();
  if (game.phase === 'over') {
    ctx.fillStyle = 'rgba(5,14,30,0.55)'; ctx.fillRect(0, 120, 1280, 520);
    ctx.textAlign = 'center'; ctx.fillStyle = '#f0f9ff'; ctx.font = '900 64px system-ui';
    ctx.fillText(game.score.you > game.score.rival ? 'CHAMPION OF THE ICE' : 'MATCH COMPLETE', 640, 330);
    ctx.font = '900 44px system-ui'; ctx.fillStyle = '#facc15';
    ctx.fillText(`YOU ${game.score.you} — ${game.score.rival} RIVAL`, 640, 410);
    ctx.textAlign = 'left';
  }
}

canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  game.mouse.x = (e.clientX - r.left) * 1280 / r.width;
  game.mouse.y = (e.clientY - r.top) * 720 / r.height;
});
canvas.addEventListener('mousedown', () => {
  if (game.phase === 'title') { resetMatch(); return; }
  if (game.phase === 'over') { game.phase = 'title'; return; }
  if (game.phase === 'end-card') { nextEnd(); return; }
  if (game.phase === 'aim') { game.phase = 'charge'; game.power = 0.08; game.chargeDir = 1; }
});
canvas.addEventListener('mouseup', () => {
  if (game.phase !== 'charge') return;
  const speed = DRAW_SPEED * (0.72 + game.power * 0.55);
  throwStone('you', game.aimAngle - game.spin * 0.045, speed, game.spin);
});
window.addEventListener('keydown', e => {
  game.keys[e.key] = true; game.keys[e.code] = true;
  if (e.key === 'q' || e.key === 'a' || e.key === 'Q' || e.key === 'A') game.spin = -1;
  if (e.key === 'e' || e.key === 'd' || e.key === 'E' || e.key === 'D') game.spin = 1;
  if (e.key === 'r' || e.key === 'R') { game.phase = 'title'; }
  if (e.key === ' ') e.preventDefault();
});
window.addEventListener('keyup', e => { game.keys[e.key] = false; game.keys[e.code] = false; });

// Deterministic screenshot scenes: real game state, posed mid-match so the
// sheet, house, both teams, brush trail, end, hammer and score all show.
function poseShot(name) {
  resetMatch();
  game.end = 3; game.score = { you: 4, rival: 3 }; game.hammer = 'you';
  game.left = { you: 2, rival: 1 };
  const put = (team, x, y, angle) => { const s = makeStone(team, x, y); s.angle = angle; game.stones.push(s); return s; };
  put('you', HOUSE.x - 18, HOUSE.y - 24, 0.7);
  put('rival', HOUSE.x + 62, HOUSE.y + 44, 2.1);
  put('you', HOUSE.x - 96, HOUSE.y + 78, 1.4);
  put('rival', HOUSE.x - 238, HOUSE.y - 8, 0.2);   // guard
  put('you', HOUSE.x + 118, HOUSE.y - 66, 2.8);
  if (name === 'cover' || name === 'play') {
    const s = put('you', 700, 438, 1.1); s.moving = true; s.vx = 150; s.vy = -14; s.spin = 1;
    game.thrown = s; game.phase = 'slide'; game.sweeping = true; game.stamina = 0.62;
    game.trail = Array.from({ length: 30 }, (_, i) => ({ x: 470 + i * 8, y: 486 - i * 1.7 + Math.sin(i * 0.5) * 5 }));
    game.message = 'End 3: sweeping hard — the stone holds its line toward the house!';
  } else if (name === 'aim') {
    game.phase = 'aim'; game.power = 0.51; game.spin = 1; game.aimAngle = 0.02;
    game.message = 'End 3: aim the broom outside the curl, hold mouse for draw weight';
  } else if (name === 'end') {
    game.phase = 'end-card';
    game.lastResult = scoreEnd(game.stones);
    game.message = 'End 3: YOU score 2 — hammer passes to the Rival';
    burst(HOUSE.x, HOUSE.y, '#facc15');
    for (let i = 0; i < 26; i++) update(1 / 60);
  }
  game.frame = 420;
  draw();
  window.__shotReady = true;
}

if (SHOT) poseShot(SHOT);
else {
  game.message = 'Welcome to Aurora Curling';
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (game.phase !== 'title') update(dt); else game.frame++;
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
