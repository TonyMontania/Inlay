// Print template: every scanned part at its real size, with crop and fold marks, as a PDF.
// Written by hand (JPEG images + vector marks) so it needs no library.

import { KEEP, TAPE, expectedSize, type FormatDef } from "./cases";
import { t } from "./i18n.svelte";
import { aspectOf, type Src } from "./parts";

export interface PrintPiece {
  name: string;
  src: Src;
  /** Size in mm. */
  w: number;
  h: number;
  /** Fold positions across the width, in mm from the left. */
  folds: number[];
  round?: boolean;
}

/** Closest real-world size for a part, from the size table, with its folds. */
function sizeFor(f: FormatDef, slot: string, src: Src, depth: number): { w: number; h: number; folds: number[]; round?: boolean } | null {
  const a = aspectOf(src);
  if (/^(disc|matrix)\d+$/.test(slot)) {
    if (f.type === "cassette") return { w: 90, h: 90 / a, folds: [] };
    if (f.family === "vinyl") {
      const d = f.id === "lp-7" ? 87 : 100;
      return { w: d, h: d, folds: [], round: true };
    }
    return { w: 118, h: 118, folds: [], round: true };
  }
  if (f.type === "cassette" && slot === "cover") {
    const h = TAPE.cardH;
    const w = a * h;
    const folds = [w - TAPE.front, w - TAPE.front - TAPE.spine].filter((x) => x > 1);
    return { w, h, folds };
  }
  const sizes = expectedSize(f, slot)?.sizes;
  if (!sizes?.length) return null;
  // Pick the size whose shape is closest to the scan.
  const [w, h] = sizes.reduce((best, s) => (Math.abs(Math.log(s[0] / s[1] / a)) < Math.abs(Math.log(best[0] / best[1] / a)) ? s : best));
  const folds: number[] = [];
  const isJewel = f.type === "jewel" || f.type === "fatbox" || f.type === "slim";
  if (isJewel && (slot === "back" || slot === "trayInside") && w > 145) folds.push(6.5, w - 6.5);
  else if (w >= 238 && h <= 125 && isJewel) folds.push(w / 2);
  else if ((slot === "cover" || slot === "insideCover") && f.type !== "digipak") {
    const spine = f.type === "lp" || f.type === "gatefold" ? (w - f.W * 2) : f.type === "cassette" ? 0 : w - 2 * f.W;
    if (spine > 1) folds.push((w - spine) / 2, (w + spine) / 2);
    else folds.push(w / 2);
  } else if (f.type === "digipak" && (slot === "cover" || slot === "insideCover")) {
    // Outside: [… p2 | p1 | spine | p0]; inside: [p0 | spine | p1 …].
    const spine = w - Math.round(w / f.W) * f.W;
    const s = Math.max(spine, Math.min(depth, 12));
    if (slot === "cover") {
      let x = w - f.W;
      folds.push(x, x - s);
      for (x = x - s - f.W; x > 2; x -= f.W) folds.push(x);
    } else {
      let x = f.W;
      folds.push(x, x + s);
      for (x = x + s + f.W; x < w - 2; x += f.W) folds.push(x);
    }
  }
  // Keep-case wraps: [back | spine | front].
  if (f.type.startsWith("keep") || f.type === "steelbook") {
    const k = KEEP[f.family === "bluray" ? "bluray" : "dvd"];
    if (slot === "cover" || slot === "insideCover") {
      folds.length = 0;
      const sp = w - 2 * f.W > 1 ? w - 2 * f.W : k.D;
      folds.push((w - sp) / 2, (w + sp) / 2);
    }
  }
  return { w, h, folds: folds.filter((x) => x > 0.5 && x < w - 0.5) };
}

export function printPieces(
  f: FormatDef,
  images: Partial<Record<string, Src>>,
  labels: Record<string, string>,
  booklet: Src[],
  bookletH: number,
  depth: number,
): PrintPiece[] {
  const out: PrintPiece[] = [];
  for (const [slot, src] of Object.entries(images)) {
    if (!src) continue;
    // The playing side of a CD/DVD is not printed; vinyl and tape side B labels are.
    if (/^matrix\d+$/.test(slot) && f.family !== "vinyl" && f.type !== "cassette") continue;
    const s = sizeFor(f, slot, src, depth);
    if (s) out.push({ name: labels[slot] ?? slot, src, ...s });
  }
  booklet.forEach((src, i) => {
    const a = aspectOf(src);
    const w = a * bookletH;
    out.push({ name: `Booklet page ${i + 1}`, src, w, h: bookletH, folds: a > 1.6 ? [w / 2] : [] });
  });
  return out;
}

// ------------------------------------------------------------ PDF writing

