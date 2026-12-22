// Case formats, their physical sizes (mm) and the artwork slots each one uses.
import { t } from "./i18n.svelte";
import type { Tweak } from "./tweak";

export type Family = "cd" | "dvd" | "bluray" | "vinyl" | "cassette";
export const ALL_FAMILIES: Family[] = ["cd", "dvd", "bluray", "vinyl", "cassette"];

export type CaseType =
  | "jewel" // standard jewel case, 1–2 discs (2 = double jewel with a flip tray)
  | "fatbox" // thick jewel case, 2–4 discs
  | "slim" // slim jewel case
  | "digipak" // cardboard with plastic tray(s)
  | "sleeve" // cardboard wallet / mini sleeve
  | "keep" // DVD / Blu-ray keep case, 1–2 discs
  | "keepslim" // thin keep case
  | "keepmulti" // thick keep case with flip trays, 2–6 discs
  | "steelbook" // metal case
  | "lp" // vinyl record in a single sleeve (12" or 7")
  | "gatefold" // vinyl gatefold sleeve, 1–2 records
  | "cassette"; // compact cassette in a Norelco case

/** A slot holds one image: "disc1".."disc6" are per-disc. */
export type SlotId = string;

export type SlotGroup = "case" | "disc" | "extra";

export interface SlotDef {
  id: SlotId;
  label: string;
  hint: string;
  group: SlotGroup;
  /** Hidden until filled or "more parts" is on. */
  optional: boolean;
}

export interface FormatDef {
  id: string;
  family: Family;
  type: CaseType;
  label: string;
  /** Outer case size: width (x), height (y); depth depends on discs. */
  W: number;
  H: number;
  discs: [number, number];
}

export const MAX_DISCS = 6;

/** Standard print sizes used to interpret scans. */
export const CD = {
  booklet: 120, // 120 x 120 front booklet panel
  trayW: 138, // tray card back panel width (without spines)
  trayH: 118,
  digipakW: 139.7, // digipak panel
  digipakH: 125,
  sleeve: 125, // card sleeve
};

export const KEEP = {
  dvd: { coverH: 183, banner: 0, D: 14, slimD: 7, booklet: 180 },
  bluray: { coverH: 150, banner: 17, D: 12, slimD: 8, booklet: 148 },
};

export const FORMATS: FormatDef[] = [
  { id: "cd-jewel", family: "cd", type: "jewel", label: "Jewel case", W: 142, H: 125, discs: [1, 2] },
  { id: "cd-fatbox", family: "cd", type: "fatbox", label: "Fatbox (multi CD)", W: 142, H: 125, discs: [2, 4] },
  { id: "cd-slim", family: "cd", type: "slim", label: "Slim jewel", W: 142, H: 125, discs: [1, 1] },
  { id: "cd-single", family: "cd", type: "slim", label: "CD single (slim 7 mm)", W: 142, H: 125, discs: [1, 1] },
  { id: "cd-superjewel", family: "cd", type: "jewel", label: "Super Jewel Box (SACD)", W: 142, H: 125, discs: [1, 2] },
  { id: "cd-digipak", family: "cd", type: "digipak", label: "Digipak", W: CD.digipakW, H: CD.digipakH, discs: [1, 3] },
  { id: "cd-sleeve", family: "cd", type: "sleeve", get label() { return t("fmt.sleeve"); }, W: CD.sleeve, H: CD.sleeve, discs: [1, 1] },
  { id: "cd-digisleeve", family: "cd", type: "sleeve", label: "Digisleeve", W: 142, H: 125, discs: [1, 1] },
  { id: "cd-minilp", family: "cd", type: "sleeve", label: "Mini LP (papersleeve)", W: 135, H: 135, discs: [1, 1] },
  { id: "cd-mediabook", family: "cd", type: "digipak", label: "Mediabook / Digibook", W: 145, H: 128, discs: [1, 3] },
  { id: "dvd-keep", family: "dvd", type: "keep", label: "Keep case", W: 135, H: 190, discs: [1, 2] },
  { id: "dvd-keepslim", family: "dvd", type: "keepslim", label: "Keep case slim", W: 135, H: 190, discs: [1, 1] },
  { id: "dvd-keepmulti", family: "dvd", type: "keepmulti", get label() { return t("fmt.multi"); }, W: 135, H: 190, discs: [2, MAX_DISCS] },
  { id: "dvd-snapper", family: "dvd", type: "keep", label: "Snapper", W: 135, H: 190, discs: [1, 1] },
  { id: "dvd-digibook", family: "dvd", type: "digipak", label: "Digibook", W: 137, H: 192, discs: [1, 2] },
  { id: "dvd-steelbook", family: "dvd", type: "steelbook", label: "Steelbook", W: 136, H: 191, discs: [1, 2] },
  { id: "bd-keep", family: "bluray", type: "keep", label: "Keep case", W: 135, H: 171.5, discs: [1, 2] },
  { id: "bd-keepslim", family: "bluray", type: "keepslim", label: "Keep case slim", W: 135, H: 171.5, discs: [1, 1] },
  { id: "bd-keepmulti", family: "bluray", type: "keepmulti", get label() { return t("fmt.multi"); }, W: 135, H: 171.5, discs: [2, MAX_DISCS] },
  { id: "bd-digibook", family: "bluray", type: "digipak", label: "Digibook", W: 138, H: 175, discs: [1, 2] },
  { id: "bd-steelbook", family: "bluray", type: "steelbook", label: "Steelbook", W: 137, H: 173, discs: [1, 2] },
  { id: "lp-12", family: "vinyl", type: "lp", label: 'LP 12"', W: 314, H: 314, discs: [1, 1] },
  { id: "lp-gatefold", family: "vinyl", type: "gatefold", label: 'LP 12" gatefold', W: 314, H: 314, discs: [1, 2] },
  { id: "lp-7", family: "vinyl", type: "lp", label: 'Single 7"', W: 184, H: 184, discs: [1, 1] },
  { id: "lp-10", family: "vinyl", type: "lp", label: '10"', W: 260, H: 260, discs: [1, 1] },
  { id: "tape", family: "cassette", type: "cassette", label: "Cassette (Norelco)", W: 69, H: 109, discs: [1, 1] },
];

