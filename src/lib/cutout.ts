// Transparent backgrounds for scans: the plain background around a disc, sticker or obi
// photo is removed, except where the user painted "keep this".

/** A painted stroke in 0..1 of the whole turned image (before cropping); r is relative to its width. */
export interface Stroke {
  r: number;
  pts: number[];
}

export interface Cutout {
  /** Make the plain background that touches the edges transparent. */
  auto: boolean;
  /** How different from the background a pixel may be and still count as background (10–250). */
  tol: number;
  /** Areas that must stay, whatever their colour. */
  keep: Stroke[];
  /** Keep only the circle inscribed in the crop (discs). */
  circle: boolean;
}

export const NO_CUT: Cutout = { auto: false, tol: 48, keep: [], circle: false };

export const hasCut = (c: Cutout | undefined) => !!c && (c.auto || c.circle);

/**
 * A mask the size of `full` (the whole turned image): opaque where the scan stays,
 * transparent where the background was. `full` may be any size; the work is done small.
 */
export function backgroundMask(full: HTMLCanvasElement, cut: Cutout): HTMLCanvasElement {
  const M = 720;
  const k = Math.min(1, M / Math.max(full.width, full.height));
  const w = Math.max(1, Math.round(full.width * k));
  const h = Math.max(1, Math.round(full.height * k));
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const sg = small.getContext("2d", { willReadFrequently: true })!;
  sg.drawImage(full, 0, 0, w, h);
  const d = sg.getImageData(0, 0, w, h).data;

  // What the user painted to keep.
  const keepC = document.createElement("canvas");
  keepC.width = w;
  keepC.height = h;
  const kg = keepC.getContext("2d", { willReadFrequently: true })!;
  kg.strokeStyle = kg.fillStyle = "#fff";
  kg.lineCap = kg.lineJoin = "round";
  for (const s of cut.keep) {
    kg.lineWidth = Math.max(1, s.r * 2 * w);
    kg.beginPath();
    for (let i = 0; i < s.pts.length; i += 2) {
      const x = s.pts[i] * w, y = s.pts[i + 1] * h;
      if (i === 0) kg.moveTo(x, y);
      else kg.lineTo(x, y);
    }
    if (s.pts.length === 2) kg.lineTo(s.pts[0] * w + 0.01, s.pts[1] * h);
    kg.stroke();
  }
  const kd = kg.getImageData(0, 0, w, h).data;

  const out = new Uint8ClampedArray(w * h).fill(255);
  if (cut.auto) {
    // Background colours: border samples, grouped.
    const refs: number[][] = [];
    const sample = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 8) return;
      const p = [d[i], d[i + 1], d[i + 2]];
      if (!refs.some((r) => Math.abs(r[0] - p[0]) + Math.abs(r[1] - p[1]) + Math.abs(r[2] - p[2]) < 36) && refs.length < 8) refs.push(p);
    };
    const step = Math.max(1, Math.round(Math.min(w, h) / 60));
    for (let x = 0; x < w; x += step) sample(x, 0), sample(x, h - 1);
    for (let y = 0; y < h; y += step) sample(0, y), sample(w - 1, y);
    const tol = cut.tol * 3;
    const isBg = (p: number) => {
      const i = p * 4;
      if (d[i + 3] < 8) return true;
      if (kd[i + 3] > 0) return false;
      for (const r of refs) if (Math.abs(r[0] - d[i]) + Math.abs(r[1] - d[i + 1]) + Math.abs(r[2] - d[i + 2]) < tol) return true;
      return false;
    };
    // Flood from the edges through background-like pixels.
    const seen = new Uint8Array(w * h);
    const stack: number[] = [];
    const push = (p: number) => {
      if (!seen[p] && isBg(p)) {
        seen[p] = 1;
        stack.push(p);
      }
    };
    for (let x = 0; x < w; x++) push(x), push((h - 1) * w + x);
    for (let y = 0; y < h; y++) push(y * w), push(y * w + w - 1);
    while (stack.length) {
      const p = stack.pop()!;
      out[p] = 0;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (y > 0) push(p - w);
      if (y < h - 1) push(p + w);
    }
  }

  const m = document.createElement("canvas");
  m.width = w;
  m.height = h;
  const mg = m.getContext("2d")!;
  const img = mg.createImageData(w, h);
  for (let p = 0; p < w * h; p++) {
    img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = 255;
    img.data[p * 4 + 3] = out[p];
  }
  mg.putImageData(img, 0, 0);
  // Soften the cut edge a little.
  const soft = document.createElement("canvas");
  soft.width = w;
  soft.height = h;
  const fg = soft.getContext("2d")!;
  fg.filter = "blur(0.7px)";
  fg.drawImage(m, 0, 0);
  return soft;
}
