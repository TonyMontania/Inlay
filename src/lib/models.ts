// Builds the 3D case models. Units are millimetres; the case stands upright
// with its front facing +Z and the hinge / spine on the left (-X).
import * as THREE from "three";
import { CD, KEEP, TAPE, caseDepth, recordSize, type CaseOptions, type FormatDef } from "./cases";
import {
  FULL,
  aspectOf,
  blurayBanner,
  cardboard,
  clearEdges,
  clearPlastic,
  disc,
  discStack,
  disposeTree,
  faceAspect,
  flipLeaves,
  liftDiscs,
  hollowBox,
  hub,
  hubRest,
  metal,
  obiStrip,
  record,
  tapeShell,
  plastic,
  rbox,
  sheet,
  slipcover,
  spineFace,
  sticker,
  topSticker,
  wrapFaces,
  wrapSplit,
  DISC_THICK,
  type Face,
  type Images,
  type Rect,
  type Src,
} from "./parts";

export type { Images, Src, Face };
export { setMaxAnisotropy } from "./parts";

export interface BuildInput {
  format: FormatDef;
  discs: number;
  img: Images;
  /** Booklet pages, front cover first (see bookletPages). */
  pages: Face[];
  opts: CaseOptions;
  /** Text for spines that have no scan (null: leave them plain). */
  spineLabel?: SpineLabel | null;
}

export interface SpineLabel {
  artist: string;
  title: string;
  /** CSS colours. */
  bg: string;
  fg: string;
}

const spineCache = new Map<string, HTMLCanvasElement>();

/** A printed spine for a part that has no scan of it: "ARTIST · TITLE" along its length. */
function autoSpine(inp: BuildInput, lengthMm: number, widthMm: number): Face | null {
  const l = inp.spineLabel;
  if (!l || widthMm < 2) return null;
  const key = [l.artist, l.title, l.bg, l.fg, lengthMm.toFixed(1), widthMm.toFixed(1)].join("|");
  let c = spineCache.get(key);
  if (!c) {
    const k = 8;
    c = document.createElement("canvas");
    c.width = Math.round(lengthMm * k);
    c.height = Math.max(24, Math.round(widthMm * k));
    const g = c.getContext("2d")!;
    g.fillStyle = l.bg;
    g.fillRect(0, 0, c.width, c.height);
    const h = c.height;
    const pad = h * 0.6;
    const text = (l.artist ? `${l.artist}  ·  ` : "") + l.title;
    let size = h * 0.5;
    g.font = `700 ${size}px Tahoma, Verdana, sans-serif`;
    while (g.measureText(text.toUpperCase()).width > c.width - pad * 2 && size > 6) {
      size *= 0.92;
      g.font = `700 ${size}px Tahoma, Verdana, sans-serif`;
    }
    g.fillStyle = l.fg;
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillText(text.toUpperCase(), pad, h / 2 + size * 0.04);
    spineCache.set(key, c);
    if (spineCache.size > 40) spineCache.delete(spineCache.keys().next().value!);
  }
  return { src: c, rot: true };
}

export interface Built {
  root: THREE.Group;
  /** 0 closed, 1 lid open, 2… flip trays / extra panels. */
  setOpen(t: number): void;
  maxOpen: number;
  size: { W: number; H: number; D: number };
  /** Horizontal extent when fully open: center x and total width. */
  openFrame: { x: number; w: number };
  dispose(): void;
}

const discImages = (img: Images, n: number) => Array.from({ length: n }, (_, i) => img[`disc${i + 1}`]);
const matrixImages = (img: Images, n: number) => Array.from({ length: n }, (_, i) => img[`matrix${i + 1}`]);
const PAPER_BLANK = 0xf1eee8;

/** Obi, slipcover and sticker: shared by every case. */
function extras(
  root: THREE.Group,
  inp: BuildInput,
  dims: { W: number; H: number; D: number; obiH: number; obiY: number },
  front: { parent: THREE.Object3D; x: number; y: number; z: number; w?: number },
) {
  const { img, opts: o } = inp;
  const { W, H, D } = dims;
  let slip: THREE.Group | null = null;
  if ((img.slipcover || img.slipFront || img.slipBack) && o.showSlipcover) {
    slip = slipcover(img, W, H, D, o.spineAdjust);
    root.add(slip);
  }
  const off = slip ? 1.1 : 0.25;
  let obi: THREE.Group | null = null;
  if (img.obi && o.showObi) {
    obi = obiStrip(img.obi, dims.obiH, -W / 2 - off, D / 2 + off, -D / 2 - off, dims.obiY, o.obiFlip, img.obiBack, o.obiFold?.at);
    root.add(obi);
  }
  if (img.sticker) front.parent.add(sticker(img.sticker, front.x, front.y, front.z, front.w));
  // The top sticker seals the case: it shows while closed (opening would cut it).
  let top: THREE.Group | null = null;
  if (img.topSticker && !slip) {
    top = topSticker(img.topSticker, W, H, D);
    root.add(top);
  }
  return (t: number) => {
    if (slip) slip.visible = t < 0.01;
    if (obi) obi.visible = t < 0.01;
    if (top) top.visible = t < 0.01;
  };
}