export const FAMILIES: { id: Family; label: string }[] = [
  { id: "cd", label: "CD" },
  { id: "dvd", label: "DVD" },
  { id: "bluray", label: "Blu-ray" },
  { id: "vinyl", get label() { return t("fam.vinyl"); } },
  { id: "cassette", label: "Cassette" },
];

/** Record sizes: outer radius and label radius in mm. */
export function recordSize(f: FormatDef) {
  if (f.W < 200) return { r: 87.5, label: 45, hole: 19 };
  if (f.W < 280) return { r: 125, label: 50, hole: 3.6 };
  return { r: 150, label: 50, hole: 3.6 };
}

/** Cassette J-card print sizes (mm). */
export const TAPE = { front: 63.5, spine: 12.7, cardH: 101.6, shellW: 63, shellH: 100.5, shellD: 12 };

export const formatById = (id: string) => FORMATS.find((f) => f.id === id) ?? FORMATS[0];

/** Case depth in mm for a format and disc count. */
export function caseDepth(f: FormatDef, discs: number, panels = 2): number {
  switch (f.type) {
    case "jewel":
      return 10.4;
    case "fatbox":
      return 24;
    case "slim":
      return f.id === "cd-single" ? 7 : 5.2;
    case "digipak":
      return 7 + (discs - 1) * 5 + Math.max(0, panels - 2) * 1.8;
    case "sleeve":
      return 2.2;
    case "keepslim":
      return KEEP[f.family === "bluray" ? "bluray" : "dvd"].slimD;
    case "lp":
      return 3.4;
    case "gatefold":
      return 3.2 + discs * 2.6;
    case "cassette":
      return 17;
    case "keepmulti":
      return KEEP[f.family === "bluray" ? "bluray" : "dvd"].D + Math.max(0, discs - 2) * 4;
    default:
      return KEEP[f.family === "bluray" ? "bluray" : "dvd"].D;
  }
}

const discLabel = (n: number, total: number) => (total > 1 ? `Disc ${n}` : "Disc");
const recordLabel = (n: number, total: number) => (total > 1 ? `Record ${n}` : "Record");

