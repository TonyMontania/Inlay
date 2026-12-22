// Booklet pages: turning scans into an ordered page list, and a 3D booklet
// whose sheets flip around the spine.
import * as THREE from "three";
import type { Family } from "./cases";
import { aspectOf, disposeTree, sheet, type Face, type Images, type Src } from "./parts";

const isSpread = (s: Src) => aspectOf(s) > 1.6;

/**
 * Page order: front cover, inner pages, back cover. Wide scans are split into
 * left/right pages when `split` is on. For CDs the case front is the booklet
 * cover; for DVD/Blu-ray the first booklet scan is.
 */
export function bookletPages(family: Family, img: Images, scans: Src[], split: boolean): Face[] {
  const inner: Face[] = [];
  for (const s of scans) {
    if (split && isSpread(s)) inner.push({ src: s, rect: [0, 0, 0.5, 1] }, { src: s, rect: [0.5, 0, 1, 1] });
    else inner.push({ src: s });
  }
  let back: Face | null = img.bookletBack ? { src: img.bookletBack } : null;
  const pages: Face[] = [];
  if (family === "cd" && img.front) {
    if (isSpread(img.front)) {
      pages.push({ src: img.front, rect: [0.5, 0, 1, 1] });
      back ??= { src: img.front, rect: [0, 0, 0.5, 1] };
    } else pages.push({ src: img.front });
  }
  pages.push(...inner);
  if (!pages.length) return [];
  if (back) {
    if ((pages.length + 1) % 2) pages.push({ color: 0xf4f1ea });
    pages.push(back);
  } else if (pages.length % 2) pages.push({ color: 0xf4f1ea });
  return pages;
}

const SHEET_GAP = 0.12;

/** A booklet standing upright, spine on x = 0, pages extending to +x. */
export class BookletModel {
  root = new THREE.Group();
  private sheets: { pivot: THREE.Group; flip: number }[] = [];
  private target = 0;
  readonly pageW: number;
  readonly pageH: number;
  readonly spreads: number;

  constructor(pages: Face[], pageH: number) {
    this.pageH = pageH;
    const cover = pages[0];
    const a = cover?.src ? (aspectOf(cover.src) * ((cover.rect?.[2] ?? 1) - (cover.rect?.[0] ?? 0))) / ((cover.rect?.[3] ?? 1) - (cover.rect?.[1] ?? 0)) : 1;
    this.pageW = pageH * THREE.MathUtils.clamp(a, 0.25, 4);
    const n = Math.ceil(pages.length / 2);
    this.spreads = n;
    for (let i = 0; i < n; i++) {
      const pivot = new THREE.Group();
      const recto = pages[2 * i] ?? { color: 0xf4f1ea };
      const verso = pages[2 * i + 1] ?? { color: 0xf4f1ea };
      const cover = i === 0 || i === n - 1;
      const finish = cover ? "gloss" : "paper";
      pivot.add(sheet(this.pageW, pageH, recto, [this.pageW / 2, 0, 0.02], "+z", finish));
      pivot.add(sheet(this.pageW, pageH, verso, [this.pageW / 2, 0, -0.02], "-z", finish));
      this.root.add(pivot);
      this.sheets.push({ pivot, flip: 0 });
    }
    this.layout();
  }

  /** Spread k: 0 = closed showing the cover, spreads = closed showing the back. */
  setSpread(k: number) {
    this.target = THREE.MathUtils.clamp(Math.round(k), 0, this.spreads);
  }

  get spread() {
    return this.target;
  }

  /** Advances the page-turn animation; returns true while something moves. */
  update(dt: number): boolean {
    let moving = false;
    this.sheets.forEach((s, i) => {
      const goal = i < this.target ? 1 : 0;
      if (s.flip !== goal) {
        const step = dt * 2.6;
        s.flip = goal > s.flip ? Math.min(goal, s.flip + step) : Math.max(goal, s.flip - step);
        moving = true;
      }
    });
    this.layout();
    return moving;
  }

  private layout() {
    const n = this.sheets.length;
    // Center on the visible part: the cover alone, an open spread, or the back alone.
    const flipped = this.sheets.reduce((acc, s) => acc + s.flip, 0);
    const openness = Math.min(flipped, n - flipped, 1);
    const side = flipped < n / 2 ? 1 : -1;
    if (n === 1) {
      // A loose card flips in place around its vertical center line.
      this.root.position.x = -this.pageW / 2 + flipped * this.pageW;
    } else this.root.position.x = -side * (this.pageW / 2) * (1 - openness);
    this.sheets.forEach((s, i) => {
      const p = s.flip;
      // Unturned sheets stack with sheet 0 on top; turned ones in reverse.
      const zRight = (n - i) * SHEET_GAP;
      const zLeft = i * SHEET_GAP;
      s.pivot.rotation.y = -p * Math.PI;
      s.pivot.position.z = THREE.MathUtils.lerp(zRight, zLeft, p) + Math.sin(p * Math.PI) * 6;
    });
  }

  dispose() {
    disposeTree(this.root);
  }
}

/** Booklet height in mm for each family. */
export const bookletHeight = (family: Family) =>
  ({ cd: 120, dvd: 180, bluray: 148, vinyl: 305, cassette: 101.6 })[family];
