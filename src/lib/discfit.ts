// Disc scans come with the scanner's background around the disc and in its centre hole.
// This finds the disc's circle in the scan, fits it to the model's disc, and makes the
// background outside it and in the centre hole transparent. The clear hub ring stays as scanned.
import type { Src } from "./parts";

const cache = new WeakMap<Src, HTMLCanvasElement | null>();

const W = 300;

/** Circle of the disc in the scan (centre and radius, in source px), or null if not found. */
function findCircle(src: Src, sw: number, sh: number) {
  const k = W / Math.max(sw, sh);
  const w = Math.max(1, Math.round(sw * k));
  const h = Math.max(1, Math.round(sh * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const bg = borderColour(d, w, h);
  const isDisc = (i: number) => d[i + 3] > 128 && dist(d, i, bg) > 42;
  const cols = new Array(w).fill(0);
  const rows = new Array(h).fill(0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (isDisc((y * w + x) * 4)) {
        cols[x]++;
        rows[y]++;
      }
  const span = (a: number[], n: number) => {
    const min = n * 0.04;
    let lo = a.findIndex((v) => v > min);
    let hi = a.length - 1 - [...a].reverse().findIndex((v) => v > min);
    return lo < 0 ? null : [lo, hi + 1];
  };
  const sx = span(cols, h);
  const sy = span(rows, w);
  if (!sx || !sy) return null;
  const bw = sx[1] - sx[0];
  const bh = sy[1] - sy[0];
  // A disc is round: its box is square and fills a fair part of the scan.
  if (bw / bh < 0.86 || bw / bh > 1.16 || Math.max(bw, bh) < Math.min(w, h) * 0.45) return null;
  return { cx: (sx[0] + sx[1]) / 2 / k, cy: (sy[0] + sy[1]) / 2 / k, r: Math.max(bw, bh) / 2 / k, bg };
}

function borderColour(d: Uint8ClampedArray, w: number, h: number): [number, number, number, number] {
  const r: number[] = [], g: number[] = [], b: number[] = [], a: number[] = [];
  const take = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    r.push(d[i]);
    g.push(d[i + 1]);
    b.push(d[i + 2]);
    a.push(d[i + 3]);
  };
  for (let x = 0; x < w; x += 2) take(x, 0), take(x, h - 1);
  for (let y = 0; y < h; y += 2) take(0, y), take(w - 1, y);
  const med = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];
  return [med(r), med(g), med(b), med(a)];
}

function dist(d: Uint8ClampedArray, i: number, c: number[]) {
  if (c[3] < 128) return d[i + 3] < 128 ? 0 : 255;
  return Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]);
}

/**
 * The disc cut out of its scan, square and filling the canvas edge to edge; null when no
 * disc shape is found (the scan is then used as it is). `hole` is relative to the radius.
 */
export function fitDisc(src: Src, hole = 7.5 / 60): HTMLCanvasElement | null {
  if (cache.has(src)) return cache.get(src)!;
  const sw = (src as HTMLImageElement).naturalWidth || src.width;
  const sh = (src as HTMLImageElement).naturalHeight || src.height;
  const found = findCircle(src, sw, sh);
  // A tight crop already: the whole scan is the disc.
  const circ = found ?? (Math.abs(sw / sh - 1) < 0.04 ? { cx: sw / 2, cy: sh / 2, r: Math.min(sw, sh) / 2, bg: null } : null);
  if (!circ) {
    cache.set(src, null);
    return null;
  }
  const size = Math.min(1600, Math.round(circ.r * 2));
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, circ.cx - circ.r, circ.cy - circ.r, circ.r * 2, circ.r * 2, 0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  const bg = circ.bg;
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const rr = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half;
      const i = (y * size + x) * 4;
      // The outermost millimetre of a disc is clear plastic, and where scans leave a pale halo.
      let clear = rr > 0.982 || rr < hole + 0.004;
      if (!clear && rr > 0.94) {
        const max = Math.max(d[i], d[i + 1], d[i + 2]);
        const min = Math.min(d[i], d[i + 1], d[i + 2]);
        const nearBg = bg ? dist(d, i, bg) < 70 : false;
        // The rim scans as white or light grey (never strongly coloured).
        const pale = min > 165 && max - min < 28;
        clear = nearBg || pale || d[i + 3] < 128;
      }
      if (clear) d[i + 3] = 0;
    }
  }
  // Pixels next to a cleared one that are still pale are the leftover fringe: clear them too.
  const alpha = new Uint8Array(size * size);
  for (let p = 0; p < alpha.length; p++) alpha[p] = d[p * 4 + 3];
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const p = y * size + x;
        if (!alpha[p]) continue;
        if (alpha[p - 1] && alpha[p + 1] && alpha[p - size] && alpha[p + size]) continue;
        const rr = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half;
        if (rr < 0.94) continue;
        const i = p * 4;
        const min = Math.min(d[i], d[i + 1], d[i + 2]);
        const max = Math.max(d[i], d[i + 1], d[i + 2]);
        if (min > 130 && max - min < 40) d[i + 3] = 0;
      }
    for (let p = 0; p < alpha.length; p++) alpha[p] = d[p * 4 + 3];
  }
  g.putImageData(img, 0, 0);
  cache.set(src, c);
  return c;
}
