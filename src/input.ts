// Keyboard input. Held steering/brake is tracked separately from fresh
// presses for boost, item and confirmation. Input clears on blur.

export interface PlayerInput {
  steer: number;
  brake: boolean;
  boost: boolean;
  item: boolean;
}

const P1_KEYS = { left: 'KeyA', right: 'KeyD', brake: 'KeyS', boost: 'KeyW', item: 'ShiftLeft' };
const P2_KEYS = { left: 'ArrowLeft', right: 'ArrowRight', brake: 'ArrowDown', boost: 'ArrowUp', item: 'Enter' };

const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter']);

export class InputManager {
  private held = new Set<string>();
  private pressed = new Set<string>();
  /** Set when a pause key (Escape) goes down; consumed by the game loop. */
  pauseRequested = false;
  onBlur: (() => void) | null = null;
  onAnyKey: (() => void) | null = null;

  private keydown = (e: KeyboardEvent) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    this.pressed.add(e.code);
    if (e.code === 'Escape') this.pauseRequested = true;
    this.onAnyKey?.();
  };

  private keyup = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };

  private blur = () => {
    // Losing focus clears all input.
    this.held.clear();
    this.pressed.clear();
    this.onBlur?.();
  };

  attach(): void {
    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
    window.addEventListener('blur', this.blur);
  }

  detach(): void {
    window.removeEventListener('keydown', this.keydown);
    window.removeEventListener('keyup', this.keyup);
    window.removeEventListener('blur', this.blur);
  }

  /**
   * Snapshot current inputs. Fresh presses are reported here but not removed;
   * call consumePresses() once the simulation has actually stepped.
   */
  poll(): { p1: PlayerInput; p2: PlayerInput } {
    const read = (k: typeof P1_KEYS): PlayerInput => ({
      steer: (this.held.has(k.right) ? 1 : 0) + (this.held.has(k.left) ? -1 : 0),
      brake: this.held.has(k.brake),
      boost: this.pressed.has(k.boost),
      item: this.pressed.has(k.item),
    });
    return { p1: read(P1_KEYS), p2: read(P2_KEYS) };
  }

  /** Either control set works in Solo: P1 inputs fall back to P2 keys. */
  pollSolo(): PlayerInput {
    const a = this.poll();
    return {
      steer: a.p1.steer !== 0 ? a.p1.steer : a.p2.steer,
      brake: a.p1.brake || a.p2.brake,
      boost: a.p1.boost || a.p2.boost,
      item: a.p1.item || a.p2.item,
    };
  }

  consumePresses(): void {
    this.pressed.clear();
  }

  /** Fresh keydown codes since the last consume, for camera-style switches. */
  presses(): string[] {
    return [...this.pressed];
  }
}