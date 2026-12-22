// Shared 3D building blocks: textures, materials, printed sheets, plastic boxes,
// discs, obi strips, slipcovers and stickers. Units are millimetres.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { PlasticColor, SlotId } from "./cases";
import { fitDisc } from "./discfit";
import { findObiFold, type Fold } from "./obifold";

export type Src = HTMLImageElement | HTMLCanvasElement;
export type Images = Partial<Record<SlotId, Src>>;

/** u0, v0, u1, v1 inside the source image (v = 0 at the bottom). */
export type Rect = [number, number, number, number];
export const FULL: Rect = [0, 0, 1, 1];

export interface Face {
  src?: Src;
  rect?: Rect;
  /** Rotate the image 90° clockwise (a horizontal spine scan placed vertically). */
  rot?: boolean;
  placeholder?: string;
  /** Plain colour when there is no image. */
  color?: number;
}

export type Finish = "paper" | "gloss" | "metal" | "board";

export const aspectOf = (s: Src) => s.width / s.height;
/** Aspect of the part of the image a face shows. */
export function faceAspect(f: Face): number {
  if (!f.src) return 1;
  const [u0, v0, u1, v1] = f.rect ?? FULL;
  const a = (aspectOf(f.src) * (u1 - u0)) / (v1 - v0);
  return f.rot ? 1 / a : a;
}

// ---------------------------------------------------------------- textures

const texCache = new WeakMap<Src, THREE.Texture>();
let maxAniso = 8;
export function setMaxAnisotropy(n: number) {
  maxAniso = n;
}

export function tex(src: Src): THREE.Texture {
  let t = texCache.get(src);
  if (!t) {
    t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    texCache.set(src, t);
  }
  return t;
}

const placeholderCache = new Map<string, THREE.Texture>();
function placeholderTex(label: string, aspect: number): THREE.Texture {
  const key = `${label}|${aspect.toFixed(2)}`;
  let t = placeholderCache.get(key);
  if (t) return t;
  const h = 512;
  const w = Math.max(64, Math.round(h * aspect));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#d9d4cb");
  grad.addColorStop(1, "#c4bdb1");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(60,50,40,.25)";
  g.setLineDash([14, 10]);
  g.lineWidth = 4;
  g.strokeRect(18, 18, w - 36, h - 36);
  g.fillStyle = "rgba(60,50,40,.55)";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const lines = label.split("\n");
  lines.forEach((line, i) => {
    g.font = i === 0 ? "600 44px system-ui, sans-serif" : "28px system-ui, sans-serif";
    g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 54);
  });
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  placeholderCache.set(key, t);
  return t;
}

let bannerTex: THREE.Texture | null = null;
export function blurayBanner(): THREE.Texture {
  if (bannerTex) return bannerTex;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#2f7be0");
  grad.addColorStop(1, "#1450a8");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = "rgba(255,255,255,.92)";
  g.font = "italic 700 64px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("Blu-ray Disc", 512, 66);
  bannerTex = new THREE.CanvasTexture(c);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  return bannerTex;
}

// --------------------------------------------------------------- materials

export function plastic(color: PlasticColor): THREE.Material {
  switch (color) {
    case "black":
      return new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.2 });
    case "white":
      return new THREE.MeshPhysicalMaterial({ color: 0xeeeeec, roughness: 0.38, clearcoat: 0.3 });
    case "blue":
      return clearPlastic(0x2b74e0, 0.42);
    case "smoke":
      return clearPlastic(0x202024, 0.45);
    case "clear":
    default:
      return clearPlastic(0xffffff, 0.1);
  }
}

/** Thin light lines along a clear plate's edges: how clear plastic reads in a photo. */
export function clearEdges(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const lines = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
    new THREE.LineBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  lines.position.set(x, y, z);
  return lines;
}

export function clearPlastic(tint = 0xffffff, opacity = 0.1): THREE.Material {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    opacity,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.6,
    depthWrite: false,
    specularIntensity: 1,
  });
}

export const metal = () => new THREE.MeshPhysicalMaterial({ color: 0x9ea2a8, metalness: 1, roughness: 0.32 });
export const cardboard = () => new THREE.MeshPhysicalMaterial({ color: 0xe9e3d7, roughness: 0.85 });

