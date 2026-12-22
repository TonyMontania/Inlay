// Where the spine is on a one-piece obi scan: [back | spine | front], front on the right.
// The spine is about as wide as the case is thick; the barcode is always on the back panel;
// folds show as a change of design down the whole height or as a thin printed line.

type Src = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
export type Fold = [number, number];

const cache = new WeakMap<object, Map<string, Fold | null>>();

function widthOf(src: Src) {
  return src instanceof HTMLImageElement ? src.naturalWidth : src.width;
}
function heightOf(src: Src) {
  return src instanceof HTMLImageElement ? src.naturalHeight : src.height;
}

/** The spine's left and right edge (0..1 across the image), or null when the scan gives no clue. */
export function findObiFold(src: Src, printH: number, spineMm: number, frontOnRight = true): Fold | null {
  const k = `${printH}|${spineMm.toFixed(1)}|${frontOnRight}`;
  let m = cache.get(src);
  if (!m) cache.set(src, (m = new Map()));
  if (m.has(k)) return m.get(k)!;
  let out: Fold | null = null;
  try {
    out = search(src, printH, spineMm, frontOnRight);
  } catch {
    out = null;
  }
  m.set(k, out);
  return out;
}

function search(src: Src, printH: number, spineMm: number, frontOnRight: boolean): Fold | null {
  const iw = widthOf(src), ih = heightOf(src);
  if (!iw || !ih) return null;
  const total = (iw / ih) * printH;
  if (total < spineMm + 16) return null;
  const W = 320;
  const H = Math.max(60, Math.min(900, Math.round((W * ih) / iw)));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  // Work as if the front is on the right.
  if (!frontOnRight) {
    g.translate(W, 0);
    g.scale(-1, 1);
  }
  g.drawImage(src, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const px = (x: number, y: number) => (y * W + x) * 4;
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];

  // 1. Step: colour of the 4 columns left vs right, per row band; the median over bands
  //    asks for a change down the whole height (a barcode or a photo edge is only part of it).
  const B = 16;
  const bandH = H / B;
  const step = new Float32Array(W);
  const diffs = new Float32Array(B);
  for (let x = 4; x < W - 4; x++) {
    for (let b = 0; b < B; b++) {
      const y0 = Math.floor(b * bandH), y1 = Math.floor((b + 1) * bandH);
      let lr = 0, lg = 0, lb = 0, rr = 0, rg = 0, rb = 0;
      for (let y = y0; y < y1; y++) {
        for (let o = 1; o <= 4; o++) {
          const L = px(x - o, y), R = px(x + o - 1, y);
          lr += d[L]; lg += d[L + 1]; lb += d[L + 2];
          rr += d[R]; rg += d[R + 1]; rb += d[R + 2];
        }
      }
      const n = (y1 - y0) * 4;
      diffs[b] = (Math.abs(lr - rr) + Math.abs(lg - rg) + Math.abs(lb - rb)) / n;
    }
    const sorted = Array.from(diffs).sort((a, b) => a - b);
    step[x] = Math.min(1, sorted[Math.floor(B * 0.4)] / 60);
  }

  // 2. Line: a thin printed or creased line, darker or lighter than both sides in most rows.
  const line = new Float32Array(W);
  for (let x = 2; x < W - 2; x++) {
    let hits = 0;
    for (let y = 0; y < H; y++) {
      const v = lum[y * W + x], a = lum[y * W + x - 2], b = lum[y * W + x + 2];
      if ((v - a > 14 && v - b > 14) || (a - v > 14 && b - v > 14)) hits++;
    }
    line[x] = hits / H;
  }
  // A line one column off still counts.
  const edge = new Float32Array(W);
  for (let x = 1; x < W - 1; x++) edge[x] = Math.max(step[x], Math.min(1, Math.max(line[x - 1], line[x], line[x + 1]) * 1.6));

  // 3. Barcode: columns with many strong light/dark swaps going down; the spine is right of it.
  const swaps = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let n = 0, prev = lum[x] > 128;
    for (let y = 1; y < H; y++) {
      const v = lum[y * W + x];
      const now = prev ? v > 90 : v > 166;
      if (now !== prev) n++;
      prev = now;
    }
    swaps[x] = n / H;
  }
  const mm = W / total;
  let barEnd = 0;
  for (let x = 0, run = 0; x < W; x++) {
    run = swaps[x] > 0.12 ? run + 1 : 0;
    if (run >= W * 0.04) barEnd = x + 1;
  }
  const wMin = Math.max(3, Math.round(spineMm * 0.75 * mm)), wMax = Math.round(spineMm * 1.45 * mm);
  const fMin = Math.round(10 * mm), fMax = Math.round(Math.min(70, total * 0.6) * mm);
  let best = -1, at: Fold | null = null;
  for (let f = fMin; f <= fMax; f++) {
    const x2 = W - f;
    for (let w = wMin; w <= wMax; w++) {
      const x1 = x2 - w;
      if (x1 < Math.max(4, barEnd)) continue;
      const fit = Math.abs(w / (spineMm * mm) - 1);
      const sc = Math.min(edge[x1], edge[x2]) * 2 + (edge[x1] + edge[x2]) * 0.25 - fit * 0.35;
      if (sc > best) {
        best = sc;
        at = [x1 / W, x2 / W];
      }
    }
  }
  if (!at || best < 0.3) return null;
  return frontOnRight ? at : [1 - at[1], 1 - at[0]];
}
