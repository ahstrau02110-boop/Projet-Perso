// Entrées clavier/souris. On utilise event.code (touche physique) :
// KeyW/KeyA/KeyS/KeyD = Z/Q/S/D sur AZERTY, W/A/S/D sur QWERTY.
export class Input {
  constructor(dom) {
    this.dom = dom;
    this.keys = new Set();
    this.pressed = new Set(); // appuis de cette frame
    this.mouse = { dx: 0, dy: 0, wheel: 0, buttons: new Set(), clicked: new Set() };
    this.locked = false;
    this.onLockChange = null;

    addEventListener('keydown', (e) => {
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.buttons.clear(); });

    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
    });
    dom.addEventListener('mousedown', (e) => {
      this.mouse.buttons.add(e.button);
      this.mouse.clicked.add(e.button);
    });
    addEventListener('mouseup', (e) => this.mouse.buttons.delete(e.button));
    addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      this.onLockChange?.(this.locked);
    });
  }
  requestLock() {
    this.dom.requestPointerLock?.()?.catch?.(() => {});
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  justPressed(code) { return this.pressed.has(code); }
  // Axe de déplacement local (x : droite, y : avant)
  moveAxis() {
    const x = (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0);
    const y = (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0);
    return { x, y };
  }
  endFrame() {
    this.pressed.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
    this.mouse.clicked.clear();
  }
}