function faceMaterial(face: Face, aspect: number, finish: Finish): THREE.Material {
  const m = faceMaterialOf(face, aspect, finish);
  // Scans with a transparent background (made in the editor) are cut out along it.
  if (face.src) m.alphaTest = 0.5;
  return m;
}

function faceMaterialOf(face: Face, aspect: number, finish: Finish): THREE.Material {
  const map = face.src ? tex(face.src) : face.placeholder ? placeholderTex(face.placeholder, aspect) : null;
  const color = map ? 0xffffff : (face.color ?? 0xf1eee8);
  switch (finish) {
    case "metal":
      return new THREE.MeshPhysicalMaterial({ map, color, metalness: 0.55, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    case "gloss":
      return new THREE.MeshPhysicalMaterial({ map, color, roughness: 0.5, clearcoat: 0.85, clearcoatRoughness: 0.12 });
    case "board":
      return new THREE.MeshPhysicalMaterial({ map, color, roughness: 0.78, sheen: 0.3 });
    default:
      return new THREE.MeshPhysicalMaterial({ map, color, roughness: 0.62 });
  }
}

// ---------------------------------------------------------------- helpers

export type Facing = "+z" | "-z" | "+x" | "-x";
const FACING_ROT: Record<Facing, number> = { "+z": 0, "-z": Math.PI, "+x": Math.PI / 2, "-x": -Math.PI / 2 };

/**
 * A printed sheet of w × h mm showing `face`, placed at `pos` and facing `facing`.
 * The image reads naturally when looking at the sheet from the side it faces.
 */
export function sheet(w: number, h: number, face: Face, pos: [number, number, number], facing: Facing, finish: Finish = "paper") {
  const geo = new THREE.PlaneGeometry(w, h);
  const [u0, v0, u1, v1] = face.rect ?? FULL;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const px = uv.getX(i);
    const py = uv.getY(i);
    const [pu, pv] = face.rot ? [1 - py, px] : [px, py];
    uv.setXY(i, u0 + pu * (u1 - u0), v0 + pv * (v1 - v0));
  }
  const mesh = new THREE.Mesh(geo, faceMaterial(face, w / h, finish));
  mesh.position.set(...pos);
  mesh.rotation.y = FACING_ROT[facing];
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function rbox(w: number, h: number, d: number, mat: THREE.Material, r = 0.6) {
  const radius = Math.max(0.01, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat);
  const opaque = !(mat as THREE.MeshPhysicalMaterial).transparent;
  m.castShadow = opaque;
  m.receiveShadow = opaque;
  return m;
}

/** An open-topped box: a plate plus four walls; `open` is the missing face. */
export function hollowBox(w: number, h: number, d: number, t: number, mat: THREE.Material, open: "+z" | "-z") {
  const g = new THREE.Group();
  const plate = rbox(w, h, t, mat);
  plate.position.z = open === "+z" ? -d / 2 + t / 2 : d / 2 - t / 2;
  g.add(plate);
  for (const sx of [-1, 1]) {
    const wall = rbox(t, h, d, mat, 0.4);
    wall.position.x = sx * (w / 2 - t / 2);
    g.add(wall);
  }
  for (const sy of [-1, 1]) {
    const wall = rbox(w - 2 * t, t, d, mat, 0.4);
    wall.position.y = sy * (h / 2 - t / 2);
    g.add(wall);
  }
  return g;
}

/**
 * Splits a wrap scan [left | spine | right] given its printed height and spine width.
 * Returns the u where the spine starts and ends.
 */
export function wrapSplit(src: Src, printH: number, spineMm: number): [number, number] {
  const total = aspectOf(src) * printH;
  const side = Math.max(0, (total - spineMm) / 2);
  const a = side / total;
  return [a, 1 - a];
}

/** Center-crops a square region of an image (for the disc). */
function squareRect(src: Src): Rect {
  const a = aspectOf(src);
  if (a > 1) {
    const d = (1 - 1 / a) / 2;
    return [d, 0, 1 - d, 1];
  }
  const d = (1 - a) / 2;
  return [0, d, 1, 1 - d];
}

export function spineFace(src: Src | undefined, fallback?: Face): Face {
  if (!src) return fallback ?? {};
  return { src, rot: aspectOf(src) > 1 };
}

/** The front of a wrap or the separate front/back/spine scans, whichever exist. */
export function wrapFaces(img: Images, printH: number, spineMm: number, label: string) {
  const cover = img.cover;
  const [a, b] = cover ? wrapSplit(cover, printH, spineMm) : [0, 1];
  const front: Face = img.front ? { src: img.front } : cover ? { src: cover, rect: [b, 0, 1, 1] } : { placeholder: `FRONT\n${label}` };
  const back: Face = img.back ? { src: img.back } : cover ? { src: cover, rect: [0, 0, a, 1] } : { placeholder: `BACK\n${label}` };
  const spine = spineFace(img.spine, cover ? { src: cover, rect: [a, 0, b, 1] } : {});
  return { front, back, spine };
}

// -------------------------------------------------------------------- disc

export const DISC_THICK = 1.2;

/** The bare data side of a disc: silver data area, a mirror band, the clear hub. Made once. */
let bareTex: THREE.CanvasTexture | null = null;
function bareDisc(): THREE.CanvasTexture {
  if (bareTex) return bareTex;
  const n = 512;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  const h = n / 2;
  const ring = (r0: number, r1: number, fill: string | CanvasGradient) => {
    g.beginPath();
    g.arc(h, h, r1 * h, 0, Math.PI * 2);
    g.arc(h, h, r0 * h, 0, Math.PI * 2, true);
    g.fillStyle = fill;
    g.fill();
  };
  // Data area: soft silver with faint tracks.
  const data = g.createRadialGradient(h, h, 0.38 * h, h, h, h);
  data.addColorStop(0, "#c9ccd3");
  data.addColorStop(0.55, "#b9bcc5");
  data.addColorStop(1, "#d3d5db");
  ring(0.38, 0.985, data);
  g.globalAlpha = 0.08;
  for (let r = 0.4; r < 0.98; r += 0.012) {
    g.beginPath();
    g.arc(h, h, r * h, 0, Math.PI * 2);
    g.strokeStyle = r % 0.024 < 0.012 ? "#ffffff" : "#6a6e78";
    g.lineWidth = 1;
    g.stroke();
  }
  g.globalAlpha = 1;
  ring(0.985, 1, "#e9eaee"); // the clear outer rim
  ring(0.33, 0.38, "#e7e8ec"); // mirror band
  ring(0.125, 0.33, "#d9dce2"); // clear hub
  bareTex = new THREE.CanvasTexture(c);
  bareTex.colorSpace = THREE.SRGBColorSpace;
  return bareTex;
}

export function disc(src: Src | undefined, matrix?: Src, r = 60, hole = 7.5): THREE.Group {
  const g = new THREE.Group();
  // The bare disc (silver data side with its rings): seen from below without a matrix scan,
  // and through any see-through part of the label.
  const bare = new THREE.MeshPhysicalMaterial({ map: bareDisc(), metalness: 0.55, roughness: 0.22, iridescence: 0.7, iridescenceIOR: 1.8, iridescenceThicknessRange: [120, 700], clearcoat: 0.6 });
  const topGeo = new THREE.RingGeometry(hole, r, 160, 1);
  let topMat: THREE.Material | null = null;
  // The disc found in the scan, fitted edge to edge, its background made see-through.
  src = src && (fitDisc(src, hole / r) ?? src);
  matrix = matrix && (fitDisc(matrix, hole / r) ?? matrix);
  if (src) {
    const [u0, v0, u1, v1] = squareRect(src);
    const uv = topGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
    // Where the scan was made transparent (in the editor), the bare disc shows.
    topMat = new THREE.MeshPhysicalMaterial({ map: tex(src), roughness: 0.72, clearcoat: 0.1, clearcoatRoughness: 0.4, envMapIntensity: 0.3, alphaTest: 0.5 });
    const under = new THREE.Mesh(new THREE.RingGeometry(hole, r, 160, 1), bare);
    under.position.z = DISC_THICK / 2 - 0.35;
    g.add(under);
  }
  topMat ??= new THREE.MeshPhysicalMaterial({ color: 0xd8d8dc, metalness: 1, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [120, 700] });
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.z = DISC_THICK / 2;
  g.add(top);

  const bottomGeo = new THREE.RingGeometry(hole, r, 160, 1);
  let bottomMat: THREE.Material = bare;
  if (matrix) {
    // Seen from below the image is mirrored; flip u so it reads like the scan.
    const [u0, v0, u1, v1] = squareRect(matrix);
    const uv = bottomGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u1 - uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    bottomMat = new THREE.MeshPhysicalMaterial({ map: tex(matrix), metalness: 0.75, roughness: 0.18, iridescence: 0.6, iridescenceIOR: 1.8, alphaTest: 0.5 });
    // Under see-through parts of the matrix scan, the bare silver.
    const under = new THREE.Mesh(new THREE.RingGeometry(hole, r, 160, 1), bare);
    under.rotation.y = Math.PI;
    under.position.z = -DISC_THICK / 2 + 0.35;
    g.add(under);
  }
  const bottom = new THREE.Mesh(bottomGeo, bottomMat);
  bottom.rotation.y = Math.PI;
  bottom.position.z = -DISC_THICK / 2;
  g.add(bottom);

  const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0xbfc3c8, metalness: 0.6, roughness: 0.25 });
  for (const rad of [r, hole]) {
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, DISC_THICK, 160, 1, true), edgeMat);
    edge.rotation.x = Math.PI / 2;
    g.add(edge);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** A disc hub of height h standing on z = 0. The disc rests at z = hubRest(h). */