const PT = 72 / 25.4;
const enc = new TextEncoder();

async function jpegOf(src: Src, wMm: number, hMm: number): Promise<{ bytes: Uint8Array; w: number; h: number }> {
  const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
  const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  // 300 dpi is plenty; never upscale.
  const scale = Math.min(1, (wMm / 25.4) * 300 / sw, (hMm / 25.4) * 300 / sh);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * scale));
  c.height = Math.max(1, Math.round(sh * scale));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.92));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}

/** Plain-ASCII text for the built-in Helvetica font. */
const pdfText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/×/g, "x")
    .replace(/·/g, "-")
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/([\\()])/g, "\\$1");

interface Placed {
  piece: PrintPiece;
  x: number;
  y: number; // mm from the top-left of the page
}

interface Page {
  w: number;
  h: number;
  items: Placed[];
}

const A4: [number, number] = [210, 297];
const MARGIN = 12;
const GAP = 14; // room for marks and the caption

/** Shelf packing onto A4 pages; parts too big for A4 get a page of their own (A3 or larger). */
function layout(pieces: PrintPiece[]): Page[] {
  const pages: Page[] = [];
  const big: PrintPiece[] = [];
  const small: PrintPiece[] = [];
  for (const p of pieces) {
    const fitsA4 = (p.w + 2 * MARGIN <= A4[0] && p.h + 2 * MARGIN + 6 <= A4[1]) || (p.w + 2 * MARGIN <= A4[1] && p.h + 2 * MARGIN + 6 <= A4[0]);
    (fitsA4 ? small : big).push(p);
  }
  const portrait = small.filter((p) => p.w + 2 * MARGIN <= A4[0]);
  const landscape = small.filter((p) => p.w + 2 * MARGIN > A4[0]);
  const shelf = (list: PrintPiece[], [W, H]: [number, number]) => {
    list.sort((a, b) => b.h - a.h);
    let page: Page | null = null;
    let x = MARGIN, y = MARGIN, rowH = 0;
    for (const p of list) {
      if (!page || x + p.w > W - MARGIN) {
        x = MARGIN;
        y += rowH ? rowH + GAP : 0;
        rowH = 0;
      }
      if (!page || y + p.h + 6 > H - MARGIN) {
        page = { w: W, h: H, items: [] };
        pages.push(page);
        x = MARGIN;
        y = MARGIN;
        rowH = 0;
      }
      page.items.push({ piece: p, x, y });
      x += p.w + GAP;
      rowH = Math.max(rowH, p.h);
    }
  };
  shelf(portrait, A4);
  shelf(landscape, [A4[1], A4[0]]);
  for (const p of big) {
    const sizes: [number, number][] = [[297, 420], [420, 297]];
    const fit = sizes.find(([W, H]) => p.w + 2 * MARGIN <= W && p.h + 2 * MARGIN + 6 <= H);
    const [W, H] = fit ?? [Math.ceil(p.w + 2 * MARGIN), Math.ceil(p.h + 2 * MARGIN + 6)];
    pages.push({ w: W, h: H, items: [{ piece: p, x: (W - p.w) / 2, y: MARGIN }] });
  }
  return pages;
}

const n2 = (v: number) => v.toFixed(2);

