// Loading scans from file inputs and drag & drop (files or whole folders).
import type { Src } from "./models";
import { backgroundMask, hasCut, type Cutout } from "./cutout";

export interface LibItem {
  id: string;
  name: string;
  url: string; // object URL of the file
  /** Small JPEG for lists: full-size scans make scrolling stutter. */
  thumb: string;
  src: Src; // image used for the texture (downscaled when huge)
  w: number;
  h: number;
  /** Subfolders between the album folder and the file, e.g. "Scans/Booklet". */
  folders: string;
  /** Looks like a disc scan: square, plain corners, plain center hole. */
  discLike: boolean;
  /** Path inside the album folder ("CD2/Disc.jpg"): how saved album setups refer to it. */
  rel: string;
  /** The full-size image as loaded, before crop / rotation. */
  orig: HTMLImageElement;
  edit?: Edit;
  /** Where the file is on disk (desktop app), to reload it when it changes. */
  path?: string;
}

/** Files read from disk and their full paths. */
export const diskPaths = new WeakMap<File, string>();

/** Crop and straighten settings for one scan. */
export interface Edit {
  /** Quarter turns clockwise. */
  turns: number;
  /** Fine rotation in degrees. */
  angle: number;
  /** Crop rectangle in 0..1 of the turned + rotated image: x0, y0, x1, y1 (y down). */
  crop: [number, number, number, number];
  /** Transparent background (see cutout.ts). */
  cut?: Cutout;
}

export const NO_EDIT: Edit = { turns: 0, angle: 0, crop: [0, 0, 1, 1] };

export function isIdentity(e: Edit | undefined) {
  return !e || (e.turns % 4 === 0 && e.angle === 0 && e.crop.join() === "0,0,1,1" && !hasCut(e.cut));
}

/** Draws `img` turned, rotated and cropped as `edit` says, at most `max` px on its long side. */
export function renderEdit(img: HTMLImageElement | HTMLCanvasElement, edit: Edit, max = MAX_TEX): HTMLCanvasElement {
  const w0 = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const h0 = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  const quarter = ((edit.turns % 4) + 4) % 4;
  const rad = (quarter * 90 + edit.angle) * (Math.PI / 180);
  // Size of the whole rotated image.
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const RW = w0 * cos + h0 * sin;
  const RH = w0 * sin + h0 * cos;
  const [x0, y0, x1, y1] = edit.crop;
  const cw = (x1 - x0) * RW;
  const ch = (y1 - y0) * RH;
  const k = Math.min(1, max / Math.max(cw, ch));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(cw * k));
  c.height = Math.max(1, Math.round(ch * k));
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  const cut = hasCut(edit.cut) ? edit.cut! : null;
  // With a transparent background the corners a rotation uncovers stay transparent too.
  if (!cut) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }
  g.save();
  g.scale(k, k);
  g.translate(-x0 * RW + RW / 2, -y0 * RH + RH / 2);
  g.rotate(rad);
  g.drawImage(img, -w0 / 2, -h0 / 2);
  g.restore();
  if (cut?.auto) {
    // The mask is worked out on the whole turned image, then cropped like it.
    const whole = renderEdit(img, { turns: edit.turns, angle: edit.angle, crop: [0, 0, 1, 1], cut: { ...cut, auto: false, circle: false } }, 900);
    const mask = backgroundMask(whole, cut);
    g.save();
    g.globalCompositeOperation = "destination-in";
    g.setTransform(k, 0, 0, k, -x0 * RW * k, -y0 * RH * k);
    g.drawImage(mask, 0, 0, RW, RH);
    g.restore();
  }
  if (cut?.circle) {
    g.save();
    g.globalCompositeOperation = "destination-in";
    g.beginPath();
    g.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  return c;
}

/**
 * Finds the scan inside plain scanner margins (white, black or any flat colour)
 * and returns that crop in 0..1, for the image as `edit` turns it.
 */