// ------------------------------------------------------- jewel cases

function buildJewel(inp: BuildInput): Built {
  const { format: f, img, opts: o, pages } = inp;
  const slim = f.type === "slim";
  const discs = slim ? 1 : inp.discs;
  const { W, H } = f;
  const D = caseDepth(f, discs);
  const root = new THREE.Group();
  const z0 = -D / 2;
  const z1 = D / 2;
  const lidD = slim ? 1.6 : 2.9;
  const zMid = z1 - lidD;
  const shellMat = clearPlastic();
  const trayMat = plastic(o.trayColor);
  let trayTop: number;

  if (!slim) {
    const base = hollowBox(W, H, zMid - z0, 1, shellMat, "+z");
    base.position.z = (z0 + zMid) / 2;
    root.add(base);

    // Tray card: [spine (opening side) | back | spine (hinge side)] seen from behind.
    const back = img.back;
    let s = 0;
    if (back) {
      const total = aspectOf(back) * CD.trayH;
      const auto = total > CD.trayW + 5;
      const withSpines = o.backSpines === "yes" || (o.backSpines === "auto" && auto);
      if (withSpines) s = Math.max(0, (total - CD.trayW) / 2 + o.spineAdjust / 2) / total;
    }
    const cardZ = z0 + 1.05;
    const spineW = zMid - cardZ + 0.05;
    root.add(sheet(CD.trayW, CD.trayH, back ? { src: back, rect: [s, 0, 1 - s, 1] } : { placeholder: "BACK\n151 × 118 mm" }, [0.5, 0, cardZ], "-z"));
    const generated = autoSpine(inp, CD.trayH, spineW) ?? {};
    const openSpine: Face = back && s > 0 ? { src: back, rect: [0, 0, s, 1] } : generated;
    const hingeSpine: Face = back && s > 0 ? { src: back, rect: [1 - s, 0, 1, 1] } : generated;
    root.add(
      sheet(spineW, CD.trayH, spineFace(img.spine, openSpine), [W / 2 - 1.05, 0, cardZ + spineW / 2], "+x"),
      sheet(spineW, CD.trayH, spineFace(img.spine, hingeSpine), [-W / 2 + 1.05, 0, cardZ + spineW / 2], "-x"),
    );
    root.add(sheet(CD.trayW, CD.trayH, img.trayInside ? { src: img.trayInside } : {}, [0.5, 0, cardZ + 0.05], "+z"));
    const tray = rbox(W - 6, H - 4, 1.2, trayMat, 0.5);
    tray.position.set(0.5, 0, cardZ + 1.4);
    root.add(tray);
    if (o.trayColor !== "black" && o.trayColor !== "white") root.add(clearEdges(W - 6, H - 4, 1.2, 0.5, 0, cardZ + 1.4));
    trayTop = cardZ + 2;
  } else {
    // A slim case's base is the tray itself; a back insert shows only through a clear one.
    const base = hollowBox(W, H, zMid - z0, 0.9, trayMat, "+z");
    base.position.z = (z0 + zMid) / 2;
    root.add(base);
    if (img.back) root.add(sheet(CD.trayW, CD.trayH, { src: img.back }, [0.5, 0, z0 + 0.95], "-z"));
    trayTop = z0 + 0.9;
  }

  const { leaves, discs: stackDiscs } = discStack({
    parent: root,
    baseTop: trayTop,
    hubH: slim ? 1.6 : 3,
    discs: discImages(img, discs),
    matrices: matrixImages(img, discs),
    showDisc: o.showDisc,
    trayMat,
    discX: 1.5,
    discY: 0,
    leafW: W - 9,
    leafH: H - 6,
    hingeX: -W / 2 + 3,
  });

  // Lid, hinged on the left edge.
  const lid = new THREE.Group();
  lid.position.set(-W / 2, 0, zMid);
  const lidShell = hollowBox(W, H, lidD, slim ? 0.8 : 1.1, shellMat, "-z");
  lidShell.position.set(W / 2, 0, lidD / 2);
  lid.add(lidShell);
  if (!slim) {
    const ridgeMat = clearPlastic(0xffffff, 0.16);
    for (let i = 0; i < 3; i++) {
      const ridge = rbox(1.1, H - 2, 0.7, ridgeMat, 0.3);
      ridge.position.set(3 + i * 2.6, 0, lidD + 0.3);
      lid.add(ridge);
    }
  }
  const bx = W - 5 - CD.booklet / 2;
  const bz = lidD - (slim ? 0.85 : 1.15);
  // A front card printed with spines (common on Japanese multi-disc sets) sits in front of the
  // booklet: the middle shows through the lid.
  const card = img.frontCard;
  const hasBooklet = !!(pages[0] || img.front);
  if (card) {
    const total = aspectOf(card) * CD.trayH;
    const cs = total > CD.trayW + 5 ? Math.max(0, (total - CD.trayW) / 2) / total : 0;
    const cx = W / 2 + 0.5;
    lid.add(sheet(CD.trayW, CD.trayH, { src: card, rect: [cs, 0, 1 - cs, 1] }, [cx, 0, bz + 0.12], "+z"));
    if (!hasBooklet) {
      const ins = img.frontCardInside;
      lid.add(sheet(CD.trayW, CD.trayH, ins ? { src: ins, rect: [cs, 0, 1 - cs, 1] } : { color: PAPER_BLANK }, [cx, 0, bz + 0.02], "-z"));
    }
  }
  if (hasBooklet || !card) {
    const frontFace: Face = pages[0] ?? (img.front ? { src: img.front } : { placeholder: "FRONT\n120 × 120 mm" });
    lid.add(sheet(CD.booklet, CD.booklet, frontFace, [bx, 0, bz - (card ? 0.15 : 0)], "+z"));
    lid.add(sheet(CD.booklet, CD.booklet, pages[1] ?? { color: PAPER_BLANK }, [bx, 0, bz - 0.1 - (card ? 0.15 : 0)], "-z"));
  }
  root.add(lid);

  const extrasOpen = extras(root, inp, { W, H, D, obiH: H - 1, obiY: 0 }, { parent: lid, x: W - 6, y: H / 2 - 6, z: lidD + 0.05 });

  return {
    root,
    maxOpen: 1 + leaves.length + (stackDiscs.length ? 1 : 0),
    size: { W, H, D },
    openFrame: { x: -W / 2, w: stackDiscs.length ? 2 * W + 150 : 2 * W },
    setOpen(t) {
      lid.rotation.y = -THREE.MathUtils.clamp(t, 0, 1) * THREE.MathUtils.degToRad(168);
      flipLeaves(leaves, t, { deg: 168, x: -W / 2, z: zMid, innerZ: 0 });
      const lift = THREE.MathUtils.clamp(t - 1 - leaves.length, 0, 1);
      liftDiscs(stackDiscs.slice(0, 1), lift, W * 0.62);
      extrasOpen(t);
    },
    dispose: () => disposeTree(root),
  };
}