export function hub(mat: THREE.Material, h: number): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.5, h * 0.55, 64), mat);
  ring.rotation.x = Math.PI / 2;
  ring.position.z = (h * 0.55) / 2;
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.3, h, 48), mat);
  pin.rotation.x = Math.PI / 2;
  pin.position.z = h / 2;
  g.add(ring, pin);
  return g;
}
export const hubRest = (h: number) => h * 0.55;

/**
 * Discs stacked on a base: the first sits on a hub on the base, each extra one
 * on its own hinged flip tray. Returns the flip trays (bottom first) and the
 * height of the top of the stack.
 */
export function discStack(opts: {
  parent: THREE.Object3D;
  baseTop: number;
  hubH: number;
  /** Disc images in order (disc 1 first) and their matrix scans. */
  discs: (Src | undefined)[];
  matrices?: (Src | undefined)[];
  showDisc: boolean;
  trayMat: THREE.Material;
  discX: number;
  discY: number;
  leafW: number;
  leafH: number;
  hingeX: number;
}): { leaves: THREE.Group[]; top: number; discs: THREE.Group[] } {
  const { parent, baseTop, hubH, showDisc, trayMat, discX, discY, leafW, leafH, hingeX } = opts;
  // Disc 1 goes on the top flip tray so it is the first one seen; the last disc sits on the base.
  const discs = [...opts.discs].reverse();
  const matrices = [...(opts.matrices ?? opts.discs.map(() => undefined))].reverse();
  const hb = hub(trayMat, hubH);
  hb.position.set(discX, discY, baseTop);
  parent.add(hb);
  let top = baseTop + hubRest(hubH) + DISC_THICK;
  const discGroups: THREE.Group[] = [];
  if (showDisc) {
    const d = disc(discs[0], matrices[0]);
    d.position.set(discX, discY, baseTop + hubRest(hubH) + DISC_THICK / 2);
    parent.add(d);
    discGroups.push(d);
  }
  const leaves: THREE.Group[] = [];
  // Flip trays are clear plastic, as in real multi-disc cases, so each disc's edge shows through.
  const leafMat = clearPlastic(0xd8eef6, 0.12);
  const leafT = 1.0;
  const leafHub = 1.2;
  for (let i = 1; i < discs.length; i++) {
    const zc = top + 0.2 + leafT / 2;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, zc);
    const plate = rbox(leafW, leafH, leafT, leafMat, 0.5);
    plate.position.set(leafW / 2, 0, 0);
    pivot.add(plate, clearEdges(leafW, leafH, leafT, leafW / 2));
    const h = hub(leafMat, leafHub);
    h.position.set(discX - hingeX, discY, leafT / 2);
    pivot.add(h);
    if (showDisc) {
      const d = disc(discs[i], matrices[i]);
      d.position.set(discX - hingeX, discY, leafT / 2 + hubRest(leafHub) + DISC_THICK / 2);
      pivot.add(d);
      discGroups.push(d);
    }
    // How far the disc side reaches below the tray once it is flipped, and one tray's full height.
    const drop = leafT / 2 + Math.max(leafHub, hubRest(leafHub) + DISC_THICK) + 0.2;
    pivot.userData.drop = drop;
    pivot.userData.stack = leafT / 2 + drop + 0.4;
    parent.add(pivot);
    leaves.push(pivot);
    top = zc + leafT / 2 + hubRest(leafHub) + DISC_THICK;
  }
  return { leaves, top, discs: discGroups };
}

