import { clamp, rand, angleDiff } from './utils.js';

const TAU = Math.PI * 2;

export class Drone {
  static ACCEL = 1100;
  static DRAG = 2.6;
  static MAX_SPEED = 330;

  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.r = 14;
    this.spin = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.carrying = false;
    this.flash = 0; // seconds of damage blink left
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  update(dt, ax, ay) {
    this.vx += ax * Drone.ACCEL * dt;
    this.vy += ay * Drone.ACCEL * dt;
    this.vx -= this.vx * Drone.DRAG * dt;
    this.vy -= this.vy * Drone.DRAG * dt;

    const sp = this.speed;
    if (sp > Drone.MAX_SPEED) {
      this.vx *= Drone.MAX_SPEED / sp;
      this.vy *= Drone.MAX_SPEED / sp;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.spin += dt * 40;
    const k = Math.min(1, dt * 8);
    this.tiltX += (ax - this.tiltX) * k;
    this.tiltY += (ay - this.tiltY) * k;
    this.flash = Math.max(0, this.flash - dt);
  }

  draw(g, time) {
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(this.x + 10, this.y + 14, 18, 14, 0, 0, TAU);
    g.fill();

    g.save();
    g.translate(this.x, this.y);
    // Fake a little perspective tilt in the direction of travel.
    g.scale(1 - Math.abs(this.tiltX) * 0.12, 1 - Math.abs(this.tiltY) * 0.12);

    g.strokeStyle = '#cfd6e4';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-16, -16); g.lineTo(16, 16);
    g.moveTo(16, -16); g.lineTo(-16, 16);
    g.stroke();

    if (this.carrying) {
      g.fillStyle = '#c98b4a';
      g.fillRect(-9, -9, 18, 18);
      g.strokeStyle = '#8a5a2b';
      g.lineWidth = 1.5;
      g.strokeRect(-9, -9, 18, 18);
      g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke();
    }

    const corners = [[-16, -16], [16, -16], [16, 16], [-16, 16]];
    corners.forEach(([cx, cy], i) => {
      g.fillStyle = 'rgba(200, 220, 255, 0.18)';
      g.beginPath(); g.arc(cx, cy, 10, 0, TAU); g.fill();
      g.save();
      g.translate(cx, cy);
      g.rotate(this.spin * (i % 2 ? 1 : -1));
      g.strokeStyle = 'rgba(230, 236, 248, 0.85)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
      g.restore();
      g.fillStyle = '#e8ecf4';
      g.beginPath(); g.arc(cx, cy, 2.5, 0, TAU); g.fill();
    });

    const blink = this.flash > 0 && Math.floor(time * 20) % 2 === 0;
    g.fillStyle = blink ? '#ff6b6b' : '#e8ecf4';
    g.beginPath(); g.arc(0, 0, this.carrying ? 5 : 7, 0, TAU); g.fill();
    g.fillStyle = this.carrying ? '#5cff9d' : '#58b7ff';
    g.beginPath(); g.arc(0, 0, 2.5, 0, TAU); g.fill();

    g.restore();
  }
}

export class Bird {
  static TURN_RATE = 1.7; // radians per second
  static HOMING_TIME = 7; // seconds before it gives up and flies away

  constructor(x, y, speed, angle) {
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.angle = angle;
    this.r = 11;
    this.life = 0;
    this.flap = rand(0, TAU);
    this.dead = false;
  }

  update(dt, tx, ty) {
    this.life += dt;
    this.flap += dt * 14;
    if (this.life < Bird.HOMING_TIME) {
      const want = Math.atan2(ty - this.y, tx - this.x);
      const turn = Bird.TURN_RATE * dt;
      this.angle += clamp(angleDiff(this.angle, want), -turn, turn);
    }
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;
  }

  isGone(w, h) {
    return this.life > Bird.HOMING_TIME && (this.x < -40 || this.x > w + 40 || this.y < -40 || this.y > h + 40);
  }

  draw(g) {
    g.fillStyle = 'rgba(0, 0, 0, 0.25)';
    g.beginPath(); g.ellipse(this.x + 12, this.y + 16, 9, 6, 0, 0, TAU); g.fill();

    g.save();
    g.translate(this.x, this.y);
    g.rotate(this.angle);
    const span = 14 * (0.55 + 0.45 * Math.sin(this.flap));
    g.fillStyle = '#2d2d36';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(3, 0);
      g.lineTo(-5, side * span);
      g.lineTo(-8, side * 2);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#44444f';
    g.beginPath(); g.ellipse(0, 0, 8, 4, 0, 0, TAU); g.fill();
    g.fillStyle = '#f0a030';
    g.beginPath(); g.moveTo(7, -2); g.lineTo(12, 0); g.lineTo(7, 2); g.closePath(); g.fill();
    g.restore();
  }
}

export class Particles {
  constructor(max = 400) {
    this.items = [];
    this.max = max;
  }

  emit(x, y, count, color, speed, life, size) {
    for (let i = 0; i < count && this.items.length < this.max; i++) {
      const a = rand(0, TAU);
      const s = rand(speed * 0.3, speed);
      this.items.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, maxLife: life, color, size });
    }
  }

  update(dt) {
    for (const p of this.items) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
      p.life -= dt;
    }
    this.items = this.items.filter((p) => p.life > 0);
  }

  draw(g) {
    for (const p of this.items) {
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      g.fillStyle = p.color;
      g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    g.globalAlpha = 1;
  }
}
