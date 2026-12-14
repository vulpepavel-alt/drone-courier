import { W, H, generateWorld, renderWorld } from './world.js';
import { Drone, Bird, Particles } from './entities.js';
import { Input, STICK_RADIUS } from './input.js';
import { initAudio, sfx, toggleMute } from './audio.js';
import { clamp, rand, pick, dist } from './utils.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

const input = new Input(canvas, W, H);
const STEP = 1 / 60; // fixed simulation step
const BEST_KEY = 'drone-courier-best';
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const TAU = Math.PI * 2;

let best = Number(localStorage.getItem(BEST_KEY)) || 0;
let muted = false;
let s; // all state of the current run

// ---------------------------------------------------------------- setup

function newGame(state) {
  const world = generateWorld();
  const start = pick(world.spots);
  s = {
    state, // 'menu' | 'playing' | 'paused' | 'over'
    world,
    layer: renderWorld(world, dpr),
    drone: new Drone(start.x, start.y),
    birds: [],
    particles: new Particles(),
    texts: [],
    score: 0,
    deliveries: 0,
    combo: 0,
    battery: 100,
    job: null,
    birdTimer: 6,
    shake: 0,
    time: 0,
    newBest: false,
  };
  newJob();
}

function newJob() {
  const d = s.drone;
  const far = s.world.spots.filter((p) => dist(p.x, p.y, d.x, d.y) > 220);
  const p = pick(far.length ? far : s.world.spots);
  s.job = { phase: 'pickup', pickup: { x: p.x, y: p.y }, drop: null, timeLeft: 0, total: 1 };
}

function popup(x, y, text, color) {
  s.texts.push({ x, y, text, color, life: 1.2 });
}

// ---------------------------------------------------------------- update

function update(dt) {
  s.time += dt;
  if (input.consume('mute')) muted = toggleMute();
  const startPressed = () => input.consume('start') || input.consume('tap');

  switch (s.state) {
    case 'menu':
      s.drone.update(dt, 0, 0);
      if (startPressed()) { initAudio(); newGame('playing'); }
      return;
    case 'over':
      s.particles.update(dt);
      updateTexts(dt);
      if (startPressed()) newGame('playing');
      return;
    case 'paused':
      if (input.consume('pause') || startPressed()) s.state = 'playing';
      return;
  }

  if (input.consume('pause')) { s.state = 'paused'; return; }

  const d = s.drone;
  const [ax, ay] = input.axis();
  d.update(dt, ax, ay);
  collideWithWorld(d);

  // Battery drains faster as the game goes on, and a bit less while hovering.
  const drain = (1.4 + s.deliveries * 0.06) * (d.speed > 40 ? 1 : 0.6);
  s.battery -= drain * dt;

  for (const c of s.world.chargers) {
    if (dist(c.x, c.y, d.x, d.y) < 30) {
      s.battery = Math.min(100, s.battery + 22 * dt);
      if (Math.random() < 0.3) s.particles.emit(d.x + rand(-12, 12), d.y + rand(-12, 12), 1, '#ffe066', 40, 0.5, 2);
    }
  }

  updateJob(dt, d);
  updateBirds(dt, d);
  s.particles.update(dt);
  updateTexts(dt);
  s.shake = Math.max(0, s.shake - dt * 30);

  if (s.battery <= 0) gameOver();
}

function updateJob(dt, d) {
  const j = s.job;
  if (j.phase === 'pickup') {
    if (dist(j.pickup.x, j.pickup.y, d.x, d.y) < 26) {
      d.carrying = true;
      sfx.pickup();
      const far = s.world.spots.filter((p) => dist(p.x, p.y, j.pickup.x, j.pickup.y) > 320);
      const p = pick(far);
      j.phase = 'deliver';
      j.drop = { x: p.x, y: p.y };
      // Time limit scales with distance and gets tighter with every delivery.
      j.total = j.timeLeft = Math.max(5, 4 + dist(p.x, p.y, d.x, d.y) / 90 - s.deliveries * 0.08);
      popup(d.x, d.y - 24, 'Package!', '#ffd27a');
    }
    return;
  }

  j.timeLeft -= dt;
  if (dist(j.drop.x, j.drop.y, d.x, d.y) < 28) {
    s.combo++;
    const mult = Math.min(s.combo, 5);
    const gain = (100 + Math.round(j.timeLeft * 15)) * mult;
    s.score += gain;
    s.deliveries++;
    s.battery = Math.min(100, s.battery + 10);
    d.carrying = false;
    sfx.deliver();
    s.particles.emit(j.drop.x, j.drop.y, 24, '#5cff9d', 180, 0.7, 3);
    popup(j.drop.x, j.drop.y - 26, `+${gain}${mult > 1 ? `  x${mult}` : ''}`, '#5cff9d');
    newJob();
  } else if (j.timeLeft <= 0) {
    s.combo = 0;
    d.carrying = false;
    sfx.late();
    popup(d.x, d.y - 24, 'Too late!', '#ff6b6b');
    newJob();
  }
}