// ---------------------------------------------------------- keep cases

function buildKeep(inp: BuildInput): Built {
  const { format: f, img, opts: o, pages } = inp;
  const fam = f.family === "bluray" ? "bluray" : "dvd";
  const K = KEEP[fam];
  const steel = f.type === "steelbook";
  const slimK = f.type === "keepslim";
  const discs = slimK ? 1 : inp.discs;
  const { W, H } = f;
  const D = caseDepth(f, discs);
  const root = new THREE.Group();
  const lidT = slimK ? 1.5 : steel ? 1.2 : 2;
  const wall = slimK ? 1.2 : steel ? 1 : 1.6;
  const coverH = steel ? H - 2 : K.coverH;
  const coverW = steel ? W - 2 : W - 5.5;
  const banner = steel ? 0 : K.banner;
  const coverY = banner ? -H / 2 + 1.8 + coverH / 2 : 0;
  const caseMat = steel ? metal() : plastic(o.caseColor);
  const finish = steel ? "metal" : "gloss";

  const base = hollowBox(W, H, D - lidT, wall, caseMat, "+z");
  base.position.z = -lidT / 2;
  root.add(base);

  const lid = new THREE.Group();
  lid.position.set(-W / 2, 0, D / 2);
  const plate = rbox(W, H, lidT, caseMat, steel ? 0.5 : 0.9);
  plate.position.set(W / 2, 0, -lidT / 2);
  lid.add(plate);
  root.add(lid);

  // Outer cover: [back | spine | front]
  const spineMm = D + o.spineAdjust;
  const label = fam === "dvd" ? "273 × 183 mm" : "273 × 150 mm";
  const faces = wrapFaces(img, coverH, spineMm, label);
  lid.add(sheet(coverW, coverH, faces.front, [W / 2, coverY, 0.06], "+z", finish));
  root.add(sheet(D, coverH, faces.spine.src ? faces.spine : (autoSpine(inp, coverH, D) ?? faces.spine), [-W / 2 - 0.06, coverY, 0], "-x", finish));
  root.add(sheet(coverW, coverH, faces.back, [0, coverY, -D / 2 - 0.06], "-z", finish));

  // Inner art: [inside front | spine | inside back] as seen with the case open.
  // Keep cases show it through clear plastic; steelbooks print it on the inside.
  const inside = img.insideCover;
  const [ia, ib] = inside ? wrapSplit(inside, coverH, spineMm) : [0.5, 0.5];
  const plateTop = -D / 2 + wall;
  if (inside || !steel) {
    const innerL: Face = inside ? { src: inside, rect: [0, 0, ia, 1] } : {};
    const innerR: Face = inside ? { src: inside, rect: [ib, 0, 1, 1] } : {};
    if (steel) {
      lid.add(sheet(coverW, coverH, innerL, [W / 2, coverY, -lidT - 0.03], "-z", "metal"));
      root.add(sheet(coverW, coverH, innerR, [0, coverY, plateTop + 0.03], "+z", "metal"));
    } else {
      lid.add(sheet(coverW, coverH, innerL, [W / 2, coverY, 0.03], "-z"));
      root.add(sheet(coverW, coverH, innerR, [0, coverY, -D / 2 - 0.03], "+z"));
    }
  }

  if (banner) {
    const bannerY = H / 2 - 1.5 - banner / 2;
    const mat = new THREE.MeshPhysicalMaterial({ map: blurayBanner(), roughness: 0.2, clearcoat: 1 });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(coverW, banner), mat);
    front.position.set(W / 2, bannerY, 0.07);
    lid.add(front);
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(D, banner), new THREE.MeshPhysicalMaterial({ color: 0x1d5fc0, roughness: 0.25, clearcoat: 1 }));
    spine.position.set(-W / 2 - 0.07, bannerY, 0);
    spine.rotation.y = -Math.PI / 2;
    root.add(spine);
  }

  // Booklet clipped inside the lid.
  if (pages.length) {
    const bh = Math.min(coverH - 16, fam === "dvd" ? 170 : 138);
    const bw = Math.min(W - 14, bh * faceAspect(pages[0]));
    lid.add(sheet(bw, bh, pages[0], [W / 2, coverY, -lidT - 0.5], "-z"));
  }

  // Discs: a hub on the base, extra discs on flip trays.
  const trayMat = steel ? plastic("black") : plastic(o.caseColor === "clear" || o.caseColor === "blue" ? "smoke" : o.caseColor);
  const { leaves, discs: stackDiscs } = discStack({
    parent: root,
    baseTop: plateTop,
    hubH: slimK ? 2 : 4,
    discs: discImages(img, discs),
    matrices: matrixImages(img, discs),
    showDisc: o.showDisc,
    trayMat,
    discX: 0,
    discY: coverY * 0.3,
    leafW: W - 10,
    leafH: H - 8,
    hingeX: -W / 2 + 4,
  });

  const extrasOpen = extras(
    root,
    inp,
    { W, H, D, obiH: coverH, obiY: coverY },
    { parent: lid, x: W - 6, y: (banner ? H / 2 - banner - 3 : H / 2) - 6, z: 0.12 },
  );

  return {
    root,
    maxOpen: 1 + leaves.length + (stackDiscs.length ? 1 : 0),
    size: { W, H, D },
    openFrame: { x: -W / 2, w: stackDiscs.length ? 2 * W + 150 : 2 * W },
    setOpen(t) {
      lid.rotation.y = -THREE.MathUtils.clamp(t, 0, 1) * Math.PI;
      flipLeaves(leaves, t, { deg: 180, x: -W / 2, z: D / 2, innerZ: -lidT - 0.9 });
      liftDiscs(stackDiscs.slice(0, 1), THREE.MathUtils.clamp(t - 1 - leaves.length, 0, 1), W * 0.62);
      extrasOpen(t);
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------- digipak

/**
 * Panels laid out from the inside, left to right: [0 front cover | 1 base | 2 | 3 …].
 * Panel 0 opens like a book cover; panels 2+ are roll-folded flaps hinged on the
 * right edge of the previous panel. Disc k sits in a tray on panel k.
 */
function buildDigipak(inp: BuildInput): Built {
  const digiDiscs: THREE.Group[] = [];
  const { format: f, img, opts: o, pages } = inp;
  const P = THREE.MathUtils.clamp(Math.round(o.panels), 2, 4);
  const discs = Math.min(inp.discs, P - 1);
  const pw = f.W;
  const ph = f.H;
  const board = 1.2;
  const trayMat = plastic(o.trayColor);
  const boardMat = cardboard();
  const discSrc = discImages(img, discs);
  const trayH = 1.2 + hubRest(3) + DISC_THICK + 0.3;
  const content = (i: number) => (i >= 1 && i <= discs ? trayH : 0);

  // Space a folded flap needs above its parent's inner face.
  const gap: number[] = [];
  const innerStack: number[] = [];
  for (let i = P - 1; i >= 1; i--) {
    innerStack[i] = i + 1 < P ? gap[i + 1] + board : content(i);
    innerStack[i] = Math.max(innerStack[i], content(i));
    if (i >= 2) gap[i] = content(i - 1) + innerStack[i] + 0.3;
  }
  const S = board + innerStack[1] + 0.4 + board; // spine width = closed depth
  const D = S;
  const z0 = -D / 2;
  const root = new THREE.Group();

  // Print layout. Inside: [p0 | spine | p1 | p2 …]. Outside: [… p2 | p1 back | spine | p0 front].
  const innerRect = (j: number): Rect | null => {
    const s = img.insideCover;
    if (!s) return null;
    const total = aspectOf(s) * ph;
    const sp = Math.max(0, total - P * pw);
    const start = j === 0 ? 0 : pw + sp + (j - 1) * pw;
    return [start / total, 0, Math.min(1, (start + pw) / total), 1];
  };
  const outer = img.cover;
  const outerTotal = outer ? aspectOf(outer) * ph : 0;
  const outerSpine = outer ? Math.max(0, outerTotal - P * pw + o.spineAdjust) : 0;
  const outerRect = (j: number): Rect | null => {
    if (!outer) return null;
    // Distance from the right edge of the scan to the right edge of panel j.
    const fromRight = j === 0 ? 0 : pw + outerSpine + (j - 1) * pw;
    const r = outerTotal - fromRight;
    return [Math.max(0, (r - pw) / outerTotal), 0, r / outerTotal, 1];
  };
  const innerFace = (j: number): Face => {
    const r = innerRect(j);
    if (j === 1 && img.trayInside) return { src: img.trayInside };
    return r ? { src: img.insideCover!, rect: r } : j === 0 && pages[1] ? pages[1] : { color: PAPER_BLANK };
  };
  const outerFace = (j: number): Face => {
    if (j === 0 && img.front) return { src: img.front, rect: aspectOf(img.front) > 1.6 ? [0.5, 0, 1, 1] : FULL };
    if (j === 1 && img.back) return { src: img.back };
    const r = outerRect(j);
    if (r) return { src: outer!, rect: r };
    if (j === 0) return { placeholder: "FRONT\n139.7 × 125 mm" };
    if (j === 1) return { placeholder: "BACK\n139.7 × 125 mm" };
    return { color: PAPER_BLANK };
  };

  /** A panel in its own frame: x ∈ [0, pw], inner face at z = 0 facing +z, board below. */
  const panel = (j: number, withTray: boolean, discIdx: number) => {
    const g = new THREE.Group();
    const b = rbox(pw, ph, board, boardMat, 0.3);
    b.position.set(pw / 2, 0, -board / 2);
    g.add(b);
    g.add(sheet(pw, ph, innerFace(j), [pw / 2, 0, 0.02], "+z", "board"));
    g.add(sheet(pw, ph, outerFace(j), [pw / 2, 0, -board - 0.02], "-z", "board"));
    if (withTray) {
      const tray = rbox(pw - 6, ph - 6, 1.2, trayMat, 0.5);
      tray.position.set(pw / 2, 0, 0.62);
      g.add(tray);
      const h = hub(trayMat, 3);
      h.position.set(pw / 2, 0, 1.2);
      g.add(h);
      if (o.showDisc) {
        const d = disc(discSrc[discIdx], img[`matrix${discIdx + 1}`]);
        d.position.set(pw / 2, 0, 1.2 + hubRest(3) + DISC_THICK / 2);
        g.add(d);
        digiDiscs.push(d);
      }
    }
    return g;
  };

  // Base panel 1, inner face up at z0 + board.
  const base = panel(1, discs >= 1, 0);
  base.position.set(-pw / 2, 0, z0 + board);
  root.add(base);

  // Flaps 2…P-1, each nested in the previous one.
  const flaps: THREE.Group[] = [];
  let parent: THREE.Group = base;
  for (let i = 2; i < P; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(pw, 0, gap[i] / 2);
    const p = panel(i, i <= discs, i - 1);
    p.position.z = -gap[i] / 2;
    pivot.add(p);
    parent.add(pivot);
    flaps.push(pivot);
    parent = p;
  }

  // Front cover (panel 0) hinged at the top of the spine.
  const lid = new THREE.Group();
  lid.position.set(-pw / 2, 0, z0 + S);
  const lb = rbox(pw, ph, board, boardMat, 0.3);
  lb.position.set(pw / 2, 0, -board / 2);
  lid.add(lb);
  lid.add(sheet(pw, ph, outerFace(0), [pw / 2, 0, 0.02], "+z", "board"));
  lid.add(sheet(pw, ph, innerFace(0), [pw / 2, 0, -board - 0.02], "-z", "board"));
  root.add(lid);

  // Spine.
  const spineFallback: Face = outer
    ? { src: outer, rect: [Math.max(0, (outerTotal - pw - outerSpine) / outerTotal), 0, (outerTotal - pw) / outerTotal, 1] }
    : (autoSpine(inp, ph, S) ?? { color: 0xe9e3d7 });
  const spine = sheet(S, ph, spineFace(img.spine, spineFallback), [-pw / 2 - 0.02, 0, 0], "-x", "board");
  root.add(spine);

  const extrasOpen = extras(root, inp, { W: pw, H: ph, D, obiH: ph - 1, obiY: 0 }, { parent: lid, x: pw - 6, y: ph / 2 - 6, z: 0.08 });

  return {
    root,
    maxOpen: 1 + flaps.length + (digiDiscs.length ? 1 : 0),
    size: { W: pw, H: ph, D },
    openFrame: { x: ((-pw / 2 - pw - S) + (pw / 2 + (P - 2) * pw)) / 2, w: P * pw + S },
    setOpen(t) {
      lid.rotation.y = -THREE.MathUtils.clamp(t, 0, 1) * Math.PI;
      flaps.forEach((fl, k) => {
        const unfold = THREE.MathUtils.clamp(t - 1 - k, 0, 1);
        fl.rotation.y = -(1 - unfold) * Math.PI;
      });
      liftDiscs(digiDiscs, THREE.MathUtils.clamp(t - 1 - flaps.length, 0, 1), 0, ph * 0.95);
      extrasOpen(t);
    },
    dispose: () => disposeTree(root),
  };
}

// ---------------------------------------------------------- card sleeve

function buildSleeve(inp: BuildInput): Built {
  const { format: f, img, opts: o } = inp;
  const W = f.W;
  const H = f.H;
  const D = 2.2;
  const root = new THREE.Group();
  const boardMat = cardboard();
  const spread = img.front && aspectOf(img.front) > 1.6;
  const front: Face = img.front ? { src: img.front, rect: spread ? [0.5, 0, 1, 1] : FULL } : { placeholder: "FRONT\n125 × 125 mm" };
  const back: Face = img.back ? { src: img.back } : spread ? { src: img.front!, rect: [0, 0, 0.5, 1] } : { placeholder: "BACK\n125 × 125 mm" };

  for (const side of [1, -1]) {
    const b = rbox(W, H, 0.5, boardMat, 0.2);
    b.position.z = side * (D / 2 - 0.25);
    root.add(b);
  }
  root.add(sheet(W, H, front, [0, 0, D / 2 + 0.01], "+z", "board"));
  root.add(sheet(W, H, back, [0, 0, -D / 2 - 0.01], "-z", "board"));
  // Closed edges: left, top, bottom.
  const edge = (w: number, h: number, x: number, y: number) => {
    const e = rbox(w, h, D, boardMat, 0.2);
    e.position.set(x, y, 0);
    root.add(e);
  };
  edge(0.6, H, -W / 2 + 0.3, 0);
  edge(W, 0.6, 0, H / 2 - 0.3);
  edge(W, 0.6, 0, -H / 2 + 0.3);

  // Inner sleeve and disc slide out to the right.
  const content = new THREE.Group();
  root.add(content);
  let innerSleeve: THREE.Group | null = null;
  if (img.innerSleeve) {
    innerSleeve = new THREE.Group();
    innerSleeve.add(sheet(W - 4, H - 4, { src: img.innerSleeve }, [0, 0, 0.25], "+z"));
    innerSleeve.add(sheet(W - 4, H - 4, { src: img.innerSleeve, rect: [1, 0, 0, 1] }, [0, 0, -0.25], "-z"));
    content.add(innerSleeve);
  }
  let d: THREE.Group | null = null;
  if (o.showDisc) {
    d = disc(img.disc1, img.matrix1);
    d.scale.setScalar(0.98);
    content.add(d);
  }

  const extrasOpen = extras(root, inp, { W, H, D, obiH: H - 1, obiY: 0 }, { parent: root, x: W / 2 - 5, y: H / 2 - 5, z: D / 2 + 0.06 });

  return {
    root,
    maxOpen: 1,
    size: { W, H, D },
    openFrame: { x: 55, w: W + 120 },
    setOpen(t) {
      if (innerSleeve) innerSleeve.position.x = t * 70;
      if (d) d.position.x = t * (innerSleeve ? 115 : 95);
      extrasOpen(t);
    },
    dispose: () => disposeTree(root),
  };
}

// --------------------------------------------------------------- vinyl

const ease = (p: number) => p * p * (3 - 2 * p);

function buildVinyl(inp: BuildInput): Built {
  const { format: f, img, opts: o } = inp;
  const gate = f.type === "gatefold";
  const discs = gate ? inp.discs : 1;
  const W = f.W;
  const D = caseDepth(f, discs);
  const { r, label, hole } = recordSize(f);
  const root = new THREE.Group();
  const board = cardboard();
  const size = `${W}×${W} mm`;
  const faces = wrapFaces(img, W, D, size);
  const showRecords = o.showDisc;

  const makeRecord = (i: number) => {
    const rec = record(img[`disc${i}`], img[`matrix${i}`], r, label, hole);
    rec.visible = showRecords;
    return rec;
  };
  const makeInner = () => {
    const g = new THREE.Group();
    const face: Face = img.innerSleeve ? { src: img.innerSleeve } : { color: 0xf3efe6 };
    const back: Face = img.innerSleeve ? { src: img.innerSleeve, rect: [1, 0, 0, 1] } : { color: 0xf3efe6 };
    g.add(sheet(W - 6, W - 6, face, [0, 0, 1.2], "+z"), sheet(W - 6, W - 6, back, [0, 0, -1.2], "-z"));
    return g;
  };

  if (!gate) {
    for (const side of [1, -1]) {
      const b = rbox(W, W, 0.8, board, 0.3);
      b.position.z = side * (D / 2 - 0.4);
      root.add(b);
    }
    root.add(sheet(W, W, faces.front, [0, 0, D / 2 + 0.01], "+z", "board"));
    root.add(sheet(W, W, faces.back, [0, 0, -D / 2 - 0.01], "-z", "board"));
    root.add(sheet(D, W, faces.spine.src ? faces.spine : (autoSpine(inp, W, D) ?? { color: 0xe6dfd2 }), [-W / 2 - 0.01, 0, 0], "-x", "board"));
    for (const y of [W / 2 - 0.3, -W / 2 + 0.3]) {
      const e = rbox(W, 0.6, D, board, 0.2);
      e.position.set(0, y, 0);
      root.add(e);
    }
    const inner = makeInner();
    const rec = makeRecord(1);
    root.add(inner, rec);
    const extrasOpen = extras(root, inp, { W, H: W, D, obiH: W - 2, obiY: 0 }, { parent: root, x: W / 2 - 10, y: W / 2 - 10, z: D / 2 + 0.06, w: W * 0.24 });
    return {
      root,
      maxOpen: 2,
      size: { W, H: W, D },
      openFrame: { x: (-W / 2 + W * 1.15 + r) / 2, w: W * 1.65 + r + 20 },
      setOpen(t) {
        const out = ease(THREE.MathUtils.clamp(t, 0, 1));
        const flip = ease(THREE.MathUtils.clamp(t - 1, 0, 1));
        inner.position.x = out * W * 0.5;
        rec.position.x = out * W * 1.15;
        rec.position.z = Math.sin(flip * Math.PI) * r * 0.35;
        rec.rotation.y = flip * Math.PI;
        extrasOpen(t);
      },
      dispose: () => disposeTree(root),
    };
  }

  // Gatefold: the front half opens like a book; each half holds a record that slides out.
  const half = D / 2;
  const inside = img.insideCover;
  const [ia, ib] = inside ? wrapSplit(inside, W, 2) : [0.5, 0.5];
  const insideL: Face = inside ? { src: inside, rect: [0, 0, ia, 1] } : { color: 0xeee8dc };
  const insideR: Face = inside ? { src: inside, rect: [ib, 0, 1, 1] } : { color: 0xeee8dc };

  const base = rbox(W, W, half - 0.2, board, 0.3);
  base.position.z = -half / 2;
  root.add(base);
  root.add(sheet(W, W, faces.back, [0, 0, -half - 0.01], "-z", "board"));
  root.add(sheet(W, W, insideR, [0, 0, 0.01], "+z", "board"));
  root.add(sheet(D, W, faces.spine.src ? faces.spine : (autoSpine(inp, W, D) ?? { color: 0xe6dfd2 }), [-W / 2 - 0.01, 0, 0], "-x", "board"));

  const lid = new THREE.Group();
  lid.position.set(-W / 2, 0, 0);
  const lb = rbox(W, W, half - 0.2, board, 0.3);
  lb.position.set(W / 2, 0, half / 2);
  lid.add(lb);
  lid.add(sheet(W, W, faces.front, [W / 2, 0, half + 0.01], "+z", "board"));
  lid.add(sheet(W, W, insideL, [W / 2, 0, -0.01], "-z", "board"));
  root.add(lid);

  const rec1 = makeRecord(1);
  rec1.position.z = -half / 2;
  const inner = makeInner();
  inner.position.z = -half / 2;
  root.add(inner, rec1);
  let rec2: THREE.Group | null = null;
  if (discs > 1) {
    rec2 = makeRecord(2);
    rec2.position.set(W / 2, 0, half / 2);
    lid.add(rec2);
  }

  const extrasOpen = extras(root, inp, { W, H: W, D, obiH: W - 2, obiY: 0 }, { parent: lid, x: W - 10, y: W / 2 - 10, z: half + 0.06, w: W * 0.24 });
  return {
    root,
    maxOpen: 3,
    size: { W, H: W, D },
    openFrame: rec2
      ? { x: (-W * 1.8 - r + W * 1.15 + r) / 2, w: W * 2.95 + 2 * r + 20 }
      : { x: (-1.5 * W + W * 1.15 + r) / 2, w: 2.65 * W + r + 20 },
    setOpen(t) {
      lid.rotation.y = -ease(THREE.MathUtils.clamp(t, 0, 1)) * Math.PI;
      const out = ease(THREE.MathUtils.clamp(t - 1, 0, 1));
      const flip = ease(THREE.MathUtils.clamp(t - 2, 0, 1));
      inner.position.x = out * W * 0.5;
      rec1.position.x = out * W * 1.15;
      for (const [rec, x0, z0] of [[rec1, rec1.position.x, -half / 2], [rec2, W / 2 + out * W * 0.8, half / 2]] as const) {
        if (!rec) continue;
        rec.position.x = x0;
        // Lifted off the sleeve while it turns over (toward the viewer in both halves).
        rec.position.z = z0 + (rec === rec1 ? 1 : -1) * Math.sin(flip * Math.PI) * r * 0.35;
        rec.rotation.y = flip * Math.PI;
      }
      extrasOpen(t);
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------- cassette

function buildCassette(inp: BuildInput): Built {
  const { format: f, img, opts: o } = inp;
  const { W, H } = f;
  const D = caseDepth(f, 1);
  const root = new THREE.Group();
  const shellMat = clearPlastic();
  const lidD = 4;
  const z0 = -D / 2;
  const zMid = D / 2 - lidD;

  // J-card: one scan [flap | spine | front], or the separate pieces.
  const card = img.cover;
  const total = card ? aspectOf(card) * TAPE.cardH : 0;
  const fFrac = card ? Math.min(1, TAPE.front / total) : 0;
  const sFrac = card ? Math.min(1 - fFrac, TAPE.spine / total) : 0;
  const flapW = card ? THREE.MathUtils.clamp(total - TAPE.front - TAPE.spine, 0, 63) : img.back ? Math.min(63, aspectOf(img.back) * TAPE.cardH) : 0;
  const front: Face = img.front ? { src: img.front } : card ? { src: card, rect: [1 - fFrac, 0, 1, 1] } : { placeholder: "J-CARD\n63.5 × 101.6 mm" };
  const spine = spineFace(img.spine, card ? { src: card, rect: [1 - fFrac - sFrac, 0, 1 - fFrac, 1] } : (autoSpine(inp, TAPE.cardH, TAPE.spine) ?? { color: 0xe6dfd2 }));
  const flap: Face | null = img.back ? { src: img.back } : card && flapW > 1 ? { src: card, rect: [0, 0, 1 - fFrac - sFrac, 1] } : null;
  const ins = img.insideCover;
  const insideFront: Face = ins ? { src: ins, rect: [0, 0, Math.min(1, TAPE.front / (aspectOf(ins) * TAPE.cardH)), 1] } : { color: 0xf1eee8 };

  const base = hollowBox(W, H, zMid - z0, 0.9, shellMat, "+z");
  base.position.z = (z0 + zMid) / 2;
  root.add(base);
  root.add(sheet(TAPE.spine, TAPE.cardH, spine, [-W / 2 + 1, 0, 0], "-x"));
  if (flap) root.add(sheet(flapW, TAPE.cardH, flap, [-W / 2 + 1.5 + flapW / 2, 0, z0 + 1], "-z"));

  const tape = tapeShell(img.disc1, img.matrix1);
  tape.rotation.z = Math.PI / 2;
  tape.position.set(1.5, 0, z0 + 1 + 6.2);
  tape.visible = o.showDisc;
  root.add(tape);

  const lid = new THREE.Group();
  lid.position.set(-W / 2, 0, zMid);
  const lidBox = hollowBox(W, H, lidD, 0.9, shellMat, "-z");
  lidBox.position.set(W / 2, 0, lidD / 2);
  lid.add(lidBox);
  const cx = 1.6 + TAPE.front / 2;
  lid.add(sheet(TAPE.front, TAPE.cardH, front, [cx, 0, lidD - 1.05], "+z"));
  lid.add(sheet(TAPE.front, TAPE.cardH, insideFront, [cx, 0, lidD - 1.15], "-z"));
  root.add(lid);

  const extrasOpen = extras(root, inp, { W, H, D, obiH: H - 2, obiY: 0 }, { parent: lid, x: W - 4, y: H / 2 - 5, z: lidD + 0.05, w: 24 });
  return {
    root,
    maxOpen: 2,
    size: { W, H, D },
    openFrame: { x: -W / 2 + 20, w: 2 * W + 110 },
    setOpen(t) {
      lid.rotation.y = -ease(THREE.MathUtils.clamp(t, 0, 1)) * THREE.MathUtils.degToRad(165);
      const out = ease(THREE.MathUtils.clamp(t - 1, 0, 1));
      tape.position.x = 1.5 + out * (W + 8);
      tape.position.z = z0 + 7.2 + Math.sin(out * Math.PI) * 25 + out * 4;
      tape.rotation.y = out * Math.PI;
      extrasOpen(t);
    },
    dispose: () => disposeTree(root),
  };
}

export function buildCase(inp: BuildInput): Built {
  switch (inp.format.type) {
    case "jewel":
    case "fatbox":
    case "slim":
      return buildJewel(inp);
    case "digipak":
      return buildDigipak(inp);
    case "sleeve":
      return buildSleeve(inp);
    case "lp":
    case "gatefold":
      return buildVinyl(inp);
    case "cassette":
      return buildCassette(inp);
    default:
      return buildKeep(inp);
  }
}
