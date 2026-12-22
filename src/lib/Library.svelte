<script lang="ts" module>
  /** Thumbnails made this session, by file path. */
  const thumbs = new Map<string, string>();
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { albumFile, baseName, getSetting, hasSetup, inTauri, loadSetup, setSetting, listAlbums, pickFolder, readFile, type AlbumSetup, type DiskAlbum } from "./albums";
  import { isImage, renderEdit, withPath } from "./files";
  import { count, t } from "./i18n.svelte";
  import Rich from "./Rich.svelte";
  import { tweaked } from "./tweak";
  import Shelf3D, { type ShelfArt } from "./Shelf3D.svelte";

  export interface ShelfAlbum {
    name: string;
    /** Where its setup is remembered (folder path or name). */
    key: string;
    path?: string;
    files: string[];
    /** Browser only: the files themselves. */
    blobs?: Map<string, File>;
  }

  let { onopen, onclose }: { onopen: (a: ShelfAlbum) => void; onclose: () => void } = $props();

  const ROOT_KEY = "libraryRoot";
  let root = $state(getSetting(ROOT_KEY));
  let albums = $state<ShelfAlbum[]>([]);
  let loading = $state(false);
  let query = $state("");
  let error = $state("");
  let covers = $state<Record<string, string>>({});
  let rootInput: HTMLInputElement;
  let view3d = $state(getSetting("libraryView") === "3d");
  $effect(() => setSetting("libraryView", view3d ? "3d" : "grid"));

  const shown = $derived(
    query.trim() ? albums.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase())) : albums,
  );

  /** The scan most likely to be the front cover. */
  function pickCover(files: string[]): string | undefined {
    const score = (f: string) => {
      const n = f.toLowerCase();
      const name = n.split("/").pop() ?? n;
      let s = 0;
      if (/\b(front|cover|folder|portada|frente|outside)\b/.test(name)) s += 10;
      // "Front, Spine" / "Front Card": the card behind the lid, a fine cover.
      if (/\bfront\b/.test(name) && /\b(spine|card)\b/.test(name)) s += 3;
      if (/\b(back|inside|inner|disc|cd\d|matrix|obi|tray|sticker)\b/.test(name)) s -= 8;
      if (/\bbooklet\b/.test(name)) s -= 2;
      if (/\b(case|box|display|photo|package)\b/.test(name)) s -= 6;
      s -= n.split("/").length; // prefer files at the top of the album folder
      return s;
    };
    return [...files].sort((a, b) => score(b) - score(a))[0];
  }

  function canvasThumb(src: HTMLCanvasElement): string {
    const c = document.createElement("canvas");
    c.width = 220;
    c.height = Math.round((220 * src.height) / src.width);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "medium";
    g.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  }

  async function makeThumb(file: File): Promise<string> {
    // A wrap scan (back · spine · front) shows its right part, the front.
    const full = await createImageBitmap(file);
    const wide = full.width / full.height > 1.3;
    const sx = wide ? full.width - full.height : 0;
    const sw = wide ? full.height : full.width;
    const c = document.createElement("canvas");
    c.width = 220;
    c.height = Math.round((220 * full.height) / sw);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "medium";
    g.drawImage(full, sx, 0, sw, full.height, 0, 0, c.width, c.height);
    full.close();
    return c.toDataURL("image/jpeg", 0.8);
  }

  // ---- full-quality pictures for the 3D shelf
  const fileName = (rel: string) => (rel.split("/").pop() ?? rel).toLowerCase();

  async function fileOf(a: ShelfAlbum, rel: string): Promise<File | null> {
    return a.blobs ? (a.blobs.get(rel) ?? null) : await readFile(albumFile(a as DiskAlbum, rel), rel, a.name);
  }

  /** Decodes a scan into a canvas no bigger than `max` px. */
  async function canvasOf(a: ShelfAlbum, rel: string | undefined, max: number): Promise<HTMLCanvasElement | undefined> {
    if (!rel) return undefined;
    const file = await fileOf(a, rel);
    if (!file) return undefined;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c;
  }

  /** A scan as the album shows it in a part: its saved crop, then that part's adjustments. */
  async function partArt(a: ShelfAlbum, setup: AlbumSetup | null, slot: string, rel: string | undefined, max: number) {
    let c: HTMLCanvasElement | undefined = await canvasOf(a, rel, max);
    if (!c || !rel || !setup) return c;
    const edit = setup.edits?.[rel];
    if (edit) c = renderEdit(c, edit, max);
    const tweak = setup.opts.tweaks?.[`${setup.family}:${slot}`];
    if (tweak?.of === rel) {
      const out = tweaked(c, tweak);
      if (out instanceof HTMLCanvasElement) c = out;
    }
    return c;
  }

  /** The front scan: the one saved for the album, else the best guess by name. */
  const coverRel = (a: ShelfAlbum, setup: AlbumSetup | null) => setup?.assign[setup.family]?.front ?? pickCover(a.files);

  const notPart = /\b(digital|display|case|box|slip|booklet|tray|inside|inner|interior|matrix)\b/;

  async function artFor(a: ShelfAlbum): Promise<ShelfArt | null> {
    const names = a.files.map((rel) => ({ rel, n: " " + fileName(rel).replace(/\.[^.]+$/, "").replace(/[_\-.,()]+/g, " ") + " " }));
    const find = (ok: (n: string) => boolean) => names.find((x) => ok(x.n))?.rel;
    // The obi the album was saved with, else the one its name says.
    const setup = loadSetup(a.key);
    const saved = setup?.assign[setup.family];
    const obiRel = saved ? saved.obi : find((n) => /\bobi\b/.test(n) && !/\b(back|inside|inner|photo)\b/.test(n));
    const obiBackRel = saved ? saved.obiBack : find((n) => /\bobi\b/.test(n) && /\bback\b/.test(n));
    const fold = setup?.opts.obiFold;
    const backRel = saved?.back ?? find((n) => /\bback\b/.test(n) && !/\bobi\b/.test(n) && !notPart.test(n.replace(/\bspine\b/, "")));
    const [cover, obi, obiBack, back, ownSpine] = await Promise.all([
      partArt(a, setup, "front", coverRel(a, setup), 2048),
      partArt(a, setup, "obi", obiRel, 1600),
      partArt(a, setup, "obiBack", obiBackRel, 1600),
      partArt(a, setup, "back", backRel, 2400),
      partArt(a, setup, "spine", saved?.spine, 1600),
    ]);
    // The spine on the shelf: a loose spine scan, else the hinge-side strip of a back card
    // printed with spines (151 mm wide).
    let spine: HTMLCanvasElement | undefined = ownSpine;
    if (!spine && back && back.width / back.height > 1.22) {
      const s = ((back.width / back.height) * 118 - 138) / 2 / ((back.width / back.height) * 118);
      const sw = Math.max(4, Math.round(back.width * s));
      spine = document.createElement("canvas");
      spine.width = sw;
      spine.height = back.height;
      spine.getContext("2d")!.drawImage(back, back.width - sw, 0, sw, back.height, 0, 0, sw, back.height);
    }
    return {
      cover,
      obi: setup?.opts.showObi === false ? undefined : obi,
      obiBack,
      spine,
      obiFlip: setup?.opts.obiFlip ?? false,
      obiFold: fold?.of === obiRel ? fold?.at : null,
      back,
      trayColor: setup?.opts.trayColor ?? "clear",
    };
  }

  // Thumbnails load a few at a time, visible tiles first.
  const queue: ShelfAlbum[] = [];
  let running = 0;
  function want(a: ShelfAlbum) {
    if (covers[a.key] || queue.includes(a)) return;
    queue.push(a);
    pump();
  }
  function pump() {
    while (running < 3 && queue.length) {
      const a = queue.shift()!;
      running++;
      thumbFor(a)
        .then((url) => url && (covers[a.key] = url))
        .catch(() => (covers[a.key] = ""))
        .finally(() => {
          running--;
          pump();
        });
    }
  }
  async function thumbFor(a: ShelfAlbum): Promise<string | null> {
    const setup = loadSetup(a.key);
    const rel = coverRel(a, setup);
    if (!rel) return null;
    const id = (a.path ?? a.key) + "|" + rel + "|" + (setup?.savedAt ?? 0);
    if (thumbs.has(id)) return thumbs.get(id)!;
    // With a saved crop or adjustments the tile shows the cover as the album does.
    if (setup && (setup.edits?.[rel] || setup.opts.tweaks?.[`${setup.family}:front`]?.of === rel)) {
      const c = await partArt(a, setup, "front", rel, 440);
      if (!c) return null;
      const url = canvasThumb(c);
      thumbs.set(id, url);
      return url;
    }
    const file = await fileOf(a, rel);
    if (!file) return null;
    const url = await makeThumb(file);
    thumbs.set(id, url);
    return url;
  }

  function visible(node: HTMLElement, a: ShelfAlbum) {
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (want(a), io.disconnect()), { rootMargin: "200px" });
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  async function scan(dir: string) {
    loading = true;
    error = "";
    try {
      const list = await listAlbums(dir);
      albums = list.map((a) => ({ name: a.name, key: a.path, path: a.path, files: a.files }));
      root = dir;
      setSetting(ROOT_KEY, dir);
      if (!list.length) error = t("shelf.none");
    } catch (e) {
      error = t("err.readFolder", { e: String(e) });
    } finally {
      loading = false;
    }
  }

  async function chooseRoot() {
    if (inTauri) {
      const dir = await pickFolder(t("pick.collection"));
      if (dir) await scan(dir);
    } else rootInput.click();
  }

  /** Browser fallback: a folder input over the whole collection, grouped by album subfolder. */
  function onRootPicked(e: Event) {
    const files = Array.from((e.target as HTMLInputElement).files ?? []).filter(isImage);
    (e.target as HTMLInputElement).value = "";
    const groups = new Map<string, Map<string, File>>();
    let rootName = "";
    for (const f of files) {
      const parts = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).split("/");
      rootName = parts[0];
      const album = parts.length > 2 ? parts[1] : parts[0];
      const rel = parts.length > 2 ? parts.slice(2).join("/") : parts.slice(1).join("/");
      if (!groups.has(album)) groups.set(album, new Map());
      groups.get(album)!.set(rel, withPath(f, `${album}/${rel}`));
    }
    albums = [...groups].map(([name, blobs]) => ({ name, key: name, files: [...blobs.keys()].sort(), blobs }));
    albums.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    root = rootName;
    error = albums.length ? "" : t("msg.noImages");
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
  }

  onMount(() => {
    if (inTauri && root) scan(root);
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="veil" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="win" role="dialog" aria-modal="true" aria-label={t("shelf.title")}>
    <header class="titlebar">
      <span>▤ {t("shelf.title")}{root ? ` · ${baseName(root)}` : ""}</span>
      <button class="close" onclick={onclose} title={t("close")}>×</button>
    </header>
    <div class="bar">
      <button class="primary" onclick={chooseRoot} disabled={loading}>{t("shelf.choose")}</button>
      {#if root && inTauri}<button onclick={() => scan(root)} disabled={loading} title={t("shelf.reload")}>↻</button>{/if}
      <input class="search" type="search" placeholder={t("shelf.search")} bind:value={query} />
      <span class="seg">
        <button class:on={!view3d} onclick={() => (view3d = false)} title={t("shelf.grid")}>▦</button>
        <button class:on={view3d} onclick={() => (view3d = true)} title={t("shelf.3d")}>▥ 3D</button>
      </span>
      <span class="count">{loading ? t("shelf.reading") : count(shown.length, "album").toUpperCase()}</span>
    </div>
    <input bind:this={rootInput} type="file" webkitdirectory multiple hidden onchange={onRootPicked} />
    {#if view3d && shown.length}
      <div class="shelves s3d"><Shelf3D albums={shown} {covers} {want} art={artFor} {onopen} /></div>
    {:else}
    <div class="shelves">
      {#if error}
        <p class="empty">{error}</p>
      {:else if !albums.length && !loading}
        <p class="empty"><Rich text={t("shelf.intro")} /></p>
      {/if}
      <div class="grid">
        {#each shown as a (a.key)}
          <button class="album" use:visible={a} onclick={() => onopen(a)} title={`${a.name}\n${count(a.files.length, "image")}`}>
            <span class="case">
              {#if covers[a.key]}<img src={covers[a.key]} alt="" />{:else}<span class="nocover">{covers[a.key] === "" ? "?" : "···"}</span>{/if}
              <i class="hinge"></i>
            </span>
            <span class="name">
              {#if hasSetup(a.key)}<span class="led on" title={t("shelf.hasSetup")}></span>{/if}
              {a.name}
            </span>
            <small>{count(a.files.length, "image")}</small>
          </button>
        {/each}
      </div>
    </div>
    {/if}
  </div>
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    background: rgba(20, 8, 16, 0.5);
    display: grid;
    place-items: center;
    z-index: 40;
  }
  .win {
    width: min(1100px, 94vw);
    height: min(760px, 90vh);
    display: flex;
    flex-direction: column;
    background: var(--putty, #d3c9b1);
    border: 1px solid #2c2418;
    box-shadow:
      inset 1px 1px 0 #fff8e8,
      inset -1px -1px 0 #6b6150,
      4px 6px 0 rgba(0, 0, 0, 0.35);
  }
  .titlebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 6px 4px 10px;
    background: linear-gradient(90deg, #4b1f3a, #b5542c);
    color: #fff3dc;
    font: bold 12px Tahoma, sans-serif;
  }
  .close {
    width: 20px;
    height: 18px;
    padding: 0;
    line-height: 14px;
    font-weight: bold;
  }
  .bar {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 8px;
  }
  .seg {
    display: flex;
  }
  .seg button.on {
    box-shadow:
      inset 1px 1px 0 #6b6150,
      inset -1px -1px 0 #fff8e8;
    background: #c4b99e;
  }
  .s3d {
    padding: 0 !important;
    overflow: hidden !important;
  }
  .search {
    flex: 1;
    max-width: 320px;
  }
  .count {
    margin-left: auto;
    padding: 3px 10px;
    background: #071713;
    color: #63ffd8;
    font: 11px "Lucida Console", monospace;
    letter-spacing: 1px;
    text-shadow: 0 0 5px rgba(99, 255, 216, 0.6);
  }
  .shelves {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0 8px 8px;
    padding: 10px 14px;
    /* wooden shelf boards every row */
    background:
      repeating-linear-gradient(180deg, transparent 0 196px, #5a3a22 196px 206px, #2e1d10 206px 210px),
      linear-gradient(180deg, #3a2a1c, #2a1d12);
    background-attachment: local;
    box-shadow:
      inset 2px 2px #000,
      inset -1px -1px #3d362c;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
    grid-auto-rows: 210px;
    column-gap: 14px;
  }
  .album {
    all: unset;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding-top: 12px;
    cursor: pointer;
    min-width: 0;
  }
  .case {
    position: relative;
    width: 128px;
    height: 128px;
    background: #111;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.25),
      3px 4px 0 rgba(0, 0, 0, 0.5);
    transition: transform 0.12s;
  }
  .album:hover .case,
  .album:focus-visible .case {
    transform: translateY(-6px) rotate(-1.5deg);
  }
  .case img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .hinge {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 7px;
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0.05) 60%, rgba(0, 0, 0, 0.3));
  }
  .nocover {
    display: grid;
    place-items: center;
    height: 100%;
    color: #63ffd8;
    font: 16px "Lucida Console", monospace;
  }
  .name {
    max-width: 132px;
    color: #f3e6cc;
    font: bold 11px Tahoma, sans-serif;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  small {
    color: #bfae8e;
    font: 10px Tahoma, sans-serif;
  }
  .empty {
    color: #f3e6cc;
    font: 13px Tahoma, sans-serif;
    text-align: center;
    margin: 60px auto;
    max-width: 460px;
    line-height: 1.5;
  }
</style>
