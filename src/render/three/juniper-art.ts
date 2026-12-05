// Juniper's illustrated SVG frames, loaded from public/characters and
// rasterized once into canvases. Only Juniper opts into file-based art; the
// rest of the roster keeps the procedural painters in spriteart.ts.
//
// The SVGs share one design space (96x96, runner contact at y=92) so the
// procedural frame baseline and the drawn frames line up on the sprite plane.

import * as THREE from 'three';

export type JuniperFrame = 'rear34' | 'rear' | 'front' | 'side';

const FILES: Record<JuniperFrame, string> = {
  rear34: 'characters/juniper-rear34.svg',
  rear: 'characters/juniper-rear.svg',
  front: 'characters/juniper-front.svg',
  side: 'characters/juniper-side.svg',
};

/** Raster size for the SVG frames; the sprite plane is 96 design units. */
export const JUNIPER_CANVAS = 192;

export class JuniperArt {
  private canvases = new Map<JuniperFrame, HTMLCanvasElement>();
  private pending = 0;
  /** Fired once when every started load has settled (loaded or failed). */
  onReady: (() => void) | null = null;
  private readonly base: string;

  constructor() {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
    this.base = env?.BASE_URL ?? './';
  }

  has(frame: JuniperFrame): boolean {
    return this.canvases.has(frame);
  }

  /** Start loading the given frames; missing files fall back silently. */
  load(frames: JuniperFrame[] = ['rear34', 'rear', 'front', 'side']): void {
    for (const frame of frames) {
      if (this.canvases.has(frame)) continue;
      const img = new Image();
      this.pending++;
      const settle = () => {
        this.pending--;
        if (this.pending === 0) this.onReady?.();
      };
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = JUNIPER_CANVAS;
        c.height = JUNIPER_CANVAS;
        c.getContext('2d')!.drawImage(img, 0, 0, JUNIPER_CANVAS, JUNIPER_CANVAS);
        this.canvases.set(frame, c);
        settle();
      };
      img.onerror = settle;
      img.src = this.base + FILES[frame];
    }
  }

  texture(frame: JuniperFrame, mirror = false): THREE.CanvasTexture | null {
    const src = this.canvases.get(frame);
    if (!src) return null;
    let canvas = src;
    if (mirror) {
      canvas = document.createElement('canvas');
      canvas.width = src.width;
      canvas.height = src.height;
      const ctx = canvas.getContext('2d')!;
      ctx.translate(src.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(src, 0, 0);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 2;
    return t;
  }
}