/** Slots shown for a format, in sidebar order. Labels follow common scan naming (Front, Back, Tray…). */
export function slotsFor(f: FormatDef, discs: number): SlotDef[] {
  const s: SlotDef[] = [];
  const add = (id: SlotId, label: string, hint: string, group: SlotGroup, optional = false) => s.push({ id, label, hint, group, optional });
  const keepSize = f.family === "dvd" ? "273×183 mm" : "~273×150 mm";
  switch (f.type) {
    case "jewel":
    case "fatbox":
      add("front", "Front", t("hint.front"), "case");
      add("back", "Back", t("hint.back"), "case");
      add("spine", "Spine", t("hint.jewelSpine"), "case", true);
      add("trayInside", "Back Tray", t("hint.backTray"), "case");
      add("frontCard", "Front Card", t("hint.frontCard"), "case");
      add("frontCardInside", "Front Tray", t("hint.frontTray"), "case");
      break;
    case "slim":
      add("front", "Front", t("hint.slimFront"), "case");
      add("back", "Back", t("hint.slimBack"), "case");
      break;
    case "digipak":
      add("cover", "Outside", t("hint.outside"), "case");
      add("front", "Front", t("hint.separate"), "case", true);
      add("back", "Back", t("hint.separate"), "case", true);
      add("spine", "Spine", t("hint.spine"), "case", true);
      add("insideCover", "Inside", t("hint.inside"), "case");
      add("trayInside", "Tray", t("hint.tray"), "case", true);
      break;
    case "sleeve":
      add("front", "Front", t("hint.sleeveFront", { size: `${f.W}×${f.H} mm` }), "case");
      add("back", "Back", t("hint.sleeveBack"), "case");
      add("innerSleeve", "Inner Sleeve", t("hint.innerSleeve"), "case", true);
      break;
    case "steelbook":
      add("cover", "Outside", t("hint.steelOutside"), "case");
      add("front", "Front", t("hint.separate"), "case", true);
      add("back", "Back", t("hint.separate"), "case", true);
      add("spine", "Spine", t("hint.spine"), "case", true);
      add("insideCover", "Inside", t("hint.steelInside"), "case");
      break;
    case "lp":
    case "gatefold": {
      const size = `${f.W}×${f.H} mm`;
      if (f.type === "gatefold") {
        add("cover", "Outside", t("hint.gateOutside"), "case");
        add("front", "Front", `${t("hint.separate")} · ${size}`, "case", true);
        add("back", "Back", t("hint.separate"), "case", true);
        add("insideCover", "Inside", t("hint.gateInside"), "case");
      } else {
        add("front", "Front", t("hint.lpFront", { size }), "case");
        add("back", "Back", t("hint.lpBack"), "case");
      }
      add("spine", "Spine", t("hint.lpSpine"), "case", true);
      add("innerSleeve", "Inner Sleeve", t("hint.lpInner"), "case");
      for (let i = 1; i <= discs; i++) {
        add(`disc${i}`, `${recordLabel(i, discs)} Side A`, t("hint.labelA"), "disc");
        add(`matrix${i}`, `${recordLabel(i, discs)} Side B`, t("hint.labelB"), "disc");
      }
      add("obi", "Obi", t("hint.obi"), "extra");
      add("obiBack", "Obi Back", t("hint.obiBack"), "extra", true);
      add("sticker", "Sticker", t("hint.lpSticker"), "extra");
      return s;
    }
    case "cassette":
      add("cover", "J-Card", t("hint.jcard"), "case");
      add("front", "Front", t("hint.jFront"), "case", true);
      add("spine", "Spine", t("hint.jSpine"), "case", true);
      add("back", "Back", t("hint.jBack"), "case", true);
      add("insideCover", "Inside", t("hint.jInside"), "case", true);
      add("disc1", "Tape Side A", t("hint.tapeA"), "disc");
      add("matrix1", "Tape Side B", t("hint.tapeB"), "disc");
      add("obi", "Obi", t("hint.obiShort"), "extra", true);
      add("sticker", "Sticker", t("hint.tapeSticker"), "extra");
      return s;
    default:
      add("cover", "Outside", t("hint.keepOutside", { size: keepSize }), "case");
      add("front", "Front", t("hint.keepSeparate"), "case", true);
      add("back", "Back", t("hint.keepSeparate"), "case", true);
      add("spine", "Spine", t("hint.spine"), "case", true);
      add("insideCover", "Inside", t("hint.keepInside"), "case");
  }
  for (let i = 1; i <= discs; i++) {
    add(`disc${i}`, discLabel(i, discs), t("hint.disc"), "disc");
    add(`matrix${i}`, `${discLabel(i, discs)} Matrix`, t("hint.matrix"), "disc", true);
  }
  if (f.type !== "sleeve") add("bookletBack", "Booklet Back", t("hint.bookletBack"), "extra", true);
  add("obi", "Obi", t("hint.obiCd"), "extra");
  add("obiBack", "Obi Back", t("hint.obiBack"), "extra", true);
  add("slipcover", "Slipcase", t("hint.slip"), "extra");
  add("slipFront", "Slipcase Front", t("hint.slipFront"), "extra", true);
  add("slipBack", "Slipcase Back", t("hint.slipBack"), "extra", true);
  add("slipSpine", "Slipcase Spine", t("hint.slipSpine"), "extra", true);
  add("sticker", "Sticker", t("hint.sticker"), "extra");
  if (f.family === "cd") add("topSticker", "Top Sticker", t("hint.topSticker"), "extra", true);
  return s;
}