/**
 * Last opening stage: every disc lifts off its hub, slides out and turns over (showing the Matrix side),
 * so the tray card or tray behind it can be seen.
 */
export function liftDiscs(discs: THREE.Group[], p: number, slide: number, rise = 0) {
  const e = p * p * (3 - 2 * p);
  for (const d of discs) {
    const base = (d.userData.home ??= d.position.clone()) as THREE.Vector3;
    d.position.set(base.x + e * slide, base.y + e * rise, base.z + Math.sin(e * Math.PI) * 30 + e * 6);
    d.rotation.y = e * Math.PI;
  }
}

/** Where the open lid lies: its hinge, open angle and the depth of its inside face (lid-local z). */
export interface LidRest {
  deg: number;
  x: number;
  z: number;
  innerZ: number;
}

const smooth01 = (p: number) => p * p * (3 - 2 * p);

/**
 * Flips trays top-first as `t` goes past 1, 2, …. Each one turns over like a page and comes to rest
 * parallel to the open lid, on top of the trays flipped before it, so nothing cuts through
 * the booklet or another disc.
 */
export function flipLeaves(leaves: THREE.Group[], t: number, lid: LidRest) {
  const n = leaves.length;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -THREE.MathUtils.degToRad(lid.deg), 0));
  const normal = new THREE.Vector3(0, 0, -1).applyQuaternion(q); // the lid's inside, facing up
  const p0 = new THREE.Vector3(0, 0, lid.innerZ).applyQuaternion(q).add(new THREE.Vector3(lid.x, 0, lid.z));
  let pile = 0.5;
  for (let j = 1; j <= n; j++) {
    const leaf = leaves[n - j];
    const home = (leaf.userData.home ??= leaf.position.clone()) as THREE.Vector3;
    const p = THREE.MathUtils.clamp(t - j, 0, 1);
    const target = pile + (leaf.userData.drop ?? 2.5);
    pile += leaf.userData.stack ?? 3.5;
    // Raise the hinge so the tray lands at `target` above the lid's inside face.
    const dz = (target - home.clone().sub(p0).dot(normal)) / normal.z;
    leaf.rotation.y = -smooth01(p) * THREE.MathUtils.degToRad(lid.deg);
    leaf.position.z = home.z + smooth01(Math.min(1, p * 1.6)) * dz;
  }
}

