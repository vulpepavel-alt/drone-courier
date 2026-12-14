import { rand, pick, dist } from './utils.js';

export const W = 960;
export const H = 640;
export const CELL = 80;
const COLS = W / CELL; // 12
const ROWS = H / CELL; // 8

const ROOF_COLORS = ['#5c6b8a', '#6d5a7f', '#4f7a78', '#7a6a55', '#596579', '#80606a'];

// Streets form a grid: columns 0, 4, 8, 11 and rows 0, 3, 6, 7.
const isStreet = (cx, cy) => cx % 4 === 0 || cx === COLS - 1 || cy % 3 === 0 || cy === ROWS - 1;
const LANES_X = [40, 360, 680, 920];
const LANES_Y = [40, 280, 560];

/** Builds a new random city: buildings (solid), parks, chargers and spawn spots on streets. */
export function generateWorld() {
  const buildings = [];
  const parks = [];
  const streets = [];

  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      const x = cx * CELL;
      const y = cy * CELL;
      if (isStreet(cx, cy)) {
        streets.push({ x: x + CELL / 2, y: y + CELL / 2 });
      } else if (Math.random() < 0.78) {
        const inset = 8;
        const w = CELL - inset * 2;
        buildings.push({
          x: x + inset, y: y + inset, w, h: w,
          height: rand(8, 22),
          color: pick(ROOF_COLORS),
          helipad: Math.random() < 0.12,
          units: Array.from({ length: Math.floor(rand(0, 3)) }, () => ({ x: rand(6, w - 18), y: rand(6, w - 14) })),
        });
      } else {
        parks.push({
          x, y,
          trees: Array.from({ length: 4 }, () => ({ x: x + rand(16, 64), y: y + rand(16, 64), r: rand(7, 12) })),
        });
      }
    }
  }

  const c1 = pick(streets);
  let c2;
  do { c2 = pick(streets); } while (dist(c1.x, c1.y, c2.x, c2.y) < 450);
  const chargers = [c1, c2].map((s) => ({ x: s.x, y: s.y }));
  const spots = streets.filter((s) => !chargers.some((c) => c.x === s.x && c.y === s.y));

  return { buildings, parks, chargers, spots };
}

/** Draws the static city once to an offscreen canvas, so each frame is a single drawImage. */
export function renderWorld(world, dpr) {
  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);

  // Asphalt and sidewalks
  g.fillStyle = '#262a35';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#353a47';
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (!isStreet(cx, cy)) g.fillRect(cx * CELL, cy * CELL, CELL, CELL);
    }
  }

  // Lane markings
  g.strokeStyle = 'rgba(255, 215, 120, 0.3)';
  g.lineWidth = 2;
  g.setLineDash([14, 14]);
  for (const y of LANES_Y) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (const x of LANES_X) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.setLineDash([]);

  // Parks
  for (const p of world.parks) {
    g.fillStyle = '#35603d';
    g.beginPath();
    g.roundRect(p.x + 5, p.y + 5, CELL - 10, CELL - 10, 8);
    g.fill();
    for (const t of p.trees) {
      g.fillStyle = 'rgba(0, 0, 0, 0.25)';
      g.beginPath(); g.arc(t.x + 4, t.y + 5, t.r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2c5233';
      g.beginPath(); g.arc(t.x, t.y, t.r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#4a8a52';
      g.beginPath(); g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2); g.fill();
    }
  }

  // Buildings: shadow, roof, bevel, rooftop details
  for (const b of world.buildings) {
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.fillRect(b.x + b.height * 0.5, b.y + b.height * 0.7, b.w, b.h);

    g.fillStyle = b.color;
    g.fillRect(b.x, b.y, b.w, b.h);
    g.fillStyle = 'rgba(255, 255, 255, 0.12)';
    g.fillRect(b.x, b.y, b.w, 3);
    g.fillRect(b.x, b.y, 3, b.h);
    g.fillStyle = 'rgba(0, 0, 0, 0.22)';
    g.fillRect(b.x, b.y + b.h - 3, b.w, 3);
    g.fillRect(b.x + b.w - 3, b.y, 3, b.h);

    for (const u of b.units) {
      g.fillStyle = '#9aa3b5';
      g.fillRect(b.x + u.x, b.y + u.y, 12, 8);
      g.strokeStyle = 'rgba(0, 0, 0, 0.3)';
      g.lineWidth = 1;
      g.strokeRect(b.x + u.x + 0.5, b.y + u.y + 0.5, 11, 7);
    }

    if (b.helipad) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, 17, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255, 255, 255, 0.45)';
      g.font = 'bold 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('H', cx, cy + 1);
    }
  }

  return canvas;
}