export type PlasticColor = "black" | "clear" | "white" | "blue" | "smoke";

export interface CaseOptions {
  trayColor: PlasticColor; // CD tray / digipak tray
  /** Set once the tray colour is chosen by hand (older saved albums got black by default). */
  trayPicked?: boolean;
  caseColor: PlasticColor; // DVD / Blu-ray body
  showObi: boolean;
  obiFlip: boolean;
  /** Where the spine is on a one-piece obi scan `of` (its path): 0..1 across it. Null finds it automatically. */
  obiFold: { of: string; at: [number, number] } | null;
  /** Per part ("cd:front"…): zoom, turn, mirror and colour for the scan it shows. */
  tweaks: Record<string, Tweak>;
  showSlipcover: boolean;
  /** Extra spine width correction in mm when splitting wrap scans. */
  spineAdjust: number;
  backSpines: "auto" | "yes" | "no";
  showDisc: boolean;
  /** Digipak panel count. */
  panels: number;
  /** Split wide booklet scans into two pages. */
  splitSpreads: boolean;
  light: "studio" | "window" | "showcase" | "night";
  /** Print "Artist · Title" on spines that have no scan. */
  autoSpine: boolean;
  backdrop: "screen" | "wood" | "fabric" | "light" | "dark";
}

export const defaultOptions = (): CaseOptions => ({
  trayColor: "clear",
  caseColor: "black",
  showObi: true,
  obiFlip: false,
  obiFold: null,
  tweaks: {},
  showSlipcover: true,
  spineAdjust: 0,
  backSpines: "auto",
  showDisc: true,
  panels: 2,
  splitSpreads: true,
  light: "studio",
  autoSpine: true,
  backdrop: "screen",
});

const norm = (name: string) =>
  (" " + name.replace(/\.[^.]+$/, "") + " ")
    .toLowerCase()
    .replace(/[_\-.()[\]]+/g, " ")
    .replace(/\s+/g, " ");

/** Disc number from a filename like "CD2", "Disc 3", "disk_1"; null when not a disc. */
function discNumber(n: string): number | null {
  const m = n.match(/\b(?:discs?|disks?|discos?|cds?|dvds?|bds?|blu ?rays?|labels?|records?|vinyls?|tapes?|cassettes?)\s?(\d{1,2})\b/);
  if (m) return Math.max(1, Math.min(MAX_DISCS, +m[1]));
  if (/\b(discs?|disks?|discos?|labels?|cds?|dvds?|bds?|blu ?rays?|records?|vinyls?|tapes?|cassettes?)\b/.test(n)) return 1;
  return null;
}

export type Guess = SlotId | "booklet" | "extra" | null;