function updateBirds(dt, d) {
  s.birdTimer -= dt;
  if (s.birdTimer <= 0) {
    spawnBird();
    s.birdTimer = Math.max(1.3, 5.5 - s.deliveries * 0.3) * rand(0.8, 1.2);
  }

  for (const b of s.birds) {
    b.update(dt, d.x, d.y);
    if (dist(b.x, b.y, d.x, d.y) < b.r + d.r) {
      b.dead = true;
      s.battery -= 15;
      d.vx += Math.cos(b.angle) * 260;
      d.vy += Math.sin(b.angle) * 260;
      d.flash = 0.8;
      s.shake = 10;
      sfx.hit();
      s.particles.emit(b.x, b.y, 14, '#bfc3cc', 150, 0.8, 3);
      popup(d.x, d.y - 24, '-15 ⚡', '#ff6b6b');
    }
  }
  s.birds = s.birds.filter((b) => !b.dead && !b.isGone(W, H));
}

function spawnBird() {
  let x, y;
  switch (Math.floor(rand(0, 4))) {
    case 0: x = -30; y = rand(0, H); break;
    case 1: x = W + 30; y = rand(0, H); break;
    case 2: x = rand(0, W); y = -30; break;
    default: x = rand(0, W); y = H + 30;
  }
  const angle = Math.atan2(s.drone.y - y, s.drone.x - x);
  s.birds.push(new Bird(x, y, Math.min(190, 105 + s.deliveries * 4), angle));
}

/** Circle-vs-rectangle collision against every building, with a bounce. */
function collideWithWorld(d) {
  for (const b of s.world.buildings) {
    const nx = clamp(d.x, b.x, b.x + b.w);
    const ny = clamp(d.y, b.y, b.y + b.h);
    let dx = d.x - nx;
    let dy = d.y - ny;
    const dd = Math.hypot(dx, dy);
    if (dd >= d.r) continue;

    if (dd === 0) { dx = 0; dy = -1; } else { dx /= dd; dy /= dd; }
    d.x = nx + dx * d.r;
    d.y = ny + dy * d.r;

    const vn = d.vx * dx + d.vy * dy; // velocity into the wall
    if (vn < 0) {
      d.vx -= 1.6 * vn * dx;
      d.vy -= 1.6 * vn * dy;
      if (-vn > 140) {
        s.battery -= Math.round(-vn / 40);
        s.shake = Math.min(12, -vn / 25);
        d.flash = 0.4;
        sfx.bump();
        s.particles.emit(nx, ny, 8, '#ffd27a', 120, 0.4, 2);
      }
    }
  }

  if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * 0.5; }
  if (d.x > W - d.r) { d.x = W - d.r; d.vx = -Math.abs(d.vx) * 0.5; }
  if (d.y < d.r) { d.y = d.r; d.vy = Math.abs(d.vy) * 0.5; }
  if (d.y > H - d.r) { d.y = H - d.r; d.vy = -Math.abs(d.vy) * 0.5; }
}

function updateTexts(dt) {
  for (const t of s.texts) { t.life -= dt; t.y -= 30 * dt; }
  s.texts = s.texts.filter((t) => t.life > 0);
}

function gameOver() {
  s.battery = 0;
  s.state = 'over';
  s.drone.carrying = false;
  sfx.over();
  s.particles.emit(s.drone.x, s.drone.y, 40, '#ff9f43', 220, 1, 3);
  if (s.score > best) {
    best = s.score;
    s.newBest = true;
    localStorage.setItem(BEST_KEY, String(best));
  }
}

// ---------------------------------------------------------------- render

