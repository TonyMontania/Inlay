// Two more ways to show an album, besides the case itself:
//  - "discs": the case open and empty, and every disc out on its own acrylic stand, side by side;
//  - "layout": everything laid flat and in order, like the photos of collector's editions.
// Units are millimetres; the floor is at y = floorY (the same floor the case stands on).
import * as THREE from "three";
import { CD } from "./cases";
import { buildCase, type BuildInput } from "./models";
import { aspectOf, disc, disposeTree, rbox, sheet, type Face, type Src } from "./parts";

export interface Scene {
  root: THREE.Group;
  /** What the camera has to fit: centre x / z and size on the floor, and the tallest height. */
  frame: { x: number; z: number; w: number; d: number; h: number };
  dispose(): void;
}

const discsOf = (inp: BuildInput) => {
  const n = inp.format.family === "vinyl" || inp.format.family === "cassette" ? 0 : inp.discs;
  return Array.from({ length: n }, (_, i) => ({ src: inp.img[`disc${i + 1}`], matrix: inp.img[`matrix${i + 1}`] }));
};

/** A clear acrylic easel: a base, a lip in front and a leaning back. The disc rests on it. */
function stand(r: number, lean: number) {
  const g = new THREE.Group();
  const acrylic = new THREE.MeshPhysicalMaterial({
    color: 0xdfe8ef,
    roughness: 0.05,
    transmission: 0.85,
    thickness: 3,
    transparent: true,
    opacity: 0.55,
    clearcoat: 1,
    depthWrite: false,
  });
  const w = r * 1.25;
  const base = rbox(w, 3, r * 0.95, acrylic, 1);
  base.position.set(0, 1.5, -r * 0.1);
  const lip = rbox(w, 9, 3, acrylic, 1);
  lip.position.set(0, 3 + 4.5, r * 0.3);
  // The back leans with the disc, behind it.
  const backH = r * 1.5;
  const back = rbox(w * 0.8, backH, 3, acrylic, 1.2);
  const foot = new THREE.Vector3(0, 4, r * 0.3 - 3.5);
  const up = new THREE.Vector3(0, Math.cos(lean), -Math.sin(lean));
  const normal = new THREE.Vector3(0, Math.sin(lean), Math.cos(lean));
  back.position.copy(foot).addScaledVector(up, backH / 2).addScaledVector(normal, -4);
  back.rotation.x = -lean;
  g.add(base, lip, back);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 3;
  });
  return { g, foot, up, normal };
}

/** The case open and empty, and each disc on a stand to its right. */
export function buildDiscShow(inp: BuildInput): Scene {
  const root = new THREE.Group();
  const model = buildCase({ ...inp, opts: { ...inp.opts, showDisc: false, showSlipcover: false } });
  model.setOpen(model.maxOpen);
  root.add(model.root);
  const { H } = model.size;
  const floor = -H / 2;
  const discs = discsOf(inp);
  const r = 60;
  const lean = THREE.MathUtils.degToRad(9);
  const caseRight = model.openFrame.x + model.openFrame.w / 2;
  const step = r * 2 + 26;
  let x = caseRight + 30 + r;
  for (const d of discs) {
    const s = stand(r, lean);
    s.g.position.set(x, floor, 10);
    const dk = disc(d.src, d.matrix, r);
    // Bottom edge in the lip, leaning back on the stand.
    dk.position.copy(s.foot).addScaledVector(s.up, r).addScaledVector(s.normal, 1);
    dk.rotation.x = -lean;
    s.g.add(dk);
    root.add(s.g);
    x += step;
  }
  const box = new THREE.Box3().setFromObject(root);
  return {
    root,
    frame: { x: (box.min.x + box.max.x) / 2, z: 0, w: box.max.x - box.min.x + 20, d: 120, h: H },
    dispose: () => {
      model.dispose();
      disposeTree(root);
    },
  };
}

interface Piece {
  obj: THREE.Object3D;
  /** Footprint on the floor: width along x, depth along z. */
  w: number;
  d: number;
}

/** A printed card lying face up, with a little thickness. */
function flatCard(face: Face, w: number, d: number, t = 0.6, color = 0xf3f0ea): Piece {
  const g = new THREE.Group();
  const top = sheet(w, d, face, [0, 0, t / 2 + 0.02], "+z");
  const body = rbox(w, d, t, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }), Math.min(0.3, t / 2));
  g.add(body, top);
  g.rotation.x = -Math.PI / 2;
  g.position.y = t / 2;
  const holder = new THREE.Group();
  holder.add(g);
  return { obj: holder, w, d };
}

const sized = (src: Src, h: number, maxW: number) => {
  const w = Math.min(maxW, aspectOf(src) * h);
  return [w, w / aspectOf(src)] as const;
};