// ------------------------------------------------------------- vinyl & tape

let grooveTex: THREE.Texture | null = null;
/** Concentric grooves with a soft sheen, shared by every record. */
function grooves(): THREE.Texture {
  if (grooveTex) return grooveTex;
  const n = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0b0b0c";
  g.fillRect(0, 0, n, n);
  for (let r = n / 2; r > n * 0.17; r -= 1.6) {
    // Gaps between tracks.
    const gap = Math.abs(((r / (n / 2)) * 7.3) % 1) < 0.035;
    g.strokeStyle = gap ? "#050505" : Math.random() < 0.5 ? "#161618" : "#101012";
    g.lineWidth = gap ? 2.2 : 1;
    g.beginPath();
    g.arc(n / 2, n / 2, r, 0, Math.PI * 2);
    g.stroke();
  }
  const sheen = g.createConicGradient(0.6, n / 2, n / 2);
  for (const [k, a] of [[0, 0], [0.12, 0.13], [0.25, 0], [0.5, 0], [0.62, 0.13], [0.75, 0], [1, 0]] as const)
    sheen.addColorStop(k, `rgba(220,225,235,${a})`);
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  g.fill();
  grooveTex = new THREE.CanvasTexture(c);
  grooveTex.colorSpace = THREE.SRGBColorSpace;
  grooveTex.anisotropy = 8;
  return grooveTex;
}

