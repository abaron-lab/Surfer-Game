// Steuerung: Wischen (Touch + Maus) und Tastatur. Doppeltippen = Skateboard.
export class Input {
  constructor(el, handler) {
    this.h = handler;
    this.enabled = false;
    this.start = null;
    this.lastTap = 0;
    const TH = 28;

    const down = (x, y) => { this.start = { x, y, t: performance.now(), used: false }; };
    const move = (x, y) => {
      if (!this.start || this.start.used || !this.enabled) return;
      const dx = x - this.start.x, dy = y - this.start.y;
      if (Math.abs(dx) > TH || Math.abs(dy) > TH) {
        this.start.used = true;
        if (Math.abs(dx) > Math.abs(dy)) this.h(dx > 0 ? 'right' : 'left');
        else this.h(dy > 0 ? 'down' : 'up');
      }
    };
    const up = () => {
      if (!this.start || !this.enabled) { this.start = null; return; }
      if (!this.start.used && performance.now() - this.start.t < 300) {
        const now = performance.now();
        if (now - this.lastTap < 320) { this.h('board'); this.lastTap = 0; } else this.lastTap = now;
      }
      this.start = null;
    };

    el.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; down(t.clientX, t.clientY); }, { passive: true });
    el.addEventListener('touchmove', (e) => { const t = e.changedTouches[0]; move(t.clientX, t.clientY); if (this.enabled) e.preventDefault(); }, { passive: false });
    el.addEventListener('touchend', up, { passive: true });
    el.addEventListener('mousedown', (e) => down(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => { if (this.start) move(e.clientX, e.clientY); });
    window.addEventListener('mouseup', up);

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT')) return;
      const k = e.key;
      let a = null;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') a = 'left';
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') a = 'right';
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') a = 'up';
      else if (k === 'ArrowDown' || k === 's' || k === 'S') a = 'down';
      else if (k === ' ') a = 'board';
      else if (k === 'Escape' || k === 'p' || k === 'P') a = 'pause';
      if (a) {
        if (a !== 'pause' && !this.enabled) return;
        e.preventDefault();
        if (!e.repeat) this.h(a);
      }
    });
  }
}