/** Guesses which slot a scan belongs to ("booklet" page, "extra" insert/card, or null). */
export function classify(name: string, aspect: number, family: Family): Guess {
  const n = norm(name);
  const has = (re: RegExp) => re.test(n);
  const keep = family !== "cd";
  // A file wider than this is a full wrap (back · spine · front), not a single panel.
  const wide = { cd: 2.15, dvd: 1.2, bluray: 1.2, vinyl: 1.6, cassette: 0.78 }[family];
  const front = has(/\b(front|frente|portada|tapa)\b/);
  const back = has(/\b(back|rear|trasera|contratapa|contraportada|reverso|dorso)\b/);
  const spine = has(/\b(spine|lomo|side)\b/);

  // Not parts of the package: photos, digital artwork, goodies.
  if (has(/\b(digital|display|package|packaging|photos?|contents|figurines?|letter|autograph(ed)?|first print|scans? info|lyrics?)\b/)) return "extra";
  if (has(/\bcase (front|back)\b|\b(front|back) case\b|\bcase cover\b/) && !has(/\bs?p?lip ?case\b/)) return "extra";
  if (has(/\bfront card\b/)) return has(/\b(inside|inner|interior|tray)\b/) ? "frontCardInside" : "frontCard";
  // Disc back (read side): "Matrix", "Disc 2 Matrix".
  if (has(/\bmatri(x|z)\b|\bring\b|\bhub\b|\bdata side\b/)) return `matrix${discNumber(n) ?? 1}`;
  if (has(/\bobi\b/)) {
    if (has(/\b(inside|inner|interior)\b/)) return "extra";
    // "Front, Obi": a photo of the case with its obi (an obi scan is tall, or very wide unfolded).
    if (aspect > 0.85 && aspect < 1.3) return "extra";
    return back ? "obiBack" : "obi";
  }
  if (family === "cassette" && has(/\bj ?card\b/)) return has(/\b(inside|inner|interior)\b/) ? "insideCover" : "cover";
  // Vinyl and tape sides: "Side A", "Label B", "Lado B".
  const side = n.match(/\b(?:side|lado|cara|label)\s?([ab12])\b/);
  if (side && (family === "vinyl" || family === "cassette")) {
    const num = discNumber(n.replace(side[0], " ")) ?? 1;
    return side[1] === "b" || side[1] === "2" ? `matrix${num}` : `disc${num}`;
  }
  // "Box Front" (a box or slipcase), "Splipcase" (a common typo).
  if (has(/\b(slip ?cover|s?p?lip ?case|slip|o ?card|o ?ring|j ?card|funda exterior)\b|\bbox (front|back|spine)\b/)) {
    return front ? "slipFront" : back ? "slipBack" : spine ? "slipSpine" : has(/\bcover\b/) && aspect < 1.6 ? "slipFront" : "slipcover";
  }
  // Digipak scans in pieces: "Digipack Exterior Right / Center and Spine / Left", "Digipack Interior".
  if (has(/\bdigipa(c)?k\b/)) {
    if (has(/\binterior|inside\b/)) return "insideCover";
    if (has(/\b(center|centre|spine)\b/)) return "spine";
    if (has(/\bright\b/)) return "front";
    if (has(/\bleft\b/)) return "back";
    return "cover";
  }
  if (has(/\b(top ?(sticker|label|strip|seal)|wrap ?around ?(sticker|label)|title strip)\b/)) return "topSticker";
  if (has(/\b(stickers?|hype|pegatina)\b/)) return "sticker";
  if (has(/\b(inserts?|cards?|post ?cards?|posters?|flyers?|lyrics? ?sheet|leaflet|postal|poster)\b/)) return "extra";
  if (has(/\b(inner ?sleeve|sleeve inner|funda interna)\b/)) return "innerSleeve";
  // "Front, Spine" / "Back, Spine": a card printed with its spines; "Front, Tray" / "Back Tray": its inside.
  const tray = has(/\btray\b/);
  if (family === "cd" && front && (spine || tray) && !has(/\bbooklet\b/)) return tray ? "frontCardInside" : "frontCard";
  if (back && tray) return keep ? "insideCover" : "trayInside";
  if (back && spine) return aspect > wide ? "cover" : "back";
  if (spine) return "spine";
  // A second tray ("Tray 2") belongs to another disc tray: kept aside.
  if (tray && /\btray\s?[2-9]\b/.test(n)) return "extra";
  if (has(/\bmedium\b/)) return "disc1";
  // "Tray" is what sits behind the disc; "Inlay" is the back card.
  if (has(/\btray\b|\bbandeja\b|\bunder ?tray\b|\b(inside|inner|interior|in)\s?inlay\b|\binlay\s?(inside|inner|interior|in)\b/) && !back)
    return keep ? "insideCover" : "trayInside";
  if (has(/\b(booklet|book|librillo)\b/)) {
    // "Booklet Front and Back" / "Booklet Outer" is the outside spread (front cover); a second
    // booklet's outside goes with the pages.
    const second = /\bbooklet\s?[2-9]\b/.test(n);
    if ((front && back) || has(/\bouter\b/)) return second ? "booklet" : "front";
    if (back && !has(/\bpages?\b/)) return "bookletBack";
    if (front && !has(/\bpages?\b/)) return keep ? "booklet" : "front";
    return "booklet";
  }
  if (back || has(/\binlay\b/)) return aspect > wide ? "cover" : "back";
  const disc = discNumber(n);
  if (disc && !has(/\b(pages?|cover)\b/)) return `disc${disc}`;
  const inside = has(/\b(inside|inner|interior|in)\b/);
  if ((front || has(/\b(cover|folder|wrap|outer|outside|exterior)\b/)) && !inside) {
    // A keep-case wrap is wider than tall; a CD booklet spread is 2:1; a digipak outer is wider still.
    if (family === "cd" && front && near(aspect, 1.15, 1.36) && !has(/\bbooklet\b/)) return "frontCard";
    return aspect > wide ? "cover" : "front";
  }
  if (inside && aspect > wide) return "insideCover";
  if (has(/\b(pages?|pag|inside|inner|interior)\b/)) return "booklet";
  return null;
}