/** A vinyl record of radius r with paper labels (side A on +z, side B on -z). */
export function record(sideA: Src | undefined, sideB: Src | undefined, r: number, labelR: number, hole: number): THREE.Group {
  const g = new THREE.Group();
  const T = 1.6;
  const vinylMat = new THREE.MeshPhysicalMaterial({ map: grooves(), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18 });
  const labelFace = (src: Src | undefined, mirror: boolean) => {
    const geo = new THREE.RingGeometry(hole, labelR, 96, 1);
    if (src) {
      const [u0, v0, u1, v1] = squareRect(src);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        const u = mirror ? 1 - uv.getX(i) : uv.getX(i);
        uv.setXY(i, u0 + u * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      }
    }
    return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: src ? tex(src) : null, color: src ? 0xffffff : 0xd8cfbf, roughness: 0.7 }));
  };
  for (const side of [1, -1]) {
    const v = new THREE.Mesh(new THREE.RingGeometry(labelR - 0.5, r, 160, 1), vinylMat);
    v.position.z = (side * T) / 2;
    if (side < 0) v.rotation.y = Math.PI;
    const l = labelFace(side > 0 ? sideA : sideB, side < 0);
    l.position.z = side * (T / 2 + 0.02);
    if (side < 0) l.rotation.y = Math.PI;
    g.add(v, l);
  }
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(r, r, T, 160, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x111112, roughness: 0.4 }));
  edge.rotation.x = Math.PI / 2;
  g.add(edge);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/**
 * A compact cassette lying in the x/y plane (100.5 × 63 mm, landscape),
 * label A facing +z and label B facing -z.
 */
export function tapeShell(sideA: Src | undefined, sideB: Src | undefined): THREE.Group {
  const g = new THREE.Group();
  const W = 100.5;
  const H = 63;
  const D = 12;
  const shell = rbox(W, H, D, new THREE.MeshPhysicalMaterial({ color: 0x1c1c1f, roughness: 0.45, clearcoat: 0.3 }), 2);
  g.add(shell);
  const winMat = new THREE.MeshPhysicalMaterial({ color: 0x3a2a20, roughness: 0.15, transparent: true, opacity: 0.85, clearcoat: 1 });
  for (const side of [1, -1]) {
    const facing = side > 0 ? "+z" : "-z";
    const src = side > 0 ? sideA : sideB;
    g.add(sheet(90, 50, src ? { src } : { color: 0xefe6d2 }, [0, 4, side * (D / 2 + 0.02)], facing));
    // Tape window with the two reel hubs.
    g.add(sheet(42, 13, { color: 0x3a2a20 }, [0, 2, side * (D / 2 + 0.05)], facing));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(42, 13), winMat);
    win.position.set(0, 2, side * (D / 2 + 0.07));
    if (side < 0) win.rotation.y = Math.PI;
    g.add(win);
    for (const x of [-13.5, 13.5]) {
      const hubM = new THREE.Mesh(new THREE.CircleGeometry(5.2, 32), new THREE.MeshPhysicalMaterial({ color: 0xf2f2ee, roughness: 0.5 }));
      hubM.position.set(x, 2, side * (D / 2 + 0.09));
      if (side < 0) hubM.rotation.y = Math.PI;
      g.add(hubM);
    }
  }
  return g;
}

// --------------------------------------------------------------- extras

/** The spine position the automatic search found for each obi scan (for the manual adjuster). */
export const obiAutoFold = new WeakMap<object, Fold | null>();

/**
 * The obi: one scan [back | spine | front] (front on the right; `flip` swaps it). `inner` is the
 * scan of its other side ("Obi Back"), the layer against the case: it goes on the back of
 * each panel, lined up with the outer side (an unfolded obi turned over reads right to left).
 */
