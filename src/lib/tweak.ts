// Per-part adjustments: framing, turn, mirror and colour, applied to the image a part shows.
// They belong to the part (Front, Back, Disc 1…), not to the scan, so one scan can sit
// in two parts with different settings.
import type { Src } from "./parts";

export interface Tweak {
  /** Which scan (path in the album) the settings were made for. */
  of: string;
  /** 1 = whole image; above 1 zooms in, below 1 leaves a margin. */
  zoom: number;
  /** Pan, -1…1 of the room the zoom leaves. */
  x: number;
  y: number;
  /** Quarter turns clockwise. */
  turn: 0 | 1 | 2 | 3;
  /** Fine rotation in degrees. */
  angle: number;
  flipH: boolean;
  flipV: boolean;
  /** Percentages, 100 = unchanged. */
  bright: number;
  contrast: number;
  sat: number;
  /** Margin colour when zoomed out. */
  fill: string;
}

export const tweakDefaults = (of: string): Tweak => ({
  of,
  zoom: 1,
  x: 0,
  y: 0,
  turn: 0,
  angle: 0,
  flipH: false,
  flipV: false,
  bright: 100,
  contrast: 100,
  sat: 100,
  fill: "#ffffff",
});

export function isPlain(t: Tweak | undefined): boolean {
  if (!t) return true;
  const d = tweakDefaults(t.of);
  return (Object.keys(d) as (keyof Tweak)[]).every((k) => k === "of" || k === "fill" || t[k] === d[k]);
}

const cache = new WeakMap<Src, { key: string; out: HTMLCanvasElement }>();

/** The image with the part's settings applied (the same image when there are none). */
export function tweaked(src: Src, t: Tweak | undefined): Src {
  if (!t || isPlain(t)) return src;
  const key = JSON.stringify(t);
  const hit = cache.get(src);
  if (hit?.key === key) return hit.out;

  const sw = (src as HTMLImageElement).naturalWidth || src.width;
  const sh = (src as HTMLImageElement).naturalHeight || src.height;
  const side = t.turn % 2 === 1;
  const W = side ? sh : sw;
  const H = side ? sw : sh;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  if (t.zoom < 1 || t.angle) {
    g.fillStyle = t.fill;
    g.fillRect(0, 0, W, H);
  }
  // Pan moves across the room the zoom leaves (for zoom < 1, across the margin).
  const roomX = Math.abs(W * t.zoom - W) / 2;
  const roomY = Math.abs(H * t.zoom - H) / 2;
  const dir = t.zoom >= 1 ? -1 : 1;
  g.translate(W / 2 + dir * t.x * roomX, H / 2 + dir * t.y * roomY);
  g.rotate(((t.turn * 90 + t.angle) * Math.PI) / 180);
  g.scale(t.zoom * (t.flipH ? -1 : 1), t.zoom * (t.flipV ? -1 : 1));
  // A fine rotation zooms in just enough to keep the corners filled.
  if (t.angle && t.zoom >= 1) {
    const a = (Math.abs(t.angle) * Math.PI) / 180;
    const k = Math.cos(a) + Math.sin(a) * Math.max(W / H, H / W);
    g.scale(k, k);
  }
  if (t.bright !== 100 || t.contrast !== 100 || t.sat !== 100) g.filter = `brightness(${t.bright}%) contrast(${t.contrast}%) saturate(${t.sat}%)`;
  g.drawImage(src, -sw / 2, -sh / 2, sw, sh);
  cache.set(src, { key, out: c });
  return c;
}
