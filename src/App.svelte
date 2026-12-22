<script lang="ts">
  import { onMount } from "svelte";
  import {
    ALL_FAMILIES,
    FAMILIES,
    FORMATS,
    caseDepth,
    classifyByName,
    classifyByShape,
    defaultOptions,
    formatById,
    expectedSize,
    sizeWarning,
    slotsFor,
    MAX_DISCS,
    type CaseOptions,
    type Family,
    type PlasticColor,
    type SlotId,
  } from "./lib/cases";
  import { bookletHeight, bookletPages } from "./lib/booklet";
  import { applyEdit, filesFromDrop, loadImages, type Edit, type LibItem } from "./lib/files";
  import { listAlbums, moveFiles, readStoreJson, writeStoreJson } from "./lib/albums";
  import Organizer from "./lib/Organizer.svelte";
  import ObiFold from "./lib/ObiFold.svelte";
  import ContextMenu, { type MenuItem } from "./lib/ContextMenu.svelte";
  import PartAdjust from "./lib/PartAdjust.svelte";
  import { tweaked, type Tweak } from "./lib/tweak";
  import { buildDiscShow, buildFlatLay } from "./lib/scenes";
  import { obiAutoFold } from "./lib/parts";
  import logo from "../icon.svg";
  import { count, lang, setLang, t } from "./lib/i18n.svelte";
  import { planAlbum, remapSetup, type AlbumPlan } from "./lib/organize";
  import { baseName, getSetting, setSetting, flushStore, forgetSetup, initStore, inTauri as desktop, loadSetup, pickFolder, readAlbum, readFile, fileStamps, saveSetup, type AlbumSetup } from "./lib/albums";
  import type { Face, Images, Src } from "./lib/models";
  import { saveBytes, savePng } from "./lib/save";
  import { Viewer, type ViewMode, type ViewName } from "./lib/viewer";
  import Guide from "./lib/Guide.svelte";
  import Editor from "./lib/Editor.svelte";
  import Library, { type ShelfAlbum } from "./lib/Library.svelte";

  type Assign = Record<SlotId, string>;
  const perFamily = <T,>(make: () => T): Record<Family, T> => ({ cd: make(), dvd: make(), bluray: make(), vinyl: make(), cassette: make() });

  let family = $state<Family>("cd");
  let formatOf = $state<Record<Family, string>>({ cd: "cd-jewel", dvd: "dvd-keep", bluray: "bd-keep", vinyl: "lp-12", cassette: "tape" });
  let discs = $state(1);
  let library = $state.raw<LibItem[]>([]);
  let assign = $state<Record<Family, Assign>>(perFamily(() => ({})));
  let pageIds = $state<Record<Family, string[]>>(perFamily(() => []));
  let extraIds = $state<Record<Family, string[]>>(perFamily(() => []));
  let cardIndex = $state(0);
  let showAllSlots = $state(false);
  let unusedOnly = $state(false);
  let guideOpen = $state(false);
  let libraryOpen = $state(false);
  let editingId = $state<string | null>(null);

  let opts = $state<CaseOptions>(defaultOptions());
  let mode = $state<ViewMode>("case");
  let modeMenu = $state(false);
  const MODES = $derived<{ id: ViewMode; label: string; key: string; tip: string; off: string }[]>([
    { id: "case", label: t("mode.case"), key: "C", tip: t("mode.case.tip"), off: "" },
    { id: "booklet", label: t("mode.booklet"), key: "B", tip: t("mode.booklet.tip"), off: t("mode.booklet.off") },
    { id: "extras", label: t("mode.extras"), key: "E", tip: t("mode.extras.tip"), off: t("mode.extras.off") },
    { id: "discs", label: t("mode.discs"), key: "D", tip: t("mode.discs.tip"), off: t("mode.needAlbum") },
    { id: "layout", label: t("mode.layout"), key: "T", tip: t("mode.layout.tip"), off: t("mode.needAlbum") },
  ]);
  let open = $state(0);
  let maxOpen = $state(1);
  let spread = $state(0);
  let spreads = $state(0);
  let autoRotate = $state(false);
  let album = $state("");
  /** Where this album's setup is remembered: its folder path (desktop) or folder name. */
  let albumKey = $state("");
  let restoring = false;
  /** Saved album setups are read once at startup. */
  const storeReady = initStore().then(() => setLang(getSetting("lang")));

  function toggleLang() {
    const next = lang() === "es" ? "en" : "es";
    setLang(next);
    setSetting("lang", next);
  }
  let dragging = $state(false);
  let dropSlot = $state<SlotId | null>(null);
  let dropPage = $state<number | null>(null);
  let toast = $state("");
  let busy = $state(false);

  let host: HTMLDivElement;
  // ---- compare two editions side by side: the pinned one follows the main camera.
  let hostB = $state<HTMLDivElement>();
  let compare = $state.raw<{ title: string; input: Parameters<Viewer["setCase"]>[0]; format: string } | null>(null);
  let viewer: Viewer | null = null;
  let folderInput: HTMLInputElement;
  let filesInput: HTMLInputElement;
  let slotInput: HTMLInputElement;
  let pendingSlot: SlotId | null = null;

  const format = $derived(formatById(formatOf[family]));
  const formats = $derived(FORMATS.filter((f) => f.family === family));
  const slots = $derived(slotsFor(format, discs));
  const byId = $derived(new Map(library.map((i) => [i.id, i])));
  const current = $derived(assign[family]);
  const pages = $derived(pageIds[family]);
  const extras = $derived(extraIds[family]);
  const editing = $derived(editingId ? byId.get(editingId) : undefined);
  const editingDisc = $derived.by(() => {
    const slot = editingId ? Object.entries(current).find(([, id]) => id === editingId)?.[0] : undefined;
    return !!slot && /^(disc|matrix)\d*$/.test(slot);
  });
  const editingHint = $derived.by(() => {
    if (!editingId) return "";
    const slot = Object.entries(current).find(([, id]) => id === editingId)?.[0];
    const e = slot ? expectedSize(format, slot) : null;
    return e ? t("ed.expected", { size: e.label }) : "";
  });
  /** An optional back or inside part shows by itself once its front part is used. */
  const partnerOf = (id: string): string | null => {
    const m = id.match(/^matrix(\d+)$/);
    if (m) return `disc${m[1]}`;
    return ({ obiBack: "obi", frontCardInside: "frontCard", bookletBack: "front", slipFront: "slipcover", slipBack: "slipcover", slipSpine: "slipcover" } as Record<string, string>)[id] ?? null;
  };
  const filledSlot = (id: string) => !!current[id] && byId.has(current[id]);
  const visibleSlots = $derived(
    slots.filter((s) => !s.optional || showAllSlots || filledSlot(s.id) || (partnerOf(s.id) !== null && filledSlot(partnerOf(s.id)!))),
  );
  const hiddenCount = $derived(slots.length - visibleSlots.length);
  const GROUPS = $derived([
    { id: "case", label: t("group.case") },
    { id: "disc", label: t("group.disc") },
    { id: "extra", label: t("group.extra") },
  ]);
  const slotGroups = $derived(GROUPS.map((g) => ({ ...g, slots: visibleSlots.filter((s) => s.group === g.id) })));
  /** What each loaded image is used for, shown as a tag on its thumbnail. */
  const usage = $derived.by(() => {
    const m = new Map<string, string>();
    const labels = new Map(slots.map((s) => [s.id, s.label]));
    for (const [slot, id] of Object.entries(current)) m.set(id, labels.get(slot) ?? slot);
    pages.forEach((id, i) => m.set(id, `Booklet ${i + 1}`));
    extras.forEach((id) => m.set(id, "Extra"));
    return m;
  });
  const used = $derived(new Set(usage.keys()));
  const unusedCount = $derived(library.filter((i) => !used.has(i.id)).length);
  const shownLibrary = $derived(unusedOnly ? library.filter((i) => !used.has(i.id)) : library);

  /** Extras grouped into cards: "Insert 1 Front" + "Insert 1 Back" become one two-sided card. */
  const cards = $derived.by(() => {
    const base = (n: string) => n.toLowerCase().replace(/\.[^.]+$/, "").replace(/\b(front|back|frente|dorso)\b/g, "").replace(/\W+/g, " ").trim();
    const items = extras.map((id) => byId.get(id)).filter((i): i is LibItem => !!i);
    const out: LibItem[][] = [];
    for (let i = 0; i < items.length; i++) {
      const next = items[i + 1];
      if (next && base(items[i].name) === base(next.name)) {
        const pair = /\bback\b/i.test(items[i].name) ? [next, items[i]] : [items[i], next];
        out.push(pair);
        i++;
      } else out.push([items[i]]);
    }
    return out;
  });
  const cardFaces = $derived.by((): Face[] => {
    const c = cards[Math.min(cardIndex, cards.length - 1)];
    if (!c) return [];
    return [{ src: c[0].src }, c[1] ? { src: c[1].src } : { color: 0xf4f1ea }];
  });

  const images = $derived.by(() => {
    const img: Images = {};
    for (const [slot, id] of Object.entries(current)) {
      const item = byId.get(id);
      if (!item) continue;
      img[slot] = tweaked(item.src, tweakOf(slot));
    }
    return img;
  });
  const pageFaces = $derived(
    bookletPages(
      family,
      images,
      pages.map((id) => byId.get(id)?.src).filter((s): s is Src => !!s),
      opts.splitSpreads,
    ),
  );

  onMount(() => {
    viewer = new Viewer(host);
    viewer.onOpenChange = (v) => (open = v);
    viewer.onModel = (m) => {
      maxOpen = m;
      // Called from inside the setCase effect: read nothing here, or the effect would depend on it.
      caseBuilt = performance.now();
    };
    viewer.onSpread = (k, n) => {
      spread = k;
      spreads = n;
    };
    if (import.meta.env.DEV)
      (window as unknown as { __inlay: unknown }).__inlay = {
        ingest,
        view,
        get opts() {
          return opts;
        },
        get library() {
          return library;
        },
        get assign() {
          return assign;
        },
        viewer,
        setFormat: (id: string, n?: number) => {
          const f = formatById(id);
          family = f.family;
          setFormat(id);
          if (n) discs = n;
        },
        setMode,
        planFiles: async (files: File[], name: string) => {
          const items = await loadImages(files);
          const fam = familyOf(name, items);
          const r = autoAssign(items, fam, {}, []);
          const relOf = new Map(items.map((it) => [it.id, it.rel]));
          const rel = (id: string) => relOf.get(id)!;
          const slots = Object.fromEntries(Object.entries(r.slots).map(([k, id]) => [k, rel(id)]));
          const placed = new Set([...Object.values(slots), ...r.pages.map(rel), ...r.extras.map(rel)]);
          const dupes = items.filter((it) => !placed.has(it.rel) && classifyByName(it, fam)).map((it) => ({ rel: it.rel, slot: classifyByName(it, fam)! }));
          return { n: items.length, ...planAlbum("", name, items.map((i) => i.rel), slots, r.pages.map(rel), r.extras.map(rel), partNames(formatOf[fam], fam), dupes) };
        },
        sample: async (fam: Family) => {
          family = fam;
          const files = await (await import("./lib/devsample")).sampleFiles(fam);
          await ingest(files, true, "Night City (sample)");
          family = fam;
        },
      };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, select, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
      // Dialogs handle their own keys.
      if (guideOpen || libraryOpen || organizerOpen || editingId || ctx) return;
      if (e.key === "Escape" && theater) {
        toggleTheater();
        return;
      }
      if (shortcut(e.key, e.shiftKey)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      viewer?.dispose();
    };
  });

  /** "Artist - Title (1998) [FLAC]" → artist and title for generated spines. */
  function parseAlbum(name: string) {
    const clean = name.replace(/[[(][^\])]*[\])]/g, " ").replace(/\s+/g, " ").trim();
    const m = clean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: "", title: clean };
  }

  /** Dominant colour of the front art, and a readable text colour on it. */
  const spineColors = $derived.by(() => {
    const src = images.front ?? images.cover;
    if (!src) return { bg: "#1b1b1f", fg: "#f2efe8" };
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(src, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data;
    let r = 0, gr = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      gr += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    [r, gr, b] = [r / n, gr / n, b / n].map((v) => Math.round(v * 0.8));
    const light = 0.299 * r + 0.587 * gr + 0.114 * b > 140;
    return { bg: `rgb(${r},${gr},${b})`, fg: light ? "#141414" : "#f5f2ea" };
  });

  const obiItem = $derived(current.obi ? byId.get(current.obi) : undefined);
  /** Bumped after every rebuild of the case, so the obi adjuster sees the new automatic fold. */
  let caseBuilt = $state(0);
  const obiAuto = $derived.by(() => {
    caseBuilt;
    return images.obi ? (obiAutoFold.get(images.obi) ?? null) : null;
  });

  /** The obi as the case shows it (turned upright, adjusted), for the spine adjuster. */
  const obiPreview = $derived.by(() => {
    const src = images.obi;
    if (!obiItem || !src || src === obiItem.src) return obiItem?.url ?? "";
    return src instanceof HTMLCanvasElement ? src.toDataURL("image/jpeg", 0.85) : obiItem.url;
  });

  const spineLabel = $derived(
    opts.autoSpine && album ? { ...parseAlbum(album), ...spineColors } : null,
  );

  const caseInput = $derived.by(() => {
    const o = { ...opts };
    // A spine set by hand belongs to one obi scan.
    if (o.obiFold?.of !== obiItem?.rel) o.obiFold = null;
    return { format, discs, img: images, pages: pageFaces, opts: o, spineLabel };
  });
  // Rebuild the case whenever the format, artwork or options change.
  $effect(() => viewer?.setCase(caseInput));
  // The "discs" and "layout" views are built only while shown.
  $effect(() => {
    const v = viewer;
    if (!v) return;
    for (const m of ["discs", "layout"] as const) if (m !== mode) v.setScene(m, null);
    if (mode !== "discs" && mode !== "layout") return;
    const first = !v.hasScene(mode);
    v.setScene(mode, mode === "discs" ? buildDiscShow(caseInput) : buildFlatLay(caseInput, cards.map((c) => ({ src: c[0].src }))));
    if (first) v.view("angle");
  });
  $effect(() => viewer?.setBooklet(pageFaces, bookletHeight(family)));
  $effect(() => viewer?.setCard(cardFaces, 120));
  $effect(() => viewer?.setLook(opts.light, opts.backdrop));
  $effect(() => viewer?.setAutoRotate(autoRotate));

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => (toast === msg ? (toast = "") : null), 2800);
  }

  function autoAssign(items: LibItem[], fam: Family, base: Assign, basePages: string[], baseExtras: string[] = []) {
    const next: Assign = { ...base };
    const pg = [...basePages];
    const ex = [...baseExtras];
    const unknown: LibItem[] = [];
    const batch = new Map(items.map((it) => [it.id, it]));
    const fmt = formatById(formatOf[fam]);
    // Two scans named for the same part ("Front" and "Front, Spine"): the one with the right
    // proportions wins, then the bigger one.
    // PNGs in scan folders are usually digital artwork, not scans: a small handicap.
    const misfit = (it: LibItem, slot: SlotId) => {
      const e = expectedSize(fmt, slot);
      const shape = e ? Math.min(...e.aspects.map((x) => Math.abs(Math.log(it.w / it.h / x)))) : 0;
      return shape + (/\.png$/i.test(it.name) ? 0.1 : 0);
    };
    const better = (a: LibItem, b: LibItem, slot: SlotId) => {
      const d = misfit(a, slot) - misfit(b, slot);
      if (Math.abs(d) > 0.02) return d < 0;
      return a.w * a.h > b.w * b.h;
    };
    // 1. Filenames and subfolders.
    for (const it of items) {
      const slot = classifyByName(it, fam);
      if (slot === "booklet") pg.push(it.id);
      else if (slot === "extra") ex.push(it.id);
      else if (slot && !next[slot]) next[slot] = it.id;
      else if (slot && batch.has(next[slot]) && better(it, batch.get(next[slot])!, slot)) next[slot] = it.id;
      else if (!slot) unknown.push(it);
    }
    // 2. Whatever is left, by its shape (scan0001.jpg and the like), in name order.
    const free = (s: SlotId) => !next[s] && !(s === "front" && next.cover && fam !== "cd");
    for (const it of unknown) {
      const slot = classifyByShape(it, fam, free);
      if (slot === "booklet") pg.push(it.id);
      else if (slot === "extra") ex.push(it.id);
      else if (slot) next[slot] = it.id;
    }
    // Keep booklet pages in folder/name order.
    const order = new Map(items.map((it, i) => [it.id, i]));
    const known = pg.filter((id) => !order.has(id));
    const fresh = pg.filter((id) => order.has(id)).sort((x, y) => order.get(x)! - order.get(y)!);
    return { slots: next, pages: [...known, ...fresh], extras: ex };
  }

  /** Highest disc number assigned for a family. */
  function discCount(a: Assign) {
    let n = 0;
    for (const k of Object.keys(a)) {
      const m = k.match(/^disc(\d+)$/);
      if (m) n = Math.max(n, +m[1]);
    }
    return n;
  }

  /** Picks a format and disc count that fit the discs found. */
  function fitDiscs() {
    const n = discCount(assign[family]);
    if (!n) return;
    let f = format;
    if (n > f.discs[1]) {
      const bigger = formats.find((x) => x.discs[1] >= n && x.type !== "digipak");
      if (bigger) f = bigger;
    }
    formatOf[family] = f.id;
    discs = Math.max(f.discs[0], Math.min(n, f.discs[1]));
  }

  // ---- editions: an album folder with one subfolder per release (JP/, EU/, US/…)
  let editions = $state<string[]>([]);
  let edition = $state("");
  let lastIngest = $state.raw<{ files: File[]; folderName: string; key: string } | null>(null);

  /** Subfolders that each hold a whole release (a disc or a cover of their own). */
  function findEditions(items: LibItem[]): string[] {
    const groups = new Map<string, LibItem[]>();
    for (const it of items) {
      const top = it.folders.split("/")[0];
      if (!top) continue;
      if (!groups.has(top)) groups.set(top, []);
      groups.get(top)!.push(it);
    }
    const whole = [...groups].filter(([, list]) =>
      list.filter((it) => {
        const g = classifyByName({ ...it, folders: "" }, "cd");
        return g === "back" || g === "front" || g === "frontCard" || (typeof g === "string" && g.startsWith("disc"));
      }).length >= 2,
    );
    return whole.length >= 2 ? whole.map(([k]) => k).sort() : [];
  }

  function switchEdition(e: string) {
    if (!lastIngest || e === edition) return;
    ingest(lastIngest.files, true, lastIngest.folderName, lastIngest.key, e);
  }

  async function ingest(files: File[], replace: boolean, folderName = "", key = "", wantEdition = "") {
    busy = true;
    try {
      let items = await loadImages(files);
      if (!items.length) {
        flash(t("msg.noImages"));
        return;
      }
      if (replace) saveNow();
      if (replace) {
        lastIngest = { files, folderName, key };
        const eds = findEditions(items);
        editions = eds;
        if (eds.length) {
          const baseKey = key || folderName;
          const remembered = getSetting(`edition:${baseKey}`);
          edition = eds.includes(wantEdition) ? wantEdition : eds.includes(remembered) ? remembered : eds[0];
          setSetting(`edition:${baseKey}`, edition);
          const keepIt = (it: LibItem) => it.folders.split("/")[0] === edition;
          items.filter((it) => !keepIt(it)).forEach((it) => (URL.revokeObjectURL(it.url), URL.revokeObjectURL(it.thumb)));
          // Paths stay relative to the edition folder, so its setup is saved on its own.
          items = items.filter(keepIt).map((it) => ({ ...it, folders: it.folders.split("/").slice(1).join("/") }));
          key = `${baseKey} · ${edition}`;
          folderName = `${folderName} · ${edition}`;
        } else edition = "";
      }
      if (replace) {
        library.forEach((i) => (URL.revokeObjectURL(i.url), URL.revokeObjectURL(i.thumb)));
        library = items;
        const a = perFamily<Assign>(() => ({}));
        const p = perFamily<string[]>(() => []);
        const x = perFamily<string[]>(() => []);
        for (const fam of ALL_FAMILIES) {
          const r = autoAssign(items, fam, {}, []);
          a[fam] = r.slots;
          p[fam] = r.pages;
          x[fam] = r.extras;
        }
        assign = a;
        pageIds = p;
        extraIds = x;
        cardIndex = 0;
        album = folderName;
        albumKey = key || folderName;
        guessFamily(folderName, items);
        await storeReady;
        const saved = albumKey ? loadSetup(albumKey) : null;
        if (saved) await restoreSetup(saved, items);
      } else {
        library = [...library, ...items];
        const r = autoAssign(items, family, assign[family], pageIds[family], extraIds[family]);
        assign[family] = r.slots;
        pageIds[family] = r.pages;
        extraIds[family] = r.extras;
      }
      const wasRestored = replace && restored;
      if (!wasRestored) fitDiscs();
      restored = false;
      const n = Object.keys(assign[family]).length;
      const left = items.filter((i) => !usage.has(i.id)).length;
      flash(
        wasRestored
          ? t("msg.restored", { images: count(items.length, "image") })
          : t("msg.loaded", { images: count(items.length, "image"), parts: count(n, "part"), pages: pageIds[family].length }) +
              (left ? ` · ${t("msg.unknown", { n: left })}` : ""),
      );
    } finally {
      busy = false;
    }
  }

  let restored = false;

  /** Puts back a remembered setup; scans added to the folder since then are recognised as usual. */
  async function restoreSetup(saved: AlbumSetup, items: LibItem[]) {
    restoring = true;
    const byRel = new Map(items.map((i) => [i.rel, i.id]));
    const ids = (rels: string[] | undefined) => (rels ?? []).map((r) => byRel.get(r)).filter((x): x is string => !!x);
    const known = new Set(saved.known);
    const fresh = items.filter((i) => !known.has(i.rel));
    for (const fam of ALL_FAMILIES) {
      const a: Assign = {};
      for (const [slot, rel] of Object.entries(saved.assign[fam] ?? {})) {
        const id = byRel.get(rel);
        if (id) a[slot] = id;
      }
      const r = autoAssign(fresh, fam, a, ids(saved.pages[fam]), ids(saved.extras[fam]));
      assign[fam] = r.slots;
      pageIds[fam] = r.pages;
      extraIds[fam] = r.extras;
    }
    formatOf = { ...formatOf, ...saved.formatOf };
    family = saved.family;
    discs = saved.discs;
    opts = { ...defaultOptions(), ...saved.opts };
    // Re-apply crops and rotations.
    try {
      library = await Promise.all(items.map((it) => (saved.edits[it.rel] ? applyEdit(it, saved.edits[it.rel]) : it)));
      restored = true;
    } finally {
      restoring = false;
    }
  }

  function currentSetup(): AlbumSetup {
    const relOf = new Map(library.map((i) => [i.id, i.rel]));
    const rels = (ids: string[]) => ids.map((id) => relOf.get(id)).filter((x): x is string => !!x);
    const out: AlbumSetup = {
      v: 1,
      family,
      formatOf: { ...formatOf },
      discs,
      opts: { ...opts },
      assign: {},
      pages: {},
      extras: {},
      edits: {},
      known: library.map((i) => i.rel),
      savedAt: Date.now(),
    };
    for (const fam of ALL_FAMILIES) {
      const a: Record<string, string> = {};
      for (const [slot, id] of Object.entries(assign[fam])) {
        const rel = relOf.get(id);
        if (rel) a[slot] = rel;
      }
      out.assign[fam] = a;
      out.pages[fam] = rels(pageIds[fam]);
      out.extras[fam] = rels(extraIds[fam]);
    }
    for (const it of library) if (it.edit) out.edits[it.rel] = it.edit;
    return out;
  }

  // Remember the album's setup a moment after every change.
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    // Track everything that goes into the setup.
    JSON.stringify([assign, pageIds, extraIds, family, formatOf, discs, opts]);
    void library;
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (!albumKey || !library.length || restoring) return;
    saveTimer = setTimeout(saveNow, 500);
  });

  /** Saves a change still waiting for its turn: before the album is replaced, removed or closed. */
  function saveNow() {
    if (saveTimer === undefined) return;
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (albumKey && library.length && !restoring) saveSetup(albumKey, currentSetup());
  }

  async function openShelfAlbum(a: ShelfAlbum) {
    libraryOpen = false;
    if (a.path) await openAlbumPath(a.path, a.files, a.name);
    else if (a.blobs) await ingest([...a.blobs.values()], true, a.name, a.key);
    setMode("case");
  }

  function openEditor(id: string) {
    editingId = id;
  }

  async function applyEditTo(id: string, edit: Edit) {
    editingId = null;
    const item = byId.get(id);
    if (!item) return;
    const next = await applyEdit(item, edit);
    // The first object URL backs item.orig; only thumbnails made for earlier edits can go.
    if (item.edit && item.url !== next.url) URL.revokeObjectURL(item.url);
    library = library.map((i) => (i.id === id ? next : i));
    flash(next.edit ? t("msg.edited", { name: next.name, w: next.w, h: next.h }) : t("msg.unedited", { name: next.name }));
  }

  // ---- scans edited in another program are loaded again
  const stamps = new Map<string, number>();
  let watching = false;

  async function checkChangedFiles() {
    if (!desktop || watching || busy || document.hidden) return;
    const items = library.filter((i) => i.path);
    if (!items.length) return;
    watching = true;
    try {
      const now = await fileStamps(items.map((i) => i.path!));
      const changed: LibItem[] = [];
      items.forEach((it, k) => {
        const before = stamps.get(it.path!);
        stamps.set(it.path!, now[k]);
        if (before !== undefined && now[k] && now[k] !== before) changed.push(it);
      });
      for (const old of changed) {
        const file = await readFile(old.path!, old.rel, album);
        const [fresh] = await loadImages([file]);
        if (!fresh) continue;
        // Same id and path: every part, page and extra that used it shows the new image.
        let next: LibItem = { ...fresh, id: old.id, rel: old.rel, folders: old.folders };
        if (old.edit) next = await applyEdit(next, old.edit);
        library = library.map((i) => (i.id === old.id ? next : i));
        URL.revokeObjectURL(old.url);
        URL.revokeObjectURL(old.thumb);
      }
      if (changed.length) flash(changed.length === 1 ? t("msg.reloaded", { name: changed[0].name }) : t("msg.reloadedN", { images: count(changed.length, "image") }));
    } catch {
      // A file being saved right now: try again on the next round.
    } finally {
      watching = false;
    }
  }

  onMount(() => {
    if (!desktop) return;
    const timer = setInterval(checkChangedFiles, 2500);
    const onFocus = () => checkChangedFiles();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  });

  function forgetAlbum() {
    if (!albumKey) return;
    forgetSetup(albumKey);
    const items = library;
    const a = perFamily<Assign>(() => ({}));
    const p = perFamily<string[]>(() => []);
    const x = perFamily<string[]>(() => []);
    for (const fam of ALL_FAMILIES) {
      const r = autoAssign(items, fam, {}, []);
      a[fam] = r.slots;
      p[fam] = r.pages;
      x[fam] = r.extras;
    }
    assign = a;
    pageIds = p;
    extraIds = x;
    opts = defaultOptions();
    guessFamily(album, items);
    fitDiscs();
    flash(t("msg.forgotten"));
  }

  /** Opens an album folder: native dialog in the desktop app, folder input in a browser. */
  async function openFolder() {
    if (!desktop) {
      folderInput.click();
      return;
    }
    const dir = await pickFolder(t("pick.album"));
    if (dir) await openAlbumPath(dir);
  }

  async function openAlbumPath(dir: string, files?: string[], name?: string) {
    busy = true;
    flash(t("msg.reading"));
    try {
      const list = await readAlbum(dir, files);
      await ingest(list, true, name ?? baseName(dir), dir);
    } catch (err) {
      flash(t("err.readFolder", { e: String(err) }));
    } finally {
      busy = false;
    }
  }

  function familyOf(folder: string, items: { name: string }[]): Family {
    const text = (folder + " " + items.map((i) => i.name).join(" ")).toLowerCase();
    if (/blu-?ray|\bbd\b|bdmv/.test(text)) return "bluray";
    if (/\bdvd\b/.test(text)) return "dvd";
    if (/\b(vinyl|vinilo|lp|12"|7"|gatefold|side ?[ab])\b/.test(text)) return "vinyl";
    if (/\b(cassette|casete|tape|mc|j-?card)\b/.test(text)) return "cassette";
    return "cd";
  }

  function guessFamily(folder: string, items: LibItem[]) {
    family = familyOf(folder, items);
    // "Digipack Exterior …" scans: pick the digipak format.
    if (family === "cd" && items.some((i) => /digipa(c)?k/i.test(i.name)) && !formatOf.cd.includes("digipak")) formatOf.cd = "cd-digipak";
  }

  // ---- "Tidy folders": rename scans to the names the app recognises
  let organizerOpen = $state(false);

  /** Name for every part a family can have, the given format's labels first. */
  function partNames(fmtId: string, fam: Family): Record<string, string> {
    const out: Record<string, string> = {};
    const list = [formatById(fmtId), ...FORMATS.filter((f) => f.family === fam)];
    for (const f of list) for (const sl of slotsFor(f, MAX_DISCS)) out[sl.id] ??= sl.label;
    return out;
  }

  async function planOrganize(dir: string, progress: (text: string) => void): Promise<AlbumPlan[]> {
    const albums = await listAlbums(dir);
    const out: AlbumPlan[] = [];
    for (const [i, a] of albums.entries()) {
      progress(t("msg.readingN", { i: i + 1, n: albums.length, name: a.name }));
      let items: LibItem[] = [];
      try {
        items = await loadImages(await readAlbum(a.path, a.files));
        const saved = loadSetup(a.path);
        const fam = saved?.family ?? familyOf(a.name, items);
        const fmtId = saved?.formatOf?.[fam] ?? formatOf[fam];
        let slots: Record<string, string>, pages: string[], extras: string[];
        if (saved) {
          // Use the parts as the user left them.
          slots = { ...(saved.assign[fam] ?? {}) };
          pages = saved.pages[fam] ?? [];
          extras = saved.extras[fam] ?? [];
        } else {
          const r = autoAssign(items, fam, {}, []);
          const relOf = new Map(items.map((it) => [it.id, it.rel]));
          slots = Object.fromEntries(Object.entries(r.slots).map(([k, id]) => [k, relOf.get(id)!]));
          pages = r.pages.map((id) => relOf.get(id)!);
          extras = r.extras.map((id) => relOf.get(id)!);
        }
        // Scans named for a part that another scan took (a second "Front") keep their name.
        const placed = new Set([...Object.values(slots), ...pages, ...extras]);
        const dupes = items.filter((it) => !placed.has(it.rel) && classifyByName(it, fam)).map((it) => ({ rel: it.rel, slot: classifyByName(it, fam)! }));
        out.push(planAlbum(a.path, a.name, a.files, slots, pages, extras, partNames(fmtId, fam), dupes));
      } catch (e) {
        out.push({ path: a.path, name: a.name, renames: [], aside: [], kept: 0, error: String(e) });
      } finally {
        items.forEach((it) => (URL.revokeObjectURL(it.url), URL.revokeObjectURL(it.thumb)));
      }
    }
    return out;
  }

  type OrganizeLog = { at: number; log: { base: string; done: [string, string][] }[] };

  async function applyOrganize(plans: AlbumPlan[]): Promise<string> {
    const log: OrganizeLog["log"] = [];
    let n = 0;
    for (const p of plans) {
      const moves = [...p.renames, ...p.aside].map((m) => [m.from, m.to] as [string, string]);
      if (!moves.length) continue;
      const done = await moveFiles(p.path, moves);
      n += done.length;
      log.push({ base: p.path, done });
      const saved = loadSetup(p.path);
      if (saved) saveSetup(p.path, remapSetup(saved, done));
    }
    await writeStoreJson("organize-log", { at: Date.now(), log } satisfies OrganizeLog);
    await reopenIfTouched(log.map((l) => l.base));
    return t("org.done", { files: count(n, "file"), folders: count(log.length, "folder") });
  }

  async function undoOrganize(): Promise<string> {
    const last = await readStoreJson<OrganizeLog>("organize-log");
    if (!last?.log.length) return t("org.nothing");
    let n = 0;
    for (const { base, done } of last.log) {
      const back = done.map(([from, to]) => [to, from] as [string, string]);
      const r = await moveFiles(base, back);
      n += r.length;
      const saved = loadSetup(base);
      if (saved) saveSetup(base, remapSetup(saved, r));
    }
    await writeStoreJson("organize-log", { at: Date.now(), log: [] } satisfies OrganizeLog);
    await reopenIfTouched(last.log.map((l) => l.base));
    return t("org.undone", { files: count(n, "file") });
  }

  async function canUndoOrganize() {
    return !!(await readStoreJson<OrganizeLog>("organize-log").catch(() => null))?.log.length;
  }

  /** The open album was renamed: read it again so the app follows the new names. */
  async function reopenIfTouched(bases: string[]) {
    const key = lastIngest?.key;
    if (!key || !desktop) return;
    const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    const k = norm(key);
    if (bases.some((b) => norm(b) === k || norm(b).startsWith(k + "/"))) await openAlbumPath(key, undefined, lastIngest!.folderName);
  }

  function folderOf(f: File) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
    const parts = rel.split("/");
    return parts.length > 1 ? parts[0] : "";
  }

  async function onFolderPicked(e: Event) {
    const files = Array.from((e.target as HTMLInputElement).files ?? []);
    (e.target as HTMLInputElement).value = "";
    if (files.length) await ingest(files, true, folderOf(files[0]));
  }

  async function onFilesPicked(e: Event) {
    const files = Array.from((e.target as HTMLInputElement).files ?? []);
    (e.target as HTMLInputElement).value = "";
    if (files.length) await ingest(files, library.length === 0);
  }

  async function onSlotPicked(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!file || !pendingSlot) return;
    const slot = pendingSlot;
    const [item] = await loadImages([file]);
    if (!item) return;
    library = [...library, item];
    if (slot === "booklet") pageIds[family] = [...pageIds[family], item.id];
    else if (slot === "extra") extraIds[family] = [...extraIds[family], item.id];
    else assign[family][slot] = item.id;
  }

  // ---- drag & drop
  function isFileDrag(e: DragEvent) {
    return Array.from(e.dataTransfer?.types ?? []).includes("Files");
  }

  function onWindowDragOver(e: DragEvent) {
    e.preventDefault();
    if (isFileDrag(e)) dragging = true;
  }

  function onWindowDragLeave(e: DragEvent) {
    if (!e.relatedTarget) dragging = false;
  }

  async function onWindowDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    if (!e.dataTransfer || !isFileDrag(e)) return;
    const firstEntry = e.dataTransfer.items[0]?.webkitGetAsEntry?.();
    const { files, hadFolder } = await filesFromDrop(e.dataTransfer);
    await ingest(files, hadFolder || library.length === 0, hadFolder ? (firstEntry?.name ?? "") : "");
  }

  async function droppedItems(e: DragEvent): Promise<string[]> {
    const id = e.dataTransfer?.getData("text/x-inlay");
    if (id) return [id];
    if (e.dataTransfer && isFileDrag(e)) {
      const { files } = await filesFromDrop(e.dataTransfer);
      const items = await loadImages(files);
      library = [...library, ...items];
      return items.map((i) => i.id);
    }
    return [];
  }

  async function onSlotDrop(e: DragEvent, slot: SlotId) {
    e.preventDefault();
    e.stopPropagation();
    dropSlot = null;
    dragging = false;
    const [id] = await droppedItems(e);
    if (id) assign[family][slot] = id;
  }

  /** Drop on the booklet strip: reorder a page, or insert library items at `at`. */
  async function onPageDrop(e: DragEvent, at: number) {
    e.preventDefault();
    e.stopPropagation();
    dropPage = null;
    dragging = false;
    const list = [...pageIds[family]];
    const from = e.dataTransfer?.getData("text/x-inlay-page");
    if (from) {
      const [moved] = list.splice(+from, 1);
      list.splice(at > +from ? at - 1 : at, 0, moved);
    } else {
      list.splice(at, 0, ...(await droppedItems(e)));
    }
    pageIds[family] = list;
  }

  function startDragItem(e: DragEvent, item: LibItem) {
    e.dataTransfer?.setData("text/x-inlay", item.id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "copyMove";
  }

  function startDragPage(e: DragEvent, index: number) {
    e.dataTransfer?.setData("text/x-inlay-page", String(index));
    e.dataTransfer?.setData("text/x-inlay", pageIds[family][index]);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  }

  function pickForSlot(slot: SlotId) {
    pendingSlot = slot;
    slotInput.click();
  }

  function clearSlot(slot: SlotId) {
    delete assign[family][slot];
  }

  function removePage(i: number) {
    pageIds[family] = pageIds[family].filter((_, k) => k !== i);
  }

  function clearAll() {
    saveNow();
    library.forEach((i) => (URL.revokeObjectURL(i.url), URL.revokeObjectURL(i.thumb)));
    library = [];
    assign = perFamily(() => ({}));
    pageIds = perFamily(() => []);
    extraIds = perFamily(() => []);
    album = "";
    albumKey = "";
    editions = [];
    edition = "";
    lastIngest = null;
    adjustSlot = null;
    cardIndex = 0;
    setMode("case");
  }

  function setFamily(f: Family) {
    family = f;
    if (f === "bluray" && opts.caseColor === "black") opts.caseColor = "blue";
    if (f === "dvd" && opts.caseColor === "blue") opts.caseColor = "black";
    const fmt = formatById(formatOf[f]);
    discs = Math.max(fmt.discs[0], Math.min(discCount(assign[f]) || 1, fmt.discs[1]));
  }

  function setFormat(id: string) {
    formatOf[family] = id;
    const f = formatById(id);
    discs = Math.max(f.discs[0], Math.min(discs, f.discs[1]));
    if (f.type === "digipak") opts.panels = Math.max(opts.panels, discs + 1);
  }

  function setDiscs(n: number) {
    discs = Math.max(format.discs[0], Math.min(n, format.discs[1]));
    if (format.type === "digipak") opts.panels = Math.max(opts.panels, discs + 1);
  }

  function setMode(m: ViewMode) {
    mode = m;
    viewer?.setMode(m);
  }

  function view(v: ViewName) {
    viewer?.view(v);
  }

  /** Steps through the opening stages: lid, then each flip tray / panel. */
  function stepOpen(dir: 1 | -1) {
    const next = dir > 0 ? Math.min(maxOpen, Math.floor(open + 0.01) + 1) : Math.max(0, Math.ceil(open - 0.01) - 1);
    viewer?.setOpen(next, false);
  }

  function closeCase() {
    viewer?.setOpen(0, false);
  }

  function addExtras(ids: string[]) {
    extraIds[family] = [...extraIds[family], ...ids.filter((id) => !extraIds[family].includes(id))];
  }

  // ---- per-part adjustments
  let adjustSlot = $state<SlotId | null>(null);
  const tweakOf = (slot: SlotId): Tweak | undefined => {
    const own = opts.tweaks?.[`${family}:${slot}`];
    return own?.of === byId.get(current[slot])?.rel ? own : undefined;
  };
  function setTweak(slot: SlotId, own: Tweak | null) {
    const all = { ...(opts.tweaks ?? {}) };
    if (own) all[`${family}:${slot}`] = own;
    else delete all[`${family}:${slot}`];
    opts.tweaks = all;
  }
  let lastPointer = { x: 200, y: 200 };

  // ---- right-click menu (the browser's own menu is turned off)
  let ctx = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);

  /** Takes an image out of every part, the booklet and the extras. */
  function detach(id: string) {
    for (const [slot, v] of Object.entries(assign[family])) if (v === id) delete assign[family][slot as SlotId];
    pageIds[family] = pageIds[family].filter((v) => v !== id);
    extraIds[family] = extraIds[family].filter((v) => v !== id);
  }

  function moveTo(id: string, where: SlotId | "booklet" | "extra") {
    detach(id);
    if (where === "booklet") pageIds[family] = [...pageIds[family], id];
    else if (where === "extra") extraIds[family] = [...extraIds[family], id];
    else assign[family][where] = id;
  }

  /** "Move to": every part of this format by section, then the booklet and the extras. */
  function moveMenu(id: string): MenuItem[] {
    const out: MenuItem[] = [];
    for (const g of GROUPS) {
      const list = slots.filter((s) => s.group === g.id);
      if (!list.length) continue;
      out.push({
        label: g.label,
        checked: list.some((s) => current[s.id] === id),
        sub: list.map((s) => ({
          label: current[s.id] && current[s.id] !== id ? t("menu.taken", { part: s.label }) : s.label,
          hint: s.hint,
          checked: current[s.id] === id,
          action: () => moveTo(id, s.id),
        })),
      });
    }
    out.push(
      { sep: true },
      { label: t("menu.bookletEnd"), checked: pages.includes(id), action: () => moveTo(id, "booklet") },
      { label: "Extras", checked: extras.includes(id), action: () => moveTo(id, "extra") },
    );
    return out;
  }

  function itemMenu(e: MouseEvent, item: LibItem) {
    e.preventDefault();
    const tag = usage.get(item.id);
    ctx = {
      x: e.clientX,
      y: e.clientY,
      items: [
        { heading: item.name },
        { label: t("menu.move"), sub: moveMenu(item.id) },
        { label: t("menu.crop"), action: () => openEditor(item.id) },
        { sep: true },
        { label: tag ? t("menu.removeFrom", { part: tag }) : t("menu.unused"), disabled: !tag, action: () => detach(item.id) },
      ],
    };
  }

  function slotMenu(e: MouseEvent, slot: SlotId) {
    e.preventDefault();
    const id = current[slot];
    const item = id ? byId.get(id) : undefined;
    const free = library.filter((i) => !used.has(i.id));
    const pick: MenuItem[] = (free.length ? free : library).map((i) => ({ label: i.name, checked: i.id === id, action: () => moveTo(i.id, slot) }));
    ctx = {
      x: e.clientX,
      y: e.clientY,
      items: item
        ? [
            { heading: `${slots.find((s) => s.id === slot)?.label} · ${item.name}` },
            { label: t("menu.adjust"), checked: adjustSlot === slot, action: () => (adjustSlot = adjustSlot === slot ? null : slot) },
            { label: t("menu.move"), sub: moveMenu(item.id) },
            { label: t("slot.swap"), sub: pick, disabled: !library.length },
            { label: t("menu.pickFile"), action: () => pickForSlot(slot) },
            { label: t("menu.crop"), action: () => openEditor(item.id) },
            { sep: true },
            { label: t("slot.remove"), action: () => clearSlot(slot) },
          ]
        : [
            { heading: slots.find((s) => s.id === slot)?.label ?? "" },
            { label: free.length ? t("menu.useUnused") : t("menu.useLoaded"), sub: pick, disabled: !library.length },
            { label: t("menu.pickFile"), action: () => pickForSlot(slot) },
          ],
    };
  }

  function removeExtra(i: number) {
    extraIds[family] = extraIds[family].filter((_, k) => k !== i);
    cardIndex = Math.min(cardIndex, Math.max(0, cards.length - 2));
  }

  function showCard(i: number) {
    cardIndex = Math.max(0, Math.min(i, cards.length - 1));
    setMode("extras");
  }

  function onOpenSlider(e: Event) {
    open = +(e.target as HTMLInputElement).value;
    viewer?.setOpen(open, true);
  }

  let recProgress = $state<number | null>(null);

  /** Album name, format and whatever else, safe for a file name. */
  const fileName = (...rest: string[]) => [(album || "inlay").replace(/[\\/:*?"<>|]+/g, "_"), ...rest].join("-");
  const why = (err: unknown) => ({ e: err instanceof Error ? err.message : String(err) });

  async function recordVideo() {
    if (!viewer || recProgress !== null) return;
    if (mode !== "case") setMode("case");
    autoRotate = false;
    recProgress = 0;
    try {
      const { blob, ext } = await viewer.recordVideo((p) => (recProgress = p));
      recProgress = null;
      const path = await saveBytes(new Uint8Array(await blob.arrayBuffer()), `${fileName(format.id)}.${ext}`, "Video", blob.type);
      if (path) flash(t("msg.video", { path }));
    } catch (err) {
      flash(t("err.record", why(err)));
    } finally {
      recProgress = null;
    }
  }

  // ---- keyboard shortcuts (listed in the guide)
  let theater = $state(false);

  async function toggleTheater() {
    theater = !theater;
    if (desktop) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFullscreen(theater);
    } else if (theater) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  /** Runs the shortcut for `key`; returns true when it did something. */
  function shortcut(key: string, shift: boolean): boolean {
    const k = key.length === 1 ? key.toLowerCase() : key;
    const views: Record<string, ViewName> = { "1": "angle", "2": "front", "3": "back", "4": "spine", "5": "open" };
    if (views[k]) {
      if (mode !== "case") setMode("case");
      view(views[k]);
      return true;
    }
    switch (k) {
      case " ":
        if (mode === "case") {
          if (shift) stepOpen(-1);
          else if (open >= maxOpen - 0.01) closeCase();
          else stepOpen(1);
        } else if (mode === "extras") viewer?.turnPage(0, spread ? 0 : 1);
        else viewer?.turnPage(shift ? -1 : 1);
        return true;
      case "ArrowRight":
      case "ArrowLeft": {
        const d = k === "ArrowRight" ? 1 : -1;
        if (mode === "case") stepOpen(d);
        else if (mode === "extras") showCard(cardIndex + d);
        else viewer?.turnPage(d);
        return true;
      }
      case "Home":
        if (mode === "case") closeCase();
        else viewer?.turnPage(0, 0);
        return true;
      case "End":
        if (mode === "case") viewer?.setOpen(maxOpen, false);
        else viewer?.turnPage(0, spreads);
        return true;
      case "c":
        setMode("case");
        return true;
      case "b":
        if (pageFaces.length) setMode("booklet");
        return true;
      case "e":
        if (cards.length) setMode("extras");
        return true;
      case "d":
        if (library.length) setMode("discs");
        return true;
      case "t":
        if (library.length) setMode("layout");
        return true;
      case "r":
        autoRotate = !autoRotate;
        return true;
      case "f":
        toggleTheater();
        return true;
      case "p":
        capture();
        return true;
      case "v":
        recordVideo();
        return true;
      case "m":
        exportModel();
        return true;
      case "i":
        exportPrint();
        return true;
      case "k":
        toggleCompare();
        return true;
      case "g":
      case "?":
        guideOpen = true;
        return true;
      case "l":
        libraryOpen = true;
        return true;
      case "o":
        openFolder();
        return true;
    }
    return false;
  }

  function toggleCompare() {
    if (compare) {
      compare = null;
      flash(t("cmp.closed"));
      return;
    }
    if (!library.length) return;
    compare = {
      title: album || t("cmp.edition"),
      format: format.label,
      input: { format, discs, img: { ...images }, pages: pageFaces, opts: { ...opts }, spineLabel },
    };
    flash(t("cmp.pinned"));
  }

  $effect(() => {
    if (!compare || !hostB || !viewer) return;
    const b = new Viewer(hostB);
    b.setCase(compare.input);
    b.setLook(compare.input.opts.light, compare.input.opts.backdrop);
    b.follow(viewer);
    return () => b.dispose();
  });

  async function exportPrint() {
    try {
      flash(t("msg.printing"));
      const { printPieces, buildPrintPdf } = await import("./lib/printpdf");
      const labels = Object.fromEntries(slots.map((s) => [s.id, s.label]));
      const bookletSrcs = pages.map((id) => byId.get(id)?.src).filter((x): x is Src => !!x);
      const pieces = printPieces(format, images, labels, bookletSrcs, bookletHeight(family), caseDepth(format, discs, opts.panels));
      if (!pieces.length) {
        flash(t("msg.noPrint"));
        return;
      }
      const pdf = await buildPrintPdf(pieces, album || "Inlay");
      const path = await saveBytes(pdf, `${fileName(t("file.print"))}.pdf`, "PDF", "application/pdf");
      if (path) flash(t("msg.printed", { parts: count(pieces.length, "part"), path }));
    } catch (err) {
      flash(t("err.pdf", why(err)));
    }
  }

  /** File name for a picture or model of the current view. */
  const viewFile = () => fileName(format.id, ...(mode === "case" ? [] : [mode]));

  async function exportModel() {
    if (!viewer) return;
    try {
      flash(t("msg.exporting"));
      const bytes = await viewer.exportGlb();
      const path = await saveBytes(bytes, `${viewFile()}.glb`, t("file.model"), "model/gltf-binary");
      if (path) flash(t("msg.model", { path }));
    } catch (err) {
      flash(t("err.export", why(err)));
    }
  }

  async function capture() {
    if (!viewer) return;
    try {
      const path = await savePng(await viewer.screenshot(2), `${viewFile()}.png`);
      if (path) flash(t("msg.captured", { path }));
    } catch (err) {
      flash(t("err.save", why(err)));
    }
  }

  const spreadLabel = $derived(spread === 0 ? t("spread.cover") : spread >= spreads ? t("spread.back") : t("spread.pages", { a: spread * 2, b: spread * 2 + 1 }));

  // ---- retro window chrome and display
  async function win(action: "min" | "max" | "close") {
    if (!desktop) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    if (action === "min") await w.minimize();
    else if (action === "max") await w.toggleMaximize();
    else {
      saveNow();
      await flushStore();
      await w.close();
    }
  }

  const filled = $derived(slots.filter((s) => current[s.id] && byId.has(current[s.id])).length);
  const openState = $derived.by(() => {
    if (open < 0.01) return t("state.closed");
    const last = open > maxOpen - 0.5;
    if (family === "vinyl") {
      if (open < 1.5 && format.type === "gatefold") return t("state.open");
      return last ? t("state.sideB") : t("state.sideA");
    }
    if (family === "cassette") return last ? t("state.tapeOut") : t("state.open");
    if (last && maxOpen > 1) return t("state.discsOut");
    return open < 1.5 ? t("state.open") : t("state.disc", { n: Math.round(open), total: Math.max(1, maxOpen - 1) });
  });
  const vfdTop = $derived((album || (library.length ? t("vfd.untitled") : t("vfd.insert"))).toUpperCase());
  const vfdBottom = $derived(
    (toast ||
      (mode === "booklet"
        ? `BOOKLET  ${spreadLabel}  ${spread}/${spreads}`
        : mode === "extras"
          ? `EXTRA ${cardIndex + 1}/${cards.length} · ${spread ? t("vfd.back") : t("vfd.front")}`
        : `${format.label} · ${count(discs, "disc")} · ${openState}`)
    ).toUpperCase(),
  );

  const trayColors: PlasticColor[] = ["black", "clear", "white", "smoke"];
  const caseColors: PlasticColor[] = ["black", "clear", "blue", "white", "smoke"];
  const hasTray = $derived(format.family === "cd" && format.type !== "sleeve");
  const isKeep = $derived(["keep", "keepslim", "keepmulti"].includes(format.type));
</script>

<svelte:window
  ondragover={onWindowDragOver}
  ondragleave={onWindowDragLeave}
  ondrop={onWindowDrop}
  onpointerdown={(e) => {
    if (modeMenu && !(e.target as Element).closest?.(".modemenu")) modeMenu = false;
    lastPointer = { x: e.clientX, y: e.clientY };
    if (ctx && !(e.target as Element).closest?.(".cmenu")) ctx = null;
  }}
  oncontextmenu={(e) => {
    // No browser menu ("Save image as…") except where text is typed.
    const t = e.target as HTMLElement;
    if (!t.closest?.("input, textarea, [contenteditable]")) e.preventDefault();
  }}
  onblur={() => (ctx = null)}
  onresize={() => (ctx = null)}
  onkeydowncapture={(e) => {
    if ((modeMenu || ctx) && e.key === "Escape") {
      modeMenu = false;
      ctx = null;
      e.stopPropagation();
    }
  }}
/>

<div class="app" class:theater>
  <div class="titlebar" data-tauri-drag-region ondblclick={() => win("max")} role="presentation">
    <img class="ticon" src={logo} alt="" draggable="false" />
    <span class="ttitle" data-tauri-drag-region>Inlay — {album || t("win.title")}</span>
    <div class="tbtns">
      <button class="lang" title={t("win.lang")} onclick={toggleLang}>{lang().toUpperCase()}</button>
      <button title={t("win.min")} onclick={() => win("min")}><i class="g-min"></i></button>
      <button title={t("win.max")} onclick={() => win("max")}><i class="g-max"></i></button>
      <button title={t("win.close")} onclick={() => win("close")}><i class="g-close">×</i></button>
    </div>
  </div>

  <div class="body">
    <aside class="side">
      <div class="badge">
        <img class="logo" src={logo} alt="" draggable="false" />
        <div>
          <strong>INLAY</strong>
          <small>CASE VIEWER · MODEL 98</small>
        </div>
        <div class="screws"><i></i><i></i></div>
      </div>

      <div class="tabs">
        {#each FAMILIES as f}
          <button class:on={family === f.id} onclick={() => setFamily(f.id)}>{f.label}</button>
        {/each}
      </div>
      <div class="tabpanel">
        <div class="format">
          <select value={format.id} onchange={(e) => setFormat((e.target as HTMLSelectElement).value)}>
            {#each formats as f}<option value={f.id}>{f.label}</option>{/each}
          </select>
          {#if format.discs[1] > format.discs[0]}
            <div class="stepper" title={t("side.discs")}>
              <button onclick={() => setDiscs(discs - 1)} disabled={discs <= format.discs[0]}>−</button>
              <span>{discs}</span>
              <button onclick={() => setDiscs(discs + 1)} disabled={discs >= format.discs[1]}>+</button>
            </div>
          {/if}
        </div>
        <div class="load">
          <button class="primary" onclick={openFolder} disabled={busy}>{t("side.open")}</button>
          <button onclick={() => filesInput.click()} disabled={busy}>{t("side.images")}</button>
          {#if library.length}
            <button class="eject" title={t("side.eject")} onclick={clearAll}>⏏</button>
          {/if}
        </div>
        <button class="shelfkey" onclick={() => (libraryOpen = true)} disabled={busy}>{t("side.library")}</button>
        <button class="shelfkey" onclick={() => (organizerOpen = true)} disabled={busy || !desktop} title={desktop ? t("side.organize.tip") : t("side.desktopOnly")}>{t("side.organize")}</button>
        {#if editions.length}
          <label class="edition" title={t("side.edition.tip")}>
            {t("side.edition")}
            <select value={edition} onchange={(e) => switchEdition((e.target as HTMLSelectElement).value)} disabled={busy}>
              {#each editions as ed}<option value={ed}>{ed}</option>{/each}
            </select>
          </label>
        {/if}
      </div>
      <input bind:this={folderInput} type="file" webkitdirectory multiple hidden onchange={onFolderPicked} />
      <input bind:this={filesInput} type="file" accept="image/*" multiple hidden onchange={onFilesPicked} />
      <input bind:this={slotInput} type="file" accept="image/*" hidden onchange={onSlotPicked} />

      <div class="scroll">
        {#each slotGroups as group (group.id)}
          {#if group.slots.length}
            <fieldset>
              <legend>{group.label}</legend>
              <ul class="slots">
                {#each group.slots as slot (slot.id)}
                  {@const item = current[slot.id] ? byId.get(current[slot.id]) : undefined}
                  {@const warn = item ? sizeWarning(format, slot.id, item.w, item.h) : null}
                  <li
                    class:filled={!!item}
                    class:warn={!!warn}
                    class:over={dropSlot === slot.id}
                    ondragover={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      dropSlot = slot.id;
                    }}
                    ondragleave={() => (dropSlot = null)}
                    ondrop={(e) => onSlotDrop(e, slot.id)}
                    oncontextmenu={(e) => slotMenu(e, slot.id)}
                  >
                    <span class="led" class:on={!!item}></span>
                    <button class="thumb" onclick={() => pickForSlot(slot.id)} title={t("slot.pick")}>
                      {#if item}<img src={item.thumb || item.url} loading="lazy" decoding="async" alt="" />{:else}<span>+</span>{/if}
                    </button>
                    <div class="meta">
                      <strong>{slot.label}{#if item && tweakOf(slot.id)}<span class="tweakmark" title={t("slot.tweaked")}>⚙</span>{/if}{#if warn}<span class="warnmark" title={warn}>⚠</span>{/if}</strong>
                      <small title={warn ?? item?.name ?? slot.hint}>{warn && item ? t("slot.oddSize", { name: item.name }) : item ? item.name : slot.hint}</small>
                    </div>
                    {#if item}
                      <button class="x edit" class:on={adjustSlot === slot.id} title={t("slot.adjust")} onclick={() => (adjustSlot = adjustSlot === slot.id ? null : slot.id)}>⚙</button>
                      <button class="x edit" title={t("slot.crop")} onclick={() => openEditor(item.id)}>✂</button>
                      <button class="x" title={t("slot.remove")} onclick={() => clearSlot(slot.id)}>×</button>
                    {/if}
                  </li>
                  {#if item && adjustSlot === slot.id}
                    <li class="adjust-row">
                      <PartAdjust
                        value={tweakOf(slot.id)}
                        of={item.rel}
                        onchange={(own) => setTweak(slot.id, own)}
                        oncrop={() => openEditor(item.id)}
                        onswap={() => {
                          const pick = library.map((i) => ({ label: i.name, checked: i.id === item.id, action: () => moveTo(i.id, slot.id) }));
                          ctx = { x: lastPointer.x, y: lastPointer.y, items: [{ heading: t("slot.swap") }, ...pick] };
                        }}
                        onclear={() => {
                          clearSlot(slot.id);
                          adjustSlot = null;
                        }}
                      />
                    </li>
                  {/if}
                  {#if slot.id === "obi" && obiItem && opts.showObi}
                    <li class="obifold-row">
                      <ObiFold
                        url={obiPreview}
                        at={opts.obiFold?.of === obiItem.rel ? opts.obiFold.at : null}
                        auto={obiAuto}
                        flip={opts.obiFlip}
                        onchange={(at) => (opts.obiFold = at ? { of: obiItem!.rel, at } : null)}
                      />
                    </li>
                  {/if}
                {/each}
              </ul>
            </fieldset>
          {/if}
        {/each}
        {#if hiddenCount || showAllSlots}
          <button class="more" onclick={() => (showAllSlots = !showAllSlots)}>
            {showAllSlots ? t("slot.hide") : t("slot.more", { n: hiddenCount })}
          </button>
        {/if}

        <fieldset>
          <legend>Booklet · {count(pages.length, "image")}</legend>
          <p class="tip">{t("booklet.tip")}</p>
          <div
            class="pages"
            class:over={dropPage === pages.length}
            role="list"
            ondragover={(e) => {
              e.preventDefault();
              e.stopPropagation();
              dropPage = pages.length;
            }}
            ondragleave={() => (dropPage = null)}
            ondrop={(e) => onPageDrop(e, pages.length)}
          >
            {#each pages as id, i (id + ":" + i)}
              {@const item = byId.get(id)}
              <div
                class="page"
                class:over={dropPage === i}
                role="listitem"
                draggable="true"
                ondragstart={(e) => startDragPage(e, i)}
                ondragover={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  dropPage = i;
                }}
                ondrop={(e) => onPageDrop(e, i)}
                title={item?.name}
              >
                {#if item}<img src={item.thumb || item.url} loading="lazy" decoding="async" alt="" draggable="false" />{/if}
                <span>{i + 1}</span>
                <button class="x" title={t("booklet.remove")} onclick={() => removePage(i)}>×</button>
              </div>
            {/each}
            <button class="page add" onclick={() => pickForSlot("booklet")} title={t("booklet.add")}>+</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Extras · {cards.length}</legend>
          <p class="tip">{t("extras.tip")}</p>
          <div
            class="pages"
            role="list"
            ondragover={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            ondrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              dragging = false;
              addExtras(await droppedItems(e));
            }}
          >
            {#each extras as id, i (id + ":" + i)}
              {@const item = byId.get(id)}
              <div class="page" role="listitem" title={item?.name}>
                {#if item}<button class="pagebtn" onclick={() => showCard(cards.findIndex((c) => c.some((x) => x.id === id)))}><img src={item.thumb || item.url} loading="lazy" decoding="async" alt="" draggable="false" /></button>{/if}
                <button class="x" title={t("extras.remove")} onclick={() => removeExtra(i)}>×</button>
              </div>
            {/each}
            <button class="page add" onclick={() => pickForSlot("extra")} title={t("extras.add")}>+</button>
          </div>
        </fieldset>

        {#if library.length}
          <fieldset>
            <legend>{t("lib.title")} · {library.length}</legend>
            <div class="libhead">
              {#if unusedCount}
                <span class="warn"><span class="led red"></span>{t("lib.unknown", { n: unusedCount })}</span>
              {:else}
                <span class="ok"><span class="led on"></span>{t("lib.allUsed")}</span>
              {/if}
              <label class="check"><input type="checkbox" bind:checked={unusedOnly} /> {t("lib.onlyUnused")}</label>
            </div>
            <div class="lib">
              {#each shownLibrary as item (item.id)}
                {@const tag = usage.get(item.id)}
                <div role="listitem" class="libitem" class:used={!!tag} class:unused={!tag} draggable="true" ondragstart={(e) => startDragItem(e, item)} oncontextmenu={(e) => itemMenu(e, item)} title={`${item.name}\n${item.w}×${item.h}${tag ? "\n→ " + tag : "\n" + t("lib.unused")}`}>
                  <div class="libimg" role="presentation" ondblclick={() => openEditor(item.id)}>
                    <img src={item.thumb || item.url} loading="lazy" decoding="async" alt="" draggable="false" />
                    <button class="libedit" title={t("slot.crop")} onclick={() => openEditor(item.id)}>✂</button>
                    {#if item.edit}<span class="edited" title={t("lib.edited")}>✎</span>{/if}
                    <span class="tag" class:none={!tag}>{tag ?? "?"}</span>
                  </div>
                  <span class="libname">{item.name}</span>
                </div>
              {/each}
            </div>
          </fieldset>
        {/if}

        <fieldset>
          <legend>{t("opt.title")}</legend>
          <div class="opts">
            {#if hasTray}
              <label>
                {t("opt.tray")}
                <select bind:value={opts.trayColor} onchange={() => (opts.trayPicked = true)}>
                  {#each trayColors as c}<option value={c}>{t(`color.${c}`)}</option>{/each}
                </select>
              </label>
            {/if}
            {#if format.type === "jewel" || format.type === "fatbox"}
              <label>
                {t("opt.backSpines")}
                <select bind:value={opts.backSpines}>
                  <option value="auto">{t("opt.auto")}</option>
                  <option value="yes">{t("opt.yes")}</option>
                  <option value="no">{t("opt.no")}</option>
                </select>
              </label>
            {/if}
            {#if format.type === "digipak"}
              <label>
                {t("opt.panels")}
                <select value={opts.panels} onchange={(e) => (opts.panels = Math.max(+(e.target as HTMLSelectElement).value, discs + 1))}>
                  {#each [2, 3, 4] as n}<option value={n} disabled={n < discs + 1}>{t("opt.nPanels", { n })}</option>{/each}
                </select>
              </label>
            {/if}
            {#if isKeep}
              <label>
                {t("opt.case")}
                <select bind:value={opts.caseColor}>
                  {#each caseColors as c}<option value={c}>{t(`color.${c}`)}</option>{/each}
                </select>
              </label>
            {/if}
            <label>
              {t("opt.light")}
              <select bind:value={opts.light}>
                {#each ["studio", "window", "showcase", "night"] as const as v}<option value={v}>{t(`opt.light.${v}`)}</option>{/each}
              </select>
            </label>
            <label>
              {t("opt.backdrop")}
              <select bind:value={opts.backdrop}>
                {#each ["screen", "wood", "fabric", "light", "dark"] as const as v}<option value={v}>{t(`opt.backdrop.${v}`)}</option>{/each}
              </select>
            </label>
            <label>
              <span class="row">{t("opt.spineAdjust")} <em>{opts.spineAdjust > 0 ? "+" : ""}{opts.spineAdjust.toFixed(1)} mm</em></span>
              <input type="range" min="-8" max="8" step="0.5" bind:value={opts.spineAdjust} ondblclick={() => (opts.spineAdjust = 0)} />
            </label>
            <label class="check"><input type="checkbox" bind:checked={opts.showDisc} /> {t("opt.showDisc")}</label>
            <label class="check"><input type="checkbox" bind:checked={opts.showSlipcover} /> {t("opt.showSlip")}</label>
            <label class="check"><input type="checkbox" bind:checked={opts.showObi} /> {t("opt.showObi")}</label>
            <label class="check"><input type="checkbox" bind:checked={opts.obiFlip} /> {t("opt.obiFlip")}</label>
            <label class="check"><input type="checkbox" bind:checked={opts.splitSpreads} /> {t("opt.split")}</label>
            <label class="check" title={t("opt.autoSpine.tip")}><input type="checkbox" bind:checked={opts.autoSpine} /> {t("opt.autoSpine")}</label>
            {#if albumKey && library.length}
              <p class="tip saved"><span class="led on"></span>{t("opt.saved")}</p>
              <button onclick={forgetAlbum}>{t("opt.forget")}</button>
            {/if}
          </div>
        </fieldset>
      </div>
    </aside>

    <main class="stage">
      <div class="deck">
        <div class="vfd" class:alert={!!toast}>
          <div class="vfd-top"><span class="marquee" class:run={vfdTop.length > 34}>{vfdTop}</span></div>
          <div class="vfd-bottom">{vfdBottom}</div>
          <div class="vfd-meter" title={t("vfd.partsTip")}>
            <small>{t("vfd.parts")}</small>
            <div class="bars">
              {#each { length: slots.length }, i}<i class:on={i < filled}></i>{/each}
            </div>
            <b>{String(filled).padStart(2, "0")}/{String(slots.length).padStart(2, "0")}</b>
          </div>
        </div>
        <div class="modemenu" class:open={modeMenu}>
          <button class="modecur" onclick={() => (modeMenu = !modeMenu)} aria-haspopup="menu" aria-expanded={modeMenu} title={t("mode.switch")}>
            <span class="led on"></span><span class="mname">{MODES.find((m) => m.id === mode)?.label}</span><span class="caret">▾</span>
          </button>
          {#if modeMenu}
            <div class="modelist" role="menu">
              {#each MODES as m (m.id)}
                {@const ok = m.id === "case" || (m.id === "booklet" ? !!pageFaces.length : m.id === "extras" ? !!cards.length : !!library.length)}
                <button role="menuitem" class:on={mode === m.id} disabled={!ok} title={ok ? m.tip : m.off} onclick={() => ((modeMenu = false), setMode(m.id))}>
                  <span class="led" class:on={mode === m.id}></span>{m.label}<kbd>{m.key}</kbd>
                </button>
              {/each}
            </div>
          {/if}
        </div>
        <button class="guidekey" onclick={() => (guideOpen = true)} title={t("guide.key.tip")}><b>?</b>{t("guide.key")}</button>
      </div>

      <div class="screen" class:split={!!compare}>
        <div class="canvas" bind:this={host}></div>
        {#if compare}
          <div class="canvas b" bind:this={hostB}></div>
          <span class="ctag a">{album || "—"}<small>{format.label}</small></span>
          <span class="ctag bt">{compare.title}<small>{compare.format}</small></span>
          <button class="cclose" onclick={toggleCompare} title={t("cmp.close.tip")}>{t("cmp.close")}</button>
        {/if}
        {#if !library.length}
          <div class="empty">
            <p><strong>NO DISC</strong></p>
            <p>{t("empty.drag")}</p>
          </div>
        {/if}
      </div>

      <div class="transport">
        {#if mode === "case"}
          <div class="group">
            <button onclick={() => view("angle")} title={t("view.angle")}>3/4</button>
            <button onclick={() => view("front")} title={t("view.front.tip")}>{t("view.front")}</button>
            <button onclick={() => view("back")} title={t("view.back.tip")}>{t("view.back")}</button>
            <button onclick={() => view("spine")} title={t("view.spine.tip")}>{t("view.spine")}</button>
          </div>
          <div class="group fader">
            <button class="big" onclick={() => stepOpen(-1)} disabled={open < 0.01} title={t("play.back")}>◀</button>
            <button class="big" onclick={() => stepOpen(1)} disabled={open >= maxOpen - 0.01} title={t("play.next")}>{open < 0.01 ? t("play.open") : "▶"}</button>
            <button class="big" onclick={closeCase} disabled={open < 0.01} title={t("play.close")}>■</button>
            <span class="stage-no">{Math.round(open)}/{maxOpen}</span>
            <input type="range" min="0" max={maxOpen} step="0.01" value={open} oninput={onOpenSlider} />
          </div>
        {:else if mode === "discs" || mode === "layout"}
          <div class="group">
            <button onclick={() => viewer?.view("angle")} title={mode === "layout" ? t("view.tilt.tip") : t("view.angle")}>{mode === "layout" ? t("view.tilt") : "3/4"}</button>
            <button onclick={() => viewer?.view("front")} title={mode === "layout" ? t("view.top.tip") : t("view.front.tip")}>{mode === "layout" ? t("view.top") : t("view.front")}</button>
          </div>
        {:else if mode === "extras"}
          <div class="group fader">
            <button class="big" onclick={() => showCard(cardIndex - 1)} disabled={cardIndex <= 0} title={t("play.prevExtra")}>◀◀</button>
            <button class="big" onclick={() => viewer?.turnPage(0, spread ? 0 : 1)} title={t("play.flip.tip")}>{t("play.flip")}</button>
            <button class="big" onclick={() => showCard(cardIndex + 1)} disabled={cardIndex >= cards.length - 1} title={t("play.nextExtra")}>▶▶</button>
          </div>
        {:else}
          <div class="group fader">
            <button class="big" onclick={() => viewer?.turnPage(0, 0)} disabled={spread <= 0} title={t("spread.cover")}>⏮</button>
            <button class="big" onclick={() => viewer?.turnPage(-1)} disabled={spread <= 0} title={t("play.prev")}>◀◀</button>
            <button class="big" onclick={() => viewer?.turnPage(1)} disabled={spread >= spreads} title={t("play.nextPage")}>▶▶</button>
            <button class="big" onclick={() => viewer?.turnPage(0, spreads)} disabled={spread >= spreads} title={t("spread.back")}>⏭</button>
            <input type="range" min="0" max={spreads} step="1" value={spread} oninput={(e) => viewer?.turnPage(0, +(e.target as HTMLInputElement).value)} />
          </div>
        {/if}
        <div class="group">
          <button class:on={autoRotate} onclick={() => (autoRotate = !autoRotate)} title={t("play.spin.tip")}><span class="led" class:on={autoRotate}></span>{t("play.spin")}</button>
          <button class="primary" onclick={capture} disabled={recProgress !== null}>{t("play.capture")}</button>
          <button onclick={toggleCompare} disabled={!library.length && !compare} class:live={!!compare} title={t("play.compare.tip")}>⇆</button>
          <button onclick={exportPrint} disabled={!library.length} title={t("play.pdf.tip")}>PDF</button>
          <button onclick={exportModel} disabled={recProgress !== null || !library.length} title={t("play.3d.tip")}>3D</button>
          <button class="rec" class:live={recProgress !== null} onclick={recordVideo} disabled={recProgress !== null || !library.length} title={t("play.video.tip")}>
            <span class="led" class:red={recProgress !== null}></span>{recProgress !== null ? `REC ${Math.round(recProgress * 100)}%` : "VIDEO"}
          </button>
        </div>
      </div>
    </main>
  </div>

  {#if ctx}
    <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
  {/if}

  {#if editing}
    {#key editing.id}<Editor item={editing} hint={editingHint} disc={editingDisc} onapply={(e) => applyEditTo(editing.id, e)} onclose={() => (editingId = null)} />{/key}
  {/if}

  {#if organizerOpen}
    <Organizer
      start={desktop && lastIngest?.key ? lastIngest.key : ""}
      plan={planOrganize}
      apply={applyOrganize}
      undo={undoOrganize}
      canUndo={canUndoOrganize}
      onclose={() => (organizerOpen = false)}
    />
  {/if}

  {#if libraryOpen}
    <Library onopen={openShelfAlbum} onclose={() => (libraryOpen = false)} />
  {/if}

  {#if guideOpen}
    <Guide {format} {discs} slots={slotsFor(format, discs)} onclose={() => (guideOpen = false)} />
  {/if}

  {#if dragging}
    <div class="dropzone"><div>{t("drop.here")}</div></div>
  {/if}
</div>