export interface ScanInfo {
  name: string;
  /** Subfolders below the album folder, "/"-separated. */
  folders: string;
  w: number;
  h: number;
  discLike: boolean;
}

/** By filename first, then by the subfolders it sits in (deepest first). */
export function classifyByName(it: ScanInfo, family: Family): Guess {
  const aspect = it.w / it.h;
  const segs = it.folders.split("/").filter(Boolean).reverse();
  const byName = classify(it.name, aspect, family);
  // "CD2/label.jpg": the disc number comes from the folder when the name has none.
  if ((byName === "disc1" || byName === "matrix1") && !/\d/.test(it.name.replace(/\.[^.]+$/, ""))) {
    for (const seg of segs) {
      const r = classify(seg, aspect, family);
      if (r && r.startsWith("disc")) return byName === "disc1" ? r : r.replace("disc", "matrix");
    }
  }
  if (byName) return byName;
  for (const seg of segs) {
    const r = classify(`${seg} ${it.name}`, aspect, family);
    if (r) return r;
  }
  return null;
}

const near = (a: number, lo: number, hi: number) => a >= lo && a <= hi;

/**
 * For scans whose name says nothing (scan0001.jpg): guesses from the shape.
 * `free(slot)` tells whether a slot is still empty; returns null to leave it unassigned.
 */
export function classifyByShape(it: ScanInfo, family: Family, free: (s: SlotId) => boolean): Guess {
  const a = it.w / it.h;
  if (it.discLike) {
    const sides = family === "vinyl" || family === "cassette";
    for (let i = 1; i <= MAX_DISCS; i++) {
      if (free(`disc${i}`)) return `disc${i}`;
      if (sides && free(`matrix${i}`)) return `matrix${i}`;
    }
    return null;
  }
  if (a < 0.15 || a > 7) return free("spine") ? "spine" : null;
  if (family === "vinyl") {
    if (near(a, 0.9, 1.1)) return free("front") ? "front" : free("back") ? "back" : "booklet";
    if (near(a, 1.8, 2.2)) return free("cover") ? "cover" : free("insideCover") ? "insideCover" : null;
    if (near(a, 0.2, 0.6)) return free("obi") ? "obi" : null;
    return null;
  }
  if (family === "cassette") {
    if (near(a, 0.55, 0.72)) return free("front") ? "front" : null;
    if (near(a, 0.78, 1.6)) return free("cover") ? "cover" : free("insideCover") ? "insideCover" : null;
    if (near(a, 1.5, 1.75)) return free("disc1") ? "disc1" : free("matrix1") ? "matrix1" : null;
    return null;
  }
  if (family === "cd") {
    // Tray card: 151×118 with spines (1.28) or 138×118 without (1.17).
    if (near(a, 1.13, 1.36)) return free("back") ? "back" : null;
    if (near(a, 0.92, 1.08)) return free("front") ? "front" : "booklet";
    if (near(a, 1.85, 2.15)) return free("front") ? "front" : "booklet";
    if (a > 2.15) return free("cover") ? "cover" : free("insideCover") ? "insideCover" : null;
    if (near(a, 0.35, 0.8)) return free("obi") ? "obi" : null;
    return null;
  }
  // Keep-case wraps: DVD ~1.49, Blu-ray ~1.82.
  if (near(a, 1.3, 2)) return free("cover") ? "cover" : free("insideCover") ? "insideCover" : "booklet";
  if (near(a, 0.6, 0.85)) return free("cover") && free("front") ? "front" : "booklet";
  if (near(a, 0.85, 1.15)) return "booklet";
  if (near(a, 0.2, 0.6)) return free("obi") ? "obi" : null;
  return null;
}