function render() {
  const g = ctx;
  const t = s.time;

  g.save();
  if (s.shake > 0) g.translate(rand(-s.shake, s.shake) * 0.5, rand(-s.shake, s.shake) * 0.5);

  g.drawImage(s.layer, 0, 0, W, H);
  for (const c of s.world.chargers) drawCharger(g, c, t);

  if (s.state !== 'menu') {
    const j = s.job;
    if (j.phase === 'pickup') drawPackage(g, j.pickup, t);
    else drawDropZone(g, j.drop, t, j.timeLeft / j.total);
  }

  for (const b of s.birds) b.draw(g);
  s.particles.draw(g);
  if (s.state !== 'over') s.drone.draw(g, t);
  if (s.state === 'playing') drawPointer(g);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 16px ${FONT}`;
  for (const p of s.texts) {
    g.globalAlpha = Math.min(1, p.life * 2);
    g.fillStyle = p.color;
    g.fillText(p.text, p.x, p.y);
  }
  g.globalAlpha = 1;
  g.restore();

  if (s.state !== 'menu') drawHUD(g);
  if (s.state === 'playing' && input.touch) drawJoystick(g);
  if (s.state === 'menu') drawMenu(g, t);
  if (s.state === 'paused') drawOverlay(g, 'PAUSED', ['Press P, Enter or tap to continue']);
  if (s.state === 'over') drawGameOver(g, t);
}

function drawCharger(g, c, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  g.fillStyle = 'rgba(255, 224, 102, 0.12)';
  g.beginPath(); g.arc(c.x, c.y, 26, 0, TAU); g.fill();
  g.strokeStyle = `rgba(255, 224, 102, ${0.4 + pulse * 0.5})`;
  g.lineWidth = 2;
  g.beginPath(); g.arc(c.x, c.y, 26, 0, TAU); g.stroke();

  g.fillStyle = '#ffe066';
  g.beginPath();
  const bolt = [[-4, -12], [6, -12], [1, -2], [7, -2], [-5, 13], [-1, 2], [-7, 2]];
  bolt.forEach(([x, y], i) => (i ? g.lineTo(c.x + x, c.y + y) : g.moveTo(c.x + x, c.y + y)));
  g.closePath();
  g.fill();
}

function drawPackage(g, p, t) {
  const ring = (t * 30) % 26;
  g.strokeStyle = `rgba(255, 210, 122, ${1 - ring / 26})`;
  g.lineWidth = 2;
  g.beginPath(); g.arc(p.x, p.y, 12 + ring, 0, TAU); g.stroke();

  const bob = Math.sin(t * 4) * 3;
  g.fillStyle = 'rgba(0, 0, 0, 0.3)';
  g.beginPath(); g.ellipse(p.x + 4, p.y + 10, 11, 6, 0, 0, TAU); g.fill();

  const x = p.x - 9, y = p.y - 9 + bob;
  g.fillStyle = '#c98b4a';
  g.fillRect(x, y, 18, 18);
  g.strokeStyle = '#8a5a2b';
  g.lineWidth = 1.5;
  g.strokeRect(x, y, 18, 18);
  g.beginPath(); g.moveTo(x + 9, y); g.lineTo(x + 9, y + 18); g.stroke();
}

function timeColor(frac) {
  return frac > 0.5 ? '#5cff9d' : frac > 0.25 ? '#ffd166' : '#ff6b6b';
}

function drawDropZone(g, p, t, frac) {
  const color = timeColor(frac);
  g.fillStyle = color + '22';
  g.beginPath(); g.arc(p.x, p.y, 28, 0, TAU); g.fill();

  g.strokeStyle = color;
  g.lineWidth = 2;
  g.setLineDash([6, 6]);
  g.lineDashOffset = -t * 20;
  g.beginPath(); g.arc(p.x, p.y, 28, 0, TAU); g.stroke();
  g.setLineDash([]);

  // Countdown ring
  g.lineWidth = 4;
  g.beginPath(); g.arc(p.x, p.y, 35, -Math.PI / 2, -Math.PI / 2 + Math.max(0, frac) * TAU); g.stroke();

  g.fillStyle = color;
  g.beginPath(); g.moveTo(p.x - 7, p.y - 4); g.lineTo(p.x + 7, p.y - 4); g.lineTo(p.x, p.y + 6); g.closePath(); g.fill();
}

/** Small arrow next to the drone pointing at the current objective. */
function drawPointer(g) {
  const d = s.drone;
  const j = s.job;
  const target = j.phase === 'pickup' ? j.pickup : j.drop;
  if (dist(d.x, d.y, target.x, target.y) < 70) return;
  const a = Math.atan2(target.y - d.y, target.x - d.x);
  g.save();
  g.translate(d.x + Math.cos(a) * 34, d.y + Math.sin(a) * 34);
  g.rotate(a);
  g.fillStyle = j.phase === 'pickup' ? '#ffd27a' : timeColor(j.timeLeft / j.total);
  g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -6); g.lineTo(-5, 6); g.closePath(); g.fill();
  g.restore();
}

function drawHUD(g) {
  g.fillStyle = 'rgba(10, 12, 20, 0.65)';
  g.fillRect(0, 0, W, 44);

  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillStyle = '#e8ecf4';
  g.font = `700 18px ${FONT}`;
  g.fillText(`SCORE ${s.score}`, 16, 22);
  if (s.combo > 1) {
    g.fillStyle = '#5cff9d';
    g.fillText(`x${Math.min(s.combo, 5)}`, 16 + g.measureText(`SCORE ${s.score}`).width + 10, 22);
  }

  // Battery bar
  const bw = 220, bx = W / 2 - bw / 2, by = 15;
  const frac = clamp(s.battery / 100, 0, 1);
  const low = frac < 0.2 && Math.floor(s.time * 4) % 2 === 0;
  g.fillStyle = '#2a2f3c';
  g.beginPath(); g.roundRect(bx, by, bw, 14, 7); g.fill();
  g.fillStyle = low ? '#ffffff' : frac > 0.5 ? '#5cff9d' : frac > 0.25 ? '#ffd166' : '#ff6b6b';
  g.beginPath(); g.roundRect(bx, by, Math.max(14, bw * frac), 14, 7); g.fill();
  g.fillStyle = '#ffe066';
  g.font = `700 16px ${FONT}`;
  g.textAlign = 'right';
  g.fillText('⚡', bx - 8, 23);

  g.textAlign = 'right';
  g.fillStyle = '#8a93a6';
  g.font = `600 15px ${FONT}`;
  g.fillText(`📦 ${s.deliveries}   BEST ${Math.max(best, s.score)}${muted ? '   🔇' : ''}`, W - 16, 22);
}

function drawJoystick(g) {
  const t = input.touch;
  let dx = t.x - t.ox, dy = t.y - t.oy;
  const len = Math.hypot(dx, dy);
  if (len > STICK_RADIUS) { dx *= STICK_RADIUS / len; dy *= STICK_RADIUS / len; }
  g.fillStyle = 'rgba(255, 255, 255, 0.1)';
  g.beginPath(); g.arc(t.ox, t.oy, STICK_RADIUS, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.beginPath(); g.arc(t.ox + dx, t.oy + dy, 24, 0, TAU); g.fill();
}

function drawOverlay(g, title, lines, highlight) {
  g.fillStyle = 'rgba(10, 12, 20, 0.72)';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e8ecf4';
  g.font = `800 52px ${FONT}`;
  g.fillText(title, W / 2, H / 2 - 40 - lines.length * 14);
  g.font = `500 18px ${FONT}`;
  lines.forEach((line, i) => {
    g.fillStyle = i === highlight ? '#ffd27a' : '#aeb6c6';
    g.fillText(line, W / 2, H / 2 + 10 - lines.length * 14 + i * 30);
  });
}

function drawMenu(g, t) {
  drawOverlay(g, 'DRONE COURIER', [
    'Pick up 📦 packages and deliver them before the timer runs out.',
    'Recharge on ⚡ pads. Avoid birds and walls: they drain your battery.',
    'Fast deliveries in a row build a combo, up to x5.',
    '',
    'WASD / Arrows to fly  ·  touch: drag anywhere',
  ]);
  if (Math.floor(t * 2) % 2 === 0) {
    g.fillStyle = '#ffd27a';
    g.font = `700 20px ${FONT}`;
    g.fillText('Press Enter or tap to start', W / 2, H - 90);
  }
}

function drawGameOver(g, t) {
  const lines = [
    `Score: ${s.score}   ·   Deliveries: ${s.deliveries}`,
    s.newBest ? '★ New best score! ★' : `Best: ${best}`,
    '',
  ];
  drawOverlay(g, 'BATTERY DEPLETED', lines, s.newBest ? 1 : -1);
  if (Math.floor(t * 2) % 2 === 0) {
    g.fillStyle = '#ffd27a';
    g.font = `700 20px ${FONT}`;
    g.fillText('Press Enter or tap to fly again', W / 2, H / 2 + 80);
  }
}

// ---------------------------------------------------------------- loop

addEventListener('blur', () => { if (s.state === 'playing') s.state = 'paused'; });

let last = performance.now();
let acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000); // cap to avoid a spiral after a hidden tab
  last = now;
  while (acc >= STEP) {
    update(STEP);
    input.clearPressed();
    acc -= STEP;
  }
  render();
  requestAnimationFrame(frame);
}

// Open the game with ?debug to inspect the live state from the console: `game.state`.
if (new URLSearchParams(location.search).has('debug')) {
  window.game = { get state() { return s; } };
}

newGame('menu');
requestAnimationFrame(frame);