export function obiStrip(src: Src, height: number, xL: number, zFront: number, zBack: number, y: number, flip: boolean, inner?: Src, fold?: Fold | null) {
  const g = new THREE.Group();
  const depth = zFront - zBack;
  const total = aspectOf(src) * height;
  // Without clear folds: a front panel of about 35 mm, the spine just before it.
  const guess: [number, number] =
    total > depth + 50 ? (flip ? [35 / total, (35 + depth) / total] : [1 - (35 + depth) / total, 1 - 35 / total]) : wrapSplit(src, height, depth);
  const auto = findObiFold(src, height, depth, !flip);
  obiAutoFold.set(src, auto ?? guess);
  const [a, b] = fold ?? auto ?? guess;
  const left = THREE.MathUtils.clamp(a * total, 6, 120);
  const right = THREE.MathUtils.clamp((1 - b) * total, 6, 120);
  const frontRect: Rect = flip ? [0, 0, a, 1] : [b, 0, 1, 1];
  const backRect: Rect = flip ? [b, 0, 1, 1] : [0, 0, a, 1];
  const spineRect: Rect = [a, 0, b, 1];
  const fw = flip ? left : right;
  const bw = flip ? right : left;
  g.add(
    sheet(fw, height, { src, rect: frontRect }, [xL + fw / 2, y, zFront], "+z"),
    sheet(depth, height, { src, rect: spineRect }, [xL, y, (zFront + zBack) / 2], "-x"),
    sheet(bw, height, { src, rect: backRect }, [xL + bw / 2, y, zBack], "-z"),
  );
  if (inner) {
    const mirror = (r: Rect): Rect => [1 - r[2], 0, 1 - r[0], 1];
    const t = 0.06;
    g.add(
      sheet(fw, height, { src: inner, rect: mirror(frontRect) }, [xL + fw / 2, y, zFront - t], "-z"),
      sheet(depth, height, { src: inner, rect: mirror(spineRect) }, [xL + t, y, (zFront + zBack) / 2], "+x"),
      sheet(bw, height, { src: inner, rect: mirror(backRect) }, [xL + bw / 2, y, zBack + t], "+z"),
    );
  }
  return g;
}

/** A cardboard sleeve over the whole case, open on the right: [back | spine | front]. */
export function slipcover(img: Images, W: number, H: number, D: number, spineAdjust: number) {
  const g = new THREE.Group();
  const m = 0.6;
  const w = W + m;
  const h = H + m * 2;
  const d = D + m * 2;
  const src = img.slipcover;
  const [a, b] = src ? wrapSplit(src, h, d + spineAdjust) : [0, 1];
  const x = -W / 2 - m + w / 2;
  const part = (piece: Src | undefined, rect: Rect): Face => (piece ? { src: piece } : src ? { src, rect } : { color: 0xece7dd });
  g.add(
    sheet(w, h, part(img.slipFront, [b, 0, 1, 1]), [x, 0, d / 2], "+z", "gloss"),
    sheet(d, h, img.slipSpine ? spineFace(img.slipSpine) : part(undefined, [a, 0, b, 1]), [-W / 2 - m, 0, 0], "-x", "gloss"),
    sheet(w, h, part(img.slipBack, [0, 0, a, 1]), [x, 0, -d / 2], "-z", "gloss"),
  );
  // Plain inner side so the sleeve does not look hollow from the open edge.
  const inner = new THREE.MeshPhysicalMaterial({ color: 0xece7dd, roughness: 0.8, side: THREE.BackSide });
  for (const z of [d / 2 - 0.05, -d / 2 + 0.05]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inner);
    p.position.set(x, 0, z);
    if (z < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  return g;
}

/**
 * The wrap-around title sticker across the top edge of a CD case (common from about 1994).
 * The scan is a strip: front fold at the bottom, the top edge in the middle, back fold at the top.
 */
export function topSticker(src: Src, W: number, H: number, D: number) {
  const g = new THREE.Group();
  const L = W * 0.72;
  const total = L / aspectOf(src);
  const fold = Math.max(2, (total - D) / 2);
  const h = fold * 2 + D;
  const a = fold / h;
  const b = (fold + D) / h;
  const y = H / 2;
  const front = sheet(L, fold, { src, rect: [0, 0, 1, a] }, [0, y - fold / 2, D / 2 + 0.08], "+z", "gloss");
  const top = sheet(L, D, { src, rect: [0, a, 1, b] }, [0, y + 0.08, 0], "+z", "gloss");
  top.rotation.set(-Math.PI / 2, 0, 0);
  const back = sheet(L, fold, { src, rect: [1, 1, 0, b] }, [0, y - fold / 2, -D / 2 - 0.08], "-z", "gloss");
  for (const m of [front, top, back]) m.renderOrder = 2;
  g.add(front, top, back);
  return g;
}

/** A sticker of `width` mm with its top-right corner at (x, y). */
export function sticker(src: Src, x: number, y: number, z: number, width = 34) {
  const h = width / aspectOf(src);
  const m = sheet(width, h, { src }, [x - width / 2, y - h / 2, z], "+z", "gloss");
  m.renderOrder = 2;
  return m;
}

/** Frees geometries and materials; image textures stay cached for reuse. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m.dispose());
    }
  });
}