/** What size a scan for a slot should have, to warn about wrong or badly cropped scans. */
export interface Expected {
  /** Width / height ratios that are fine (each within ±7%). */
  aspects: number[];
  /** The same as real sizes in mm, where they are known. */
  sizes: [number, number][];
  /** Human-readable size, e.g. "120×120 mm". */
  label: string;
}

const mm = (w: number, h: number) => `${Math.round(w * 10) / 10}×${Math.round(h * 10) / 10} mm`;

export function expectedSize(f: FormatDef, slot: SlotId): Expected | null {
  const exp = (sizes: [number, number][]): Expected => ({
    aspects: sizes.map(([w, h]) => w / h),
    sizes,
    label: sizes.map(([w, h]) => mm(w, h)).join(` ${t("or")} `),
  });
  if (/^(disc|matrix)\d+$/.test(slot)) {
    if (f.type === "cassette") return exp([[90, 50], [100.5, 63]]);
    return exp([[1, 1]]);
  }
  switch (f.type) {
    case "jewel":
    case "fatbox":
    case "slim":
      if (slot === "front" || slot === "bookletBack") return exp([[120, 120], [240, 120], [242, 120]]);
      if (slot === "back" || slot === "trayInside" || slot === "frontCard" || slot === "frontCardInside") return exp([[151, 118], [138, 118]]);
      return null;
    case "digipak": {
      const panel: [number, number] = [f.W, f.H];
      const wraps: [number, number][] = [2, 3, 4].map((p) => [p * f.W + 8, f.H]);
      if (slot === "front" || slot === "back") return exp([panel]);
      if (slot === "cover" || slot === "insideCover") return exp(wraps);
      if (slot === "bookletBack") return exp([[120, 120]]);
      return null;
    }
    case "sleeve":
      if (slot === "front") return exp([[f.W, f.H], [f.W * 2, f.H]]);
      if (slot === "back" || slot === "innerSleeve") return exp([[f.W, f.H]]);
      return null;
    case "lp":
    case "gatefold":
      if (slot === "front" || slot === "back" || slot === "innerSleeve") return exp([[f.W, f.H]]);
      if (slot === "cover") return exp([[f.W * 2 + 6, f.H], [f.W * 2, f.H]]);
      if (slot === "insideCover") return exp([[f.W * 2, f.H]]);
      return null;
    case "cassette":
      if (slot === "front") return exp([[TAPE.front, TAPE.cardH]]);
      if (slot === "cover") return { aspects: [0.78, 0.9, 1.05, 1.2, 1.35, 1.5], sizes: [], label: t("size.jcard") };
      return null;
    default: {
      // Keep cases and steelbooks.
      const k = KEEP[f.family === "bluray" ? "bluray" : "dvd"];
      const wrap: [number, number] = [f.W * 2 + k.D, k.coverH];
      if (slot === "cover" || slot === "insideCover") return exp([wrap, [f.W * 2, k.coverH]]);
      if (slot === "front" || slot === "back") return exp([[f.W - 6, k.coverH], [f.W, k.coverH]]);
      if (slot === "bookletBack") return exp([[f.W - 16, k.booklet]]);
      return null;
    }
  }
}

/** A warning text when an image's ratio fits none of the expected ones, else null. */
export function sizeWarning(f: FormatDef, slot: SlotId, w: number, h: number): string | null {
  const e = expectedSize(f, slot);
  if (!e) return null;
  const a = w / h;
  const off = Math.min(...e.aspects.map((x) => Math.abs(a / x - 1)));
  if (off <= 0.07) return null;
  return t("size.warn", { a: a.toFixed(2), size: e.label });
}