export function autoCrop(img: HTMLImageElement, edit: Edit): Edit["crop"] {
  const c = renderEdit(img, { ...edit, crop: [0, 0, 1, 1] }, 600);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = c;
  const d = g.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  // Background: the most common of the four corner colours.
  const corners = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)];
  const bg = corners.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))[1];
  const isBg = (x: number, y: number) => {
    const p = at(x, y);
    return Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) < 60;
  };
  // A line belongs to the margin while almost all of it is background.
  const rowBg = (y: number) => {
    let n = 0;
    for (let x = 0; x < w; x += 2) if (!isBg(x, y)) n++;
    return n < w * 0.015;
  };
  const colBg = (x: number) => {
    let n = 0;
    for (let y = 0; y < h; y += 2) if (!isBg(x, y)) n++;
    return n < h * 0.015;
  };
  let top = 0, bottom = h - 1, left = 0, right = w - 1;
  while (top < bottom && rowBg(top)) top++;
  while (bottom > top && rowBg(bottom)) bottom--;
  while (left < right && colBg(left)) left++;
  while (right > left && colBg(right)) right--;
  if (right - left < w * 0.2 || bottom - top < h * 0.2) return [0, 0, 1, 1];
  return [left / w, top / h, (right + 1) / w, (bottom + 1) / h];
}

/**
 * Finds a disc photographed or scanned on a plain background and returns a square crop
 * centred on it (edge to edge), or null when no round shape stands out.
 */
export function findDisc(img: HTMLImageElement, edit: Edit): Edit["crop"] | null {
  const c = renderEdit(img, { ...edit, crop: [0, 0, 1, 1] }, 600);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = c;
  const d = g.getImageData(0, 0, w, h).data;
  // Background from a ring of border samples (median colour).
  const border: number[][] = [];
  for (let i = 0; i < 40; i++) {
    const t = i / 40;
    for (const [x, y] of [[t * (w - 1), 1], [t * (w - 1), h - 2], [1, t * (h - 1)], [w - 2, t * (h - 1)]]) {
      const k = (Math.round(y) * w + Math.round(x)) * 4;
      border.push([d[k], d[k + 1], d[k + 2]]);
    }
  }
  const bg = [0, 1, 2].map((ch) => border.map((p) => p[ch]).sort((a, b) => a - b)[border.length >> 1]);
  const fg = new Uint8Array(w * h);
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > 70) {
        fg[y * w + x] = 1;
        n++;
        sx += x;
        sy += y;
      }
    }
  if (n < w * h * 0.05) return null;
  let cx = sx / n, cy = sy / n;
  // Radius: the farthest foreground run in 16 directions from the centre, then the median.
  const reach = (cx0: number, cy0: number) => {
    const rs: number[] = [];
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let last = 0;
      for (let r = 1; r < Math.max(w, h); r++) {
        const x = Math.round(cx0 + dx * r), y = Math.round(cy0 + dy * r);
        if (x < 0 || y < 0 || x >= w || y >= h) break;
        if (fg[y * w + x]) last = r;
      }
      rs.push(last);
    }
    return rs;
  };
  // Refine the centre twice from opposite reaches (the label or hole can shift the centroid).
  for (let it = 0; it < 2; it++) {
    const rs = reach(cx, cy);
    let ddx = 0, ddy = 0;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const diff = (rs[a] - rs[a + 8]) / 2;
      ddx += Math.cos(ang) * diff;
      ddy += Math.sin(ang) * diff;
    }
    cx += ddx / 4;
    cy += ddy / 4;
  }
  const rs = reach(cx, cy).sort((a, b) => a - b);
  const r = rs[8];
  // Round enough? Most reaches must agree.
  if (r < Math.min(w, h) * 0.15 || rs[3] < r * 0.85 || rs[12] > r * 1.15) return null;
  const R = r + 1;
  return [(cx - R) / w, (cy - R) / h, (cx + R) / w, (cy + R) / h];
}

/** Applies an edit to a loaded item (new texture source and thumbnail). */
export async function applyEdit(item: LibItem, edit: Edit): Promise<LibItem> {
  const src: Src = isIdentity(edit) ? downscale(item.orig) : renderEdit(item.orig, edit);
  // A transparent background needs PNG.
  const type = hasCut(edit.cut) ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((r) => (src instanceof HTMLCanvasElement ? src.toBlob((b) => r(b!), type, 0.85) : r(new Blob())));
  const url = src instanceof HTMLCanvasElement ? URL.createObjectURL(blob) : item.url;
  const thumb = await makeThumb(src, src.width, src.height);
  return { ...item, src, url, thumb, w: src.width, h: src.height, edit: isIdentity(edit) ? undefined : edit };
}

/** Relative paths of files that came from a dropped folder (drops have no webkitRelativePath). */
const dropPaths = new WeakMap<File, string>();

function relPath(f: File): string {
  return dropPaths.get(f) ?? ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
}

/** Folders below the album root: "Album/Scans/Booklet/01.jpg" → "Scans/Booklet". */
function subfolders(path: string): string {
  const parts = path.replace(/^\/+/, "").split("/");
  return parts.length > 2 ? parts.slice(1, -1).join("/") : "";
}

