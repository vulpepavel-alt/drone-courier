// Maps raw keys to game actions, so game logic never deals with key codes.
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Enter: 'start', Space: 'start',
  Escape: 'pause', KeyP: 'pause',
  KeyM: 'mute',
};

const STICK_RADIUS = 60;

export class Input {
  constructor(canvas, width, height) {
    this.down = new Set();     // actions currently held
    this.pressed = new Set();  // actions pressed since the last tick
    this.touch = null;         // virtual joystick: { id, ox, oy, x, y }

    addEventListener('keydown', (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      e.preventDefault();
      if (!this.down.has(action)) this.pressed.add(action);
      this.down.add(action);
    });
    addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (action) this.down.delete(action);
    });
    addEventListener('blur', () => this.down.clear());

    const toLocal = (p) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((p.clientX - r.left) / r.width) * width, y: ((p.clientY - r.top) / r.height) * height };
    };

    canvas.addEventListener('mousedown', () => this.pressed.add('tap'));

    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.pressed.add('tap');
      if (this.touch) return;
      const t = e.changedTouches[0];
      const p = toLocal(t);
      this.touch = { id: t.identifier, ox: p.x, oy: p.y, x: p.x, y: p.y };
    }, { passive: false });

    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!this.touch) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.touch.id) continue;
        const p = toLocal(t);
        this.touch.x = p.x;
        this.touch.y = p.y;
      }
    }, { passive: false });

    const end = (e) => {
      if (!this.touch) return;
      for (const t of e.changedTouches) if (t.identifier === this.touch.id) this.touch = null;
    };
    canvas.addEventListener('touchend', end);
    canvas.addEventListener('touchcancel', end);
  }

  /** Movement direction as [x, y], length at most 1. */
  axis() {
    let x = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0);
    let y = (this.down.has('down') ? 1 : 0) - (this.down.has('up') ? 1 : 0);

    if (this.touch) {
      const dx = this.touch.x - this.touch.ox;
      const dy = this.touch.y - this.touch.oy;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        const k = Math.min(len, STICK_RADIUS) / STICK_RADIUS / len;
        x = dx * k;
        y = dy * k;
      }
    }

    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return [x, y];
  }

  /** True once per press. */
  consume(action) {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  clearPressed() {
    this.pressed.clear();
  }
}

export { STICK_RADIUS };