export async function buildPrintPdf(pieces: PrintPiece[], title: string): Promise<Uint8Array> {
  const pages = layout(pieces);
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(u);
    length += u.length;
  };
  // Object numbers: 1 catalog, 2 pages, 3 font, then per image and per page.
  let next = 4;
  const obj = (id: number, body: () => void) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    body();
    push("\nendobj\n");
  };
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");

  const pageIds: number[] = [];
  const images = new Map<PrintPiece, { id: number; name: string }>();
  let imgNo = 0;
  for (const page of pages) {
    for (const it of page.items) {
      const j = await jpegOf(it.piece.src, it.piece.w, it.piece.h);
      const id = next++;
      const name = `Im${imgNo++}`;
      images.set(it.piece, { id, name });
      obj(id, () => {
        push(`<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.bytes.length} >>\nstream\n`);
        push(j.bytes);
        push("\nendstream");
      });
    }
  }

  for (const [pi, page] of pages.entries()) {
    const H = page.h * PT;
    const ops: string[] = [];
    // y in PDF grows upwards.
    const X = (mm: number) => n2(mm * PT);
    const Y = (mm: number) => n2(H - mm * PT);
    const line = (x0: number, y0: number, x1: number, y1: number) => ops.push(`${X(x0)} ${Y(y0)} m ${X(x1)} ${Y(y1)} l S`);
    for (const { piece: p, x, y } of page.items) {
      const im = images.get(p)!;
      ops.push("q");
      if (p.round) {
        // Clip to the disc, with the centre hole.
        const cx = (x + p.w / 2) * PT, cy = H - (y + p.h / 2) * PT;
        const circle = (r: number) => {
          const k = r * 0.5523;
          return `${n2(cx + r)} ${n2(cy)} m ${n2(cx + r)} ${n2(cy + k)} ${n2(cx + k)} ${n2(cy + r)} ${n2(cx)} ${n2(cy + r)} c ${n2(cx - k)} ${n2(cy + r)} ${n2(cx - r)} ${n2(cy + k)} ${n2(cx - r)} ${n2(cy)} c ${n2(cx - r)} ${n2(cy - k)} ${n2(cx - k)} ${n2(cy - r)} ${n2(cx)} ${n2(cy - r)} c ${n2(cx + k)} ${n2(cy - r)} ${n2(cx + r)} ${n2(cy - k)} ${n2(cx + r)} ${n2(cy)} c`;
        };
        const hole = p.w > 110 ? 7.5 : 3.6;
        ops.push(`${circle((p.w / 2) * PT)} ${circle(hole * PT)} W* n`);
      }
      ops.push(`${n2(p.w * PT)} 0 0 ${n2(p.h * PT)} ${X(x)} ${Y(y + p.h)} cm /${im.name} Do Q`);
      // Crop marks just outside each corner.
      ops.push("q 0.25 w 0 0 0 RG");
      if (p.round) {
        ops.push("[1.5 1.5] 0 d");
        const cx = (x + p.w / 2) * PT, cy = H - (y + p.h / 2) * PT, r = (p.w / 2) * PT;
        const k = r * 0.5523;
        ops.push(`${n2(cx + r)} ${n2(cy)} m ${n2(cx + r)} ${n2(cy + k)} ${n2(cx + k)} ${n2(cy + r)} ${n2(cx)} ${n2(cy + r)} c ${n2(cx - k)} ${n2(cy + r)} ${n2(cx - r)} ${n2(cy + k)} ${n2(cx - r)} ${n2(cy)} c ${n2(cx - r)} ${n2(cy - k)} ${n2(cx - k)} ${n2(cy - r)} ${n2(cx)} ${n2(cy - r)} c ${n2(cx + k)} ${n2(cy - r)} ${n2(cx + r)} ${n2(cy - k)} ${n2(cx + r)} ${n2(cy)} c S`);
      } else {
        const o = 1.5, l = 5;
        for (const [cx, cy, sx, sy] of [[x, y, -1, -1], [x + p.w, y, 1, -1], [x, y + p.h, -1, 1], [x + p.w, y + p.h, 1, 1]]) {
          line(cx + sx * o, cy, cx + sx * (o + l), cy);
          line(cx, cy + sy * o, cx, cy + sy * (o + l));
        }
      }
      ops.push("Q");
      // Fold marks: dashed ticks above and below.
      if (p.folds.length) {
        ops.push("q 0.25 w 0.15 0.35 0.85 RG [1.2 1] 0 d");
        for (const fx of p.folds) {
          line(x + fx, y - 1.5, x + fx, y - 6.5);
          line(x + fx, y + p.h + 1.5, x + fx, y + p.h + 6.5);
        }
        ops.push("Q");
      }
      const caption = `${p.name} - ${p.w.toFixed(1)} x ${p.h.toFixed(1)} mm${p.folds.length ? ` - ${t("pdf.fold")}` : ""}`;
      ops.push(`BT /F1 6.5 Tf 0.35 g ${X(x)} ${Y(y + p.h + 9.5)} Td (${pdfText(caption)}) Tj ET`);
    }
    ops.push(`BT /F1 7 Tf 0.5 g ${X(MARGIN)} ${Y(page.h - 5)} Td (${pdfText(`${title} - Inlay - ${t("pdf.footer", { n: pi + 1, total: pages.length })}`)}) Tj ET`);
    const content = enc.encode(ops.join("\n"));
    const cid = next++;
    obj(cid, () => {
      push(`<< /Length ${content.length} >>\nstream\n`);
      push(content);
      push("\nendstream");
    });
    const pid = next++;
    pageIds.push(pid);
    const xo = page.items.map(({ piece }) => `/${images.get(piece)!.name} ${images.get(piece)!.id} 0 R`).join(" ");
    obj(pid, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(page.w * PT)} ${n2(page.h * PT)}] /Resources << /Font << /F1 3 0 R >> /XObject << ${xo} >> >> /Contents ${cid} 0 R >>`));
  }
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>"));
  obj(2, () => push(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`));
  obj(3, () => push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));

  const xref = length;
  const count = next;
  let x = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i++) x += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