/** Samples a 48×48 thumbnail to tell disc scans apart from square covers. */
function looksLikeDisc(img: HTMLImageElement, w: number, h: number): boolean {
  if (Math.abs(w / h - 1) > 0.07) return false;
  const n = 48;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, n, n);
  const px = g.getImageData(0, 0, n, n).data;
  const patch = (x0: number, y0: number, size: number) => {
    const vals: number[][] = [];
    for (let y = y0; y < y0 + size; y++)
      for (let x = x0; x < x0 + size; x++) {
        const i = (y * n + x) * 4;
        // Transparent pixels count as white background.
        const a = px[i + 3] / 255;
        vals.push([px[i] * a + 255 * (1 - a), px[i + 1] * a + 255 * (1 - a), px[i + 2] * a + 255 * (1 - a)]);
      }
    const mean = [0, 1, 2].map((k) => vals.reduce((s, v) => s + v[k], 0) / vals.length);
    const sd = Math.sqrt(vals.reduce((s, v) => s + (v[0] - mean[0]) ** 2 + (v[1] - mean[1]) ** 2 + (v[2] - mean[2]) ** 2, 0) / vals.length);
    return { mean, sd };
  };
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const s = 5;
  const corners = [patch(0, 0, s), patch(n - s, 0, s), patch(0, n - s, s), patch(n - s, n - s, s)];
  if (corners.some((p) => p.sd > 18)) return false;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (dist(corners[i].mean, corners[j].mean) > 30) return false;
  // The disc must differ from the background just inside its edge (otherwise it is a plain page).
  const ring = [patch(n / 2 - 2, 3, 4), patch(n / 2 - 2, n - 7, 4), patch(3, n / 2 - 2, 4), patch(n - 7, n / 2 - 2, 4)];
  const bg = corners[0].mean;
  return ring.filter((p) => dist(p.mean, bg) > 25).length >= 2;
}

const IMAGE_EXT = /\.(jpe?g|png|webp|bmp|gif|avif)$/i;
const MAX_TEX = 4096;
let seq = 0;

export function isImage(f: File) {
  return f.type.startsWith("image/") || IMAGE_EXT.test(f.name);
}

function downscale(img: HTMLImageElement): Src {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (Math.max(w, h) <= MAX_TEX) return img;
  const k = MAX_TEX / Math.max(w, h);
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** Gives a file the path it has inside a folder ("Album/CD2/Disc.jpg"). */
export function withPath(file: File, path: string) {
  dropPaths.set(file, path);
  return file;
}

/** A small JPEG (longest side 160 px) as an object URL. */
export async function makeThumb(src: CanvasImageSource & { width: number; height: number }, w: number, h: number): Promise<string> {
  const k = Math.min(1, 160 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82));
  return blob ? URL.createObjectURL(blob) : "";
}

export async function loadImage(file: File): Promise<LibItem> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const src = downscale(img);
  const thumb = await makeThumb(src, src.width, src.height);
  const path = relPath(file).replace(/^\/+/, "");
  const parts = path.split("/");
  const rel = parts.length > 1 ? parts.slice(1).join("/") : path;
  return { id: `img${++seq}`, name: file.name, url, thumb, src, w, h, folders: subfolders(path), discLike: looksLikeDisc(img, w, h), rel, orig: img, path: diskPaths.get(file) };
}

export async function loadImages(files: File[]): Promise<LibItem[]> {
  const imgs = files.filter(isImage);
  const out = await Promise.all(imgs.map((f) => loadImage(f).catch(() => null)));
  return out
    .filter((x): x is LibItem => !!x)
    .sort((a, b) => (a.folders + "/" + a.name).localeCompare(b.folders + "/" + b.name, undefined, { numeric: true, sensitivity: "base" }));
}

/** Collects files from a drop, walking into dropped folders. */
export async function filesFromDrop(dt: DataTransfer): Promise<{ files: File[]; hadFolder: boolean }> {
  const entries = Array.from(dt.items)
    .map((i) => (i.kind === "file" ? i.webkitGetAsEntry?.() : null))
    .filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return { files: Array.from(dt.files), hadFolder: false };
  const files: File[] = [];
  let hadFolder = false;
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      dropPaths.set(file, entry.fullPath);
      files.push(file);
    } else if (entry.isDirectory) {
      hadFolder = true;
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) await walk(e);
      }
    }
  };
  for (const e of entries) await walk(e);
  return { files, hadFolder };
}
