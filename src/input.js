// Keyboard / mouse (pointer lock) / touch input.
const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'PageUp', 'PageDown', 'Home', 'End']);

export class Input {
  static looksMobile() {
    try {
      if (matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
      return ('ontouchstart' in window || navigator.maxTouchPoints > 0) && !matchMedia('(any-pointer: fine)').matches;
    } catch (e) {
      return false;
    }
  }
  constructor(canvas, device = null) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mdx = 0;
    this.mdy = 0;
    this.lmb = false;
    this.rmb = false;
    this.lmbPressed = false;
    this.rmbPressed = false;
    this.locked = false;
    this.onLockChange = null;
    this.enabled = true;
    // Prefer CrazyGames' device detection: touch support alone would give touchscreen laptops
    // mobile controls. Outside CrazyGames, a coarse primary pointer without hover means a phone/tablet.
    this.touch = device ? device !== 'desktop' : Input.looksMobile();
    this.joy = { x: 0, y: 0 };
    this.touchBtns = {};
    this.wheel = 0;

    window.addEventListener(
      'keydown',
      (e) => {
        if (BLOCK.has(e.code)) e.preventDefault();
        if (e.repeat) return;
        this.keys.add(e.code);
        this.pressed.add(e.code);
      },
      { passive: false },
    );
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.lmb = this.rmb = false;
    });
    window.addEventListener(
      'wheel',
      (e) => {
        if (this.locked) e.preventDefault();
        this.wheel += Math.sign(e.deltaY);
      },
      { passive: false },
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
      this.mouseIn = true;
      if (this.locked) {
        // ignore absurd spikes some browsers emit on lock
        if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
        this.mdx += e.movementX;
        this.mdy += e.movementY;
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked && !this.touch) {
        this.requestLock();
        return;
      }
      if (e.button === 0) {
        this.lmb = true;
        this.lmbPressed = true;
      }
      if (e.button === 2) {
        this.rmb = true;
        this.rmbPressed = true;
      }
    });
    document.addEventListener('mouseleave', () => (this.mouseIn = false));
    window.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget) this.mouseIn = false;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.lmb = false;
      if (e.button === 2) this.rmb = false;
    });
    document.addEventListener('pointerlockerror', () => this._lockFailed());
    document.addEventListener('pointerlockchange', () => {
      if (this.freeLook) return;
      clearTimeout(this._lockTimer);
      if (document.pointerLockElement === canvas) this.everLocked = true;
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) {
        this.lmb = this.rmb = false;
        this.keys.clear();
      }
      if (this.onLockChange) this.onLockChange(this.locked);
    });
    if (this.touch) this._touch();
  }

  requestLock() {
    if (this.touch) return;
    if (this.freeLook) return this._setFree(true);
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: false });
      if (p && p.catch) p.catch(() => this._lockFailed());
    } catch (e) {
      this._lockFailed();
      return;
    }
    // some embeds silently ignore the request: fall back if nothing happens
    clearTimeout(this._lockTimer);
    if (!this.everLocked) this._lockTimer = setTimeout(() => this._lockFailed(), 1200);
  }
  exitLock() {
    if (this.freeLook) return this._setFree(false);
    if (document.pointerLockElement) document.exitPointerLock();
  }
  // Pointer lock refused (e.g. a sandboxed frame): play with a free cursor instead.
  // Mouse movement still turns the camera, and resting near the left/right edge keeps turning.
  _lockFailed() {
    clearTimeout(this._lockTimer);
    if (this.everLocked || this.freeLook || this.touch || document.pointerLockElement) return;
    this.freeLook = true;
    this.canvas.style.cursor = 'crosshair';
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.locked) this._setFree(false);
    });
    this._setFree(true);
  }
  _setFree(on) {
    if (this.locked === on) return;
    this.locked = on;
    if (!on) {
      this.lmb = this.rmb = false;
      this.keys.clear();
    }
    if (this.onLockChange) this.onLockChange(on);
  }
  /** per-frame extras (free-look edge turning) */
  tick(dt) {
    if (!this.freeLook || !this.locked || !this.mouseIn) return;
    const w = innerWidth,
      h = innerHeight,
      ex = Math.max(60, w * 0.1),
      ey = Math.max(50, h * 0.1);
    if (this.mx < ex) this.mdx -= ((ex - this.mx) / ex) * 900 * dt;
    else if (this.mx > w - ex) this.mdx += ((this.mx - (w - ex)) / ex) * 900 * dt;
    if (this.my < ey) this.mdy -= ((ey - this.my) / ey) * 500 * dt;
    else if (this.my > h - ey) this.mdy += ((this.my - (h - ey)) / ey) * 500 * dt;
  }

  down(code) {
    return this.enabled && this.keys.has(code);
  }
  hit(code) {
    return this.enabled && this.pressed.has(code);
  }
  axis() {
    let x = 0,
      y = 0;
    if (this.down('KeyW') || this.down('ArrowUp') || this.down('KeyZ')) y += 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y -= 1;
    if (this.down('KeyA') || this.down('ArrowLeft') || this.down('KeyQ')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.touch) {
      x += this.joy.x;
      y += this.joy.y;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }
  endFrame() {
    this.pressed.clear();
    this.mdx = this.mdy = 0;
    this.lmbPressed = this.rmbPressed = false;
    this.wheel = 0;
    for (const k of Object.keys(this.touchBtns)) if (this.touchBtns[k] === 'tap') this.touchBtns[k] = false;
  }

  _touch() {
    const root = document.getElementById('touch');
    if (!root) return;
    root.style.display = 'block';
    const stick = document.getElementById('joy');
    const knob = document.getElementById('joyKnob');
    let joyId = null,
      lookId = null,
      jx = 0,
      jy = 0,
      lx = 0,
      ly = 0;
    const R = 55;
    const onStart = (e) => {
      for (const t of e.changedTouches) {
        const el = t.target;
        if (el.closest && el.closest('.tbtn')) continue;
        if (el.closest && (el.closest('#shop') || el.closest('.modal') || el.closest('#pause'))) continue;
        if (t.clientX < window.innerWidth * 0.4 && joyId === null) {
          joyId = t.identifier;
          jx = t.clientX;
          jy = t.clientY;
          stick.style.left = jx - 70 + 'px';
          stick.style.top = jy - 70 + 'px';
          stick.style.opacity = 1;
        } else if (lookId === null) {
          lookId = t.identifier;
          lx = t.clientX;
          ly = t.clientY;
        }
      }
    };
    const onMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          let dx = t.clientX - jx,
            dy = t.clientY - jy;
          const l = Math.hypot(dx, dy);
          if (l > R) {
            dx *= R / l;
            dy *= R / l;
          }
          knob.style.transform = `translate(${dx}px,${dy}px)`;
          this.joy.x = dx / R;
          this.joy.y = -dy / R;
        } else if (t.identifier === lookId) {
          this.mdx += (t.clientX - lx) * 1.6;
          this.mdy += (t.clientY - ly) * 1.6;
          lx = t.clientX;
          ly = t.clientY;
        }
      }
      if (e.cancelable) e.preventDefault();
    };
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          joyId = null;
          this.joy.x = this.joy.y = 0;
          knob.style.transform = '';
          stick.style.opacity = 0.45;
        } else if (t.identifier === lookId) lookId = null;
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    root.querySelectorAll('.tbtn').forEach((b) => {
      const k = b.dataset.k;
      const hold = b.dataset.hold === '1';
      b.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          if (k === 'use') {
            this.lmb = true;
            this.lmbPressed = true;
          } else if (k === 'ball') {
            this.rmbPressed = true;
          } else if (hold) {
            this.keys.add(k);
            this.pressed.add(k);
          } else this.pressed.add(k);
          b.classList.add('on');
        },
        { passive: false },
      );
      b.addEventListener('touchend', (e) => {
        e.preventDefault();
        if (k === 'use') this.lmb = false;
        else if (hold) this.keys.delete(k);
        b.classList.remove('on');
      });
    });
  }
}