/** Everything laid flat on the floor, in rows: case, outer box, booklet, cards, discs, extras. */
export function buildFlatLay(inp: BuildInput, cards: Face[]): Scene {
  const root = new THREE.Group();
  const { img, pages } = inp;
  const pieces: Piece[] = [];

  // The case, closed, lying on its back (obi and stickers on).
  const model = buildCase({ ...inp, opts: { ...inp.opts, showSlipcover: false } });
  model.setOpen(0);
  const { W, H, D } = model.size;
  const floor = -H / 2;
  const caseHolder = new THREE.Group();
  model.root.rotation.x = -Math.PI / 2;
  model.root.position.y = D / 2;
  caseHolder.add(model.root);
  pieces.push({ obj: caseHolder, w: W + 4, d: H });

  // The outer box / slipcase, as scanned.
  const slip = img.slipFront ?? img.slipcover;
  if (slip) {
    const [w, d] = sized(slip, H + 1.5, 420);
    pieces.push(flatCard({ src: slip }, w, d, 1.2, 0xe9e3d7));
  }
  if (img.slipBack && img.slipFront) {
    const [w, d] = sized(img.slipBack, H + 1.5, 260);
    pieces.push(flatCard({ src: img.slipBack }, w, d, 1.2, 0xe9e3d7));
  }

  // Booklet: closed, then its first spread open.
  const fam = inp.format.family;
  const bookH = fam === "cd" ? CD.booklet : H - 6;
  const bookW = fam === "cd" ? CD.booklet : W - 10;
  const cover = pages[0] ?? (img.front ? { src: img.front } : null);
  if (cover) pieces.push(flatCard(cover, bookW, bookH, 2.2));
  if (pages.length >= 3) {
    const g = new THREE.Group();
    const l = flatCard(pages[1], bookW, bookH, 1.4);
    l.obj.position.x = -bookW / 2;
    const r = flatCard(pages[2], bookW, bookH, 1.4);
    r.obj.position.x = bookW / 2;
    g.add(l.obj, r.obj);
    pieces.push({ obj: g, w: bookW * 2, d: bookH });
  }

  // Back card and the card behind the lid, as scanned (with their spines).
  if (img.back) {
    const [w, d] = sized(img.back, fam === "cd" ? CD.trayH : H - 4, 200);
    pieces.push(flatCard({ src: img.back }, w, d));
  }
  if (img.frontCard) {
    const [w, d] = sized(img.frontCard, CD.trayH, 200);
    pieces.push(flatCard({ src: img.frontCard }, w, d));
  }
  if (img.obi && img.obiBack) {
    // A two-piece obi: show the back half beside the case.
    const [w, d] = sized(img.obiBack, H - 1, 90);
    pieces.push(flatCard({ src: img.obiBack }, w, d, 0.3));
  }

  // Discs, label up.
  for (const d of discsOf(inp)) {
    const g = new THREE.Group();
    const dk = disc(d.src, d.matrix, 60);
    dk.rotation.x = -Math.PI / 2;
    dk.position.y = 0.7;
    g.add(dk);
    pieces.push({ obj: g, w: 120, d: 120 });
  }

  // Inserts, postcards, stickers and other extras.
  for (const f of cards) {
    if (!f.src) continue;
    const [w, d] = sized(f.src, 100, 170);
    pieces.push(flatCard(f, w, d, 0.4));
  }

  // Rows, biggest pieces first, centred.
  const gap = 18;
  const area = pieces.reduce((a, p) => a + (p.w + gap) * (p.d + gap), 0);
  const widest = Math.max(...pieces.map((p) => p.w));
  const rowW = Math.max(widest, Math.sqrt(area) * 1.35);
  const rows: { items: Piece[]; w: number; d: number }[] = [];
  for (const p of pieces) {
    let row = rows[rows.length - 1];
    if (!row || row.w + gap + p.w > rowW) rows.push((row = { items: [], w: -gap, d: 0 }));
    row.items.push(p);
    row.w += gap + p.w;
    row.d = Math.max(row.d, p.d);
  }
  const totalD = rows.reduce((a, r) => a + r.d, 0) + gap * (rows.length - 1);
  let z = -totalD / 2;
  for (const row of rows) {
    let x = -row.w / 2;
    for (const p of row.items) {
      p.obj.position.x += x + p.w / 2;
      p.obj.position.z += z + row.d / 2;
      p.obj.position.y += floor;
      root.add(p.obj);
      x += p.w + gap;
    }
    z += row.d + gap;
  }
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return {
    root,
    frame: { x: 0, z: 0, w: Math.max(...rows.map((r) => r.w)), d: totalD, h: D },
    dispose: () => {
      model.dispose();
      disposeTree(root);
    },
  };
}
