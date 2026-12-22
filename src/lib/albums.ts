// Remembers each album's setup (format, which scan goes where, booklet order, options, edits)
// and reads album folders from disk in the desktop app.
import type { CaseOptions, Family, SlotId } from "./cases";
import { diskPaths, withPath, type Edit } from "./files";

export const inTauri = "__TAURI_INTERNALS__" in window;

export interface AlbumSetup {
  v: 1;
  family: Family;
  formatOf: Partial<Record<Family, string>>;
  discs: number;
  opts: CaseOptions;
  /** Per family: slot → image path inside the album folder. */
  assign: Partial<Record<Family, Record<SlotId, string>>>;
  pages: Partial<Record<Family, string[]>>;
  extras: Partial<Record<Family, string[]>>;
  edits: Record<string, Edit>;
  /** Every image path the album had when saved; newer files get recognised automatically. */
  known: string[];
  savedAt: number;
}

const PREFIX = "inlay:album:";

/**
 * Saved data. In the desktop app it lives in files next to the program (portable);
 * in a plain browser, in localStorage. Everything is read once at startup and kept in memory.
 */
let setups: Record<string, AlbumSetup> = {};
let settings: Record<string, string> = {};
/** Files that could not be read at startup: they are left alone instead of written over. */
const locked = new Set<string>();
let writeTimer: ReturnType<typeof setTimeout> | undefined;

export async function initStore() {
  if (!inTauri) {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREFIX)) continue;
      try {
        setups[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)!);
      } catch {
        /* skip broken entries */
      }
    }
    return;
  }
  [setups, settings] = await Promise.all([readStore<typeof setups>("albums"), readStore<typeof settings>("settings")]);
}

async function readStore<T extends object>(name: string): Promise<T> {
  let text: string | null = null;
  try {
    text = await invoke<string | null>("store_read", { name });
    return text ? JSON.parse(text) : ({} as T);
  } catch (e) {
    console.error(`Inlay: could not read ${name}`, e);
    // A damaged file is kept aside, and a new one started; one that cannot be read is not touched.
    if (text === null) locked.add(name);
    else await invoke("store_write", { name: `${name}-damaged`, text }).catch(() => locked.add(name));
    return {} as T;
  }
}

async function writeStore(name: string, value: unknown) {
  if (locked.has(name)) return;
  await invoke("store_write", { name, text: JSON.stringify(value) }).catch((e) => console.error(`Inlay: could not save ${name}`, e));
}

function persistSetups() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    writeTimer = undefined;
    writeStore("albums", setups);
  }, 300);
}

/** Writes pending changes right away (before the window closes). */
export async function flushStore() {
  if (!inTauri || writeTimer === undefined) return;
  clearTimeout(writeTimer);
  writeTimer = undefined;
  await writeStore("albums", setups);
}

export function loadSetup(key: string): AlbumSetup | null {
  const s = setups[key];
  return s?.v === 1 ? upToDate(s) : null;
}

/** Setups saved by older versions, as this one understands them. */
function upToDate(s: AlbumSetup): AlbumSetup {
  const opts = { ...s.opts };
  // Black was the default before clear trays: keep it only if it was picked.
  if (opts.trayColor === "black" && !opts.trayPicked) opts.trayColor = "clear";
  // For a while an obi in two scans had a one-line mode; its position means nothing now.
  if ((opts.obiFold as { two?: boolean } | null)?.two) opts.obiFold = null;
  return { ...s, opts };
}

export function saveSetup(key: string, setup: AlbumSetup) {
  setups[key] = setup;
  if (inTauri) {
    persistSetups();
    return;
  }
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(setup));
  } catch {
    /* browser storage full: the setup stays for this session */
  }
}

export function forgetSetup(key: string) {
  delete setups[key];
  if (inTauri) persistSetups();
  else localStorage.removeItem(PREFIX + key);
}

export function hasSetup(key: string) {
  return key in setups;
}

/** Small settings such as the collection folder. */
export function getSetting(key: string): string {
  return inTauri ? (settings[key] ?? "") : (localStorage.getItem("inlay:" + key) ?? "");
}

export function setSetting(key: string, value: string) {
  if (!inTauri) {
    localStorage.setItem("inlay:" + key, value);
    return;
  }
  settings[key] = value;
  writeStore("settings", settings);
}

// ------------------------------------------------------------ disk access (desktop app)

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function pickFolder(title: string): Promise<string | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open({ directory: true, title });
  return typeof r === "string" ? r : null;
}

export const baseName = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? path;
const join = (dir: string, rel: string) => `${dir.replace(/[\\/]+$/, "")}/${rel}`;

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", bmp: "image/bmp", avif: "image/avif" };

export async function readFile(path: string, rel: string, albumName: string): Promise<File> {
  const buf = await invoke<ArrayBuffer>("read_file", { path });
  const ext = rel.split(".").pop()?.toLowerCase() ?? "";
  const file = new File([buf], rel.split("/").pop() ?? rel, { type: MIME[ext] ?? "application/octet-stream" });
  diskPaths.set(file, path);
  return withPath(file, `${albumName}/${rel}`);
}

/** Last-modified stamps of files on disk (0 = missing). */
export function fileStamps(paths: string[]): Promise<number[]> {
  return invoke<number[]>("file_stamps", { paths });
}

/** Reads every scan in an album folder, a few at a time. */
export async function readAlbum(dir: string, files?: string[]): Promise<File[]> {
  const list = files ?? (await invoke<string[]>("list_images", { dir }));
  const name = baseName(dir);
  const out: File[] = new Array(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await readFile(join(dir, list[i]), list[i], name);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out.filter(Boolean);
}

export interface DiskAlbum {
  path: string;
  name: string;
  files: string[];
}

export function listAlbums(root: string): Promise<DiskAlbum[]> {
  return invoke<DiskAlbum[]>("list_albums", { root });
}

export const albumFile = (a: DiskAlbum, rel: string) => join(a.path, rel);

/** Renames / moves files inside an album folder; returns the moves made ([from, to]). */
export function moveFiles(base: string, moves: [string, string][]): Promise<[string, string][]> {
  return invoke<[string, string][]>("move_files", { base, moves });
}

export async function readStoreJson<T>(name: string): Promise<T | null> {
  if (!inTauri) return null;
  const t = await invoke<string | null>("store_read", { name });
  return t ? (JSON.parse(t) as T) : null;
}

export function writeStoreJson(name: string, value: unknown): Promise<void> {
  return invoke("store_write", { name, text: JSON.stringify(value) });
}
