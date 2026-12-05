// Illustrated SVG frames for the roster, loaded from public/characters and
// rasterized once into canvases. Characters listed in DRAWN_ART_CHARACTERS
// opt into file-based art; the rest keep the procedural painters in
// spriteart.ts. A missing file per frame falls back silently to procedural.
//
// The SVGs share one design space (96x96, runner contact at y=92) so the
// procedural frame baseline and the drawn frames line up on the sprite plane.

import * as THREE from 'three';

export type CharacterFrame = 'rear34' | 'rear' | 'front' | 'side';

/** Roster ids with drawn art; grow this list as new SVGs land. */
export const DRAWN_ART_CHARACTERS: readonly string[] = ['juniper', 'pip', 'mrsclaus', 'snowperson', 'baker', 'santa', 'axl'];

/** Raster size for the SVG frames; the sprite plane is 96 design units. */
export const ART_CANVAS = 192;

export class CharacterArt {
  private canvases = new Map<CharacterFrame, HTMLCanvasElement>();
  private pending = 0;
  /** Fired once when every started load has settled (loaded or failed). */
  onReady: (() => void) | null = null;
  private readonly base: string;

  constructor(readonly characterId: string) {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
    this.base = env?.BASE_URL ?? './';
  }

  has(frame: CharacterFrame): boolean {
    return this.canvases.has(frame);
  }

  /** Start loading the given frames; missing files fall back silently. */
  load(frames: CharacterFrame[] = ['rear34', 'rear', 'front', 'side']): void {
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
        c.width = ART_CANVAS;
        c.height = ART_CANVAS;
        c.getContext('2d')!.drawImage(img, 0, 0, ART_CANVAS, ART_CANVAS);
        this.canvases.set(frame, c);
        settle();
      };
      img.onerror = settle;
      img.src = `${this.base}characters/${this.characterId}-${frame}.svg`;
    }
  }

  texture(frame: CharacterFrame, mirror = false): THREE.CanvasTexture | null {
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