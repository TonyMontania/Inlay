// "Tidy folders": renames an album's scans to the names Inlay recognizes (Front, Back, Disc 1…).
// The ones it does not recognize go to an "Unrecognized" subfolder, untouched. Nothing is deleted.

import type { AlbumSetup } from "./albums";
import type { Family } from "./cases";
import { t } from "./i18n.svelte";

export interface Move {
  from: string;
  to: string;
}

export interface AlbumPlan {
  path: string;
  name: string;
  /** Recognised scans getting a new name. */
  renames: Move[];
  /** Scans set aside in the "Unrecognized" subfolder (its name follows the language; lib.rs skips them all). */
  aside: Move[];
  /** Already named right, or extras that keep their name. */
  kept: number;
  error?: string;
}

const ext = (rel: string) => {
  const m = rel.match(/\.[^./]+$/);
  return m ? m[0].toLowerCase().replace(".jpeg", ".jpg") : "";
};
const base = (rel: string) => rel.split("/").pop() ?? rel;
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * slots: part → file, pages: booklet pages in order, extras: inserts and the like (kept as they are).
 * labels: part → the name to give it ("Front", "Disc 1 Matrix"…).
 */
export function planAlbum(
  path: string,
  name: string,
  files: string[],
  slots: Record<string, string>,
  pages: string[],
  extras: string[],
  labels: Record<string, string>,
  /** Scans named for a part another scan took: they get "(alt)" so they never clash. */
  dupes: { rel: string; slot: string }[] = [],
): AlbumPlan {
  const renames: Move[] = [];
  const aside: Move[] = [];
  const used = new Set<string>();
  let kept = 0;
  const target = (from: string, to: string) => {
    used.add(from);
    if (from === to) kept++;
    else renames.push({ from, to });
  };
  for (const [slot, rel] of Object.entries(slots)) target(rel, `${labels[slot] ?? slot}${ext(rel)}`);
  pages.forEach((rel, i) => target(rel, `Booklet Page ${pad(i + 1)}${ext(rel)}`));
  const alts = new Map<string, number>();
  for (const { rel, slot } of dupes) {
    const label = slot === "booklet" ? "Booklet Extra" : (labels[slot] ?? slot);
    const n = (alts.get(label) ?? 0) + 1;
    alts.set(label, n);
    target(rel, `${label} (alt${n > 1 ? " " + n : ""})${ext(rel)}`);
  }
  for (const rel of extras) {
    used.add(rel);
    kept++;
  }
  for (const rel of files) {
    if (used.has(rel)) continue;
    aside.push({ from: rel, to: `${t("org.folder")}/${base(rel)}` });
  }
  return { path, name, renames, aside, kept };
}

/** Points a saved album setup at the new file names. */
export function remapSetup(s: AlbumSetup, done: [string, string][]): AlbumSetup {
  const map = new Map(done);
  const m = (rel: string) => map.get(rel) ?? rel;
  const out: AlbumSetup = { ...s, assign: {}, pages: {}, extras: {}, edits: {}, known: s.known.map(m) };
  for (const [fam, a] of Object.entries(s.assign)) out.assign[fam as Family] = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, m(v)]));
  for (const [fam, p] of Object.entries(s.pages)) out.pages[fam as Family] = p.map(m);
  for (const [fam, p] of Object.entries(s.extras)) out.extras[fam as Family] = p.map(m);
  for (const [rel, e] of Object.entries(s.edits)) out.edits[m(rel)] = e;
  return out;
}
