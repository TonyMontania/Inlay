<script lang="ts">
  import { untrack } from "svelte";
  import { NO_EDIT, autoCrop, findDisc, renderEdit, type Edit, type LibItem } from "./files";
  import { t } from "./i18n.svelte";
  import { NO_CUT, hasCut, type Cutout, type Stroke } from "./cutout";

  let {
    item,
    hint = "",
    disc = false,
    onapply,
    onclose,
  }: { item: LibItem; hint?: string; disc?: boolean; onapply: (e: Edit) => void; onclose: () => void } = $props();

  const start = untrack(() => item.edit ?? NO_EDIT);
  let turns = $state(start.turns);
  let angle = $state(start.angle);
  let crop = $state<[number, number, number, number]>([...start.crop]);
  let showGrid = $state(true);
  let preview = $state("");
  let previewSize = $state({ w: 1, h: 1 });
  let box: HTMLDivElement;

  // Transparent background: what to keep is painted on the image.
  let cut = $state<Cutout>(structuredClone($state.snapshot(start.cut ?? NO_CUT)));
  let paint = $state(false);
  let brush = $state(0.02);
  let live = $state<Stroke | null>(null);
  let busy = $state(false);

  // Full image as turned and rotated, without the crop, for the preview (with the background cut).
  $effect(() => {
    const e = { turns, angle, crop: [0, 0, 1, 1] as Edit["crop"], cut: { ...$state.snapshot(cut), circle: false } };
    busy = true;
    // Let the "working" note paint before the (short) blocking work.
    const id = setTimeout(() => {
      const c = renderEdit(item.orig, e, 900);
      previewSize = { w: c.width, h: c.height };
      preview = hasCut(e.cut) ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
      busy = false;
    }, 10);
    return () => clearTimeout(id);
  });

  function paintAt(e: PointerEvent) {
    const r = box.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }

  const size = $derived.by(() => {
    const w0 = item.orig.naturalWidth;
    const h0 = item.orig.naturalHeight;
    const rad = ((turns * 90 + angle) * Math.PI) / 180;
    const RW = w0 * Math.abs(Math.cos(rad)) + h0 * Math.abs(Math.sin(rad));
    const RH = w0 * Math.abs(Math.sin(rad)) + h0 * Math.abs(Math.cos(rad));
    return { w: Math.round((crop[2] - crop[0]) * RW), h: Math.round((crop[3] - crop[1]) * RH) };
  });

  type Grip = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
  let drag: { grip: Grip; x: number; y: number; crop: [number, number, number, number] } | null = null;

  function down(e: PointerEvent, grip: Grip) {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { grip, x: e.clientX, y: e.clientY, crop: [...crop] };
  }

  function move(e: PointerEvent) {
    if (live) {
      const [x, y] = paintAt(e);
      const p = live.pts;
      if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) > 0.003) live = { ...live, pts: [...p, x, y] };
      return;
    }
    if (!drag) return;
    const r = box.getBoundingClientRect();
    const dx = (e.clientX - drag.x) / r.width;
    const dy = (e.clientY - drag.y) / r.height;
    let [x0, y0, x1, y1] = drag.crop;
    const g = drag.grip;
    const min = 0.04;
    if (g === "move") {
      const w = x1 - x0;
      const h = y1 - y0;
      x0 = Math.min(1 - w, Math.max(0, x0 + dx));
      y0 = Math.min(1 - h, Math.max(0, y0 + dy));
      x1 = x0 + w;
      y1 = y0 + h;
    } else {
      if (g.includes("w")) x0 = Math.min(x1 - min, Math.max(0, x0 + dx));
      if (g.includes("e")) x1 = Math.max(x0 + min, Math.min(1, x1 + dx));
      if (g.includes("n")) y0 = Math.min(y1 - min, Math.max(0, y0 + dy));
      if (g.includes("s")) y1 = Math.max(y0 + min, Math.min(1, y1 + dy));
    }
    crop = [x0, y0, x1, y1];
  }

  function up() {
    drag = null;
    if (live) {
      cut.keep = [...cut.keep, live];
      live = null;
      // Painting what stays only matters with the background removed.
      cut.auto = true;
    }
  }

  /** Drawing a new rectangle on the image. */
  function downOnImage(e: PointerEvent) {
    if (paint) {
      box.setPointerCapture(e.pointerId);
      live = { r: brush, pts: paintAt(e) };
      return;
    }
    const r = box.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    crop = [x, y, Math.min(1, x + 0.04), Math.min(1, y + 0.04)];
    box.setPointerCapture(e.pointerId);
    drag = { grip: "se", x: e.clientX, y: e.clientY, crop: [...crop] };
  }

  function turn(d: number) {
    turns = (((turns + d) % 4) + 4) % 4;
    crop = [0, 0, 1, 1];
    // Painted marks belong to the image as it was turned.
    cut.keep = [];
  }

  function auto() {
    crop = autoCrop(item.orig, { turns, angle, crop: [0, 0, 1, 1] });
  }

  let discMsg = $state("");
  function centerDisc() {
    const c = findDisc(item.orig, { turns, angle, crop: [0, 0, 1, 1] });
    if (c) {
      crop = c;
      discMsg = "";
    } else discMsg = t("ed.noDisc");
  }

  function reset() {
    turns = 0;
    angle = 0;
    crop = [0, 0, 1, 1];
    cut = structuredClone(NO_CUT);
    paint = false;
  }

  function apply() {
    const c = $state.snapshot(cut);
    const round = (v: number) => Math.round(v * 10000) / 10000;
    onapply({
      turns,
      angle: Math.round(angle * 10) / 10,
      crop: crop.map(round) as Edit["crop"],
      ...(hasCut(c) ? { cut: { ...c, keep: c.keep.map((s) => ({ r: round(s.r), pts: s.pts.map(round) })) } } : {}),
    });
  }

  const strokePath = (s: Stroke) => {
    const { w, h } = previewSize;
    const pts: string[] = [];
    for (let i = 0; i < s.pts.length; i += 2) pts.push(`${(s.pts[i] * w).toFixed(1)},${(s.pts[i + 1] * h).toFixed(1)}`);
    if (pts.length === 1) pts.push(pts[0]);
    return pts.join(" ");
  };

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
    // Enter on a focused button presses that button.
    if (e.key === "Enter" && !(e.target as HTMLElement).closest?.("button")) apply();
  }

  const pct = (v: number) => `${v * 100}%`;
</script>

<svelte:window onkeydown={onKey} onpointermove={move} onpointerup={up} />

<div class="veil" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="win" role="dialog" aria-modal="true" aria-label={t("ed.title")}>
    <header class="titlebar">
      <span>✂ {t("ed.title")} · {item.name}</span>
      <button class="close" onclick={onclose} title={t("close")}>×</button>
    </header>
    <div class="ebody">
      <div class="stagebox">
        <div class="imgbox" class:painting={paint} class:checker={hasCut(cut)} bind:this={box} role="presentation" onpointerdown={downOnImage}>
          {#if preview}<img src={preview} alt="" draggable="false" />{/if}
          {#if paint || live}
            <svg class="marks" viewBox="0 0 {previewSize.w} {previewSize.h}" preserveAspectRatio="none">
              {#each live ? [...cut.keep, live] : cut.keep as s, i (i)}
                <polyline points={strokePath(s)} stroke-width={s.r * 2 * previewSize.w} />
              {/each}
            </svg>
          {/if}
          <div class="shade" style:clip-path={`polygon(0 0,100% 0,100% 100%,0 100%,0 ${pct(crop[1])},${pct(crop[0])} ${pct(crop[1])},${pct(crop[0])} ${pct(crop[3])},${pct(crop[2])} ${pct(crop[3])},${pct(crop[2])} ${pct(crop[1])},0 ${pct(crop[1])})`}></div>
          <div
            class="crop"
            role="presentation"
            style:left={pct(crop[0])}
            style:top={pct(crop[1])}
            style:width={pct(crop[2] - crop[0])}
            style:height={pct(crop[3] - crop[1])}
            onpointerdown={(e) => down(e, "move")}
          >
            {#if cut.circle}<i class="circle"></i>{/if}
            {#if showGrid}
              <i class="gl v" style:left="33.3%"></i><i class="gl v" style:left="66.6%"></i>
              <i class="gl h" style:top="33.3%"></i><i class="gl h" style:top="66.6%"></i>
            {/if}
            {#each ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as g (g)}
              <b class="grip {g}" role="presentation" onpointerdown={(e) => down(e, g as Grip)}></b>
            {/each}
          </div>
        </div>
      </div>
      <aside class="side">
        <fieldset>
          <legend>{t("ed.turn")}</legend>
          <div class="row2">
            <button onclick={() => turn(-1)} title={t("ed.left")}>⟲ 90°</button>
            <button onclick={() => turn(1)} title={t("ed.right")}>⟳ 90°</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("ed.straighten")}</legend>
          <label class="ang">
            <span>{angle > 0 ? "+" : ""}{angle.toFixed(1)}°</span>
            <input type="range" min="-15" max="15" step="0.1" bind:value={angle} ondblclick={() => (angle = 0)} />
          </label>
          <div class="row2">
            <button onclick={() => (angle = Math.round((angle - 0.1) * 10) / 10)}>−0.1°</button>
            <button onclick={() => (angle = Math.round((angle + 0.1) * 10) / 10)}>+0.1°</button>
          </div>
          <label class="check"><input type="checkbox" bind:checked={showGrid} /> {t("ed.grid")}</label>
        </fieldset>
        <fieldset>
          <legend>{t("ed.crop")}</legend>
          {#if disc}<button class="wide" onclick={centerDisc}>{t("ed.autoDisc")}</button>{/if}
          {#if discMsg}<p class="tip">{discMsg}</p>{/if}
          <button class="wide" onclick={auto}>{t("ed.autoCrop")}</button>
          <button class="wide" onclick={() => (crop = [0, 0, 1, 1])}>{t("ed.whole")}</button>
          <p class="tip">{t("ed.crop.tip")}</p>
        </fieldset>
        <fieldset>
          <legend>{t("ed.cut")}</legend>
          <label class="check" title={t("ed.keep.tip")}>
            <input type="checkbox" bind:checked={paint} /> {t("ed.keep")}
          </label>
          {#if paint}
            <label class="ang">
              <span class="small">{t("ed.brush", { n: Math.round(brush * 200) })}</span>
              <input type="range" min="0.004" max="0.08" step="0.002" bind:value={brush} />
            </label>
            <div class="row2">
              <button onclick={() => (cut.keep = cut.keep.slice(0, -1))} disabled={!cut.keep.length}>{t("ed.undoStroke")}</button>
              <button onclick={() => (cut.keep = [])} disabled={!cut.keep.length}>{t("ed.clearMarks")}</button>
            </div>
          {/if}
          <button class="wide" class:on={cut.auto} onclick={() => (cut.auto = !cut.auto)}>
            {cut.auto ? t("ed.cutOn") : t("ed.cutOff")}
          </button>
          {#if cut.auto}
            <label class="ang">
              <span class="small">{t("ed.tolerance", { n: cut.tol })}</span>
              <input type="range" min="10" max="250" step="2" bind:value={cut.tol} />
            </label>
          {/if}
          {#if disc}
            <button class="wide" class:on={cut.circle} onclick={() => (cut.circle = !cut.circle)}>
              {cut.circle ? t("ed.circleOn") : t("ed.circleOff")}
            </button>
          {/if}
          <p class="tip">
            {busy ? t("ed.working") : t("ed.cut.tip")}
          </p>
        </fieldset>
        <div class="out">
          <b>{size.w} × {size.h} px</b>
          <span>{t("ed.ratio", { r: (size.w / size.h).toFixed(3) })}</span>
          {#if hint}<span class="exp">{hint}</span>{/if}
        </div>
        <div class="actions">
          <button onclick={reset}>{t("adj.reset")}</button>
          <button class="primary" onclick={apply}>{t("ed.apply")}</button>
        </div>
      </aside>
    </div>
  </div>
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    background: rgba(20, 8, 16, 0.5);
    display: grid;
    place-items: center;
    z-index: 50;
  }
  .win {
    width: min(1040px, 94vw);
    height: min(720px, 90vh);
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
  .ebody {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 230px;
    gap: 8px;
    padding: 8px;
  }
  .stagebox {
    min-height: 0;
    display: grid;
    place-items: center;
    background: #1b1915;
    box-shadow:
      inset 2px 2px #000,
      inset -1px -1px #3d362c;
    padding: 18px;
    overflow: hidden;
  }
  .imgbox {
    position: relative;
    max-width: 100%;
    max-height: 100%;
    line-height: 0;
    cursor: crosshair;
    touch-action: none;
  }
  .imgbox img {
    max-width: 100%;
    max-height: calc(min(720px, 90vh) - 90px);
    display: block;
    user-select: none;
  }
  .imgbox.checker {
    background: repeating-conic-gradient(#3a3631 0% 25%, #24211d 0% 50%) 0 0 / 16px 16px;
  }
  .imgbox.painting {
    cursor: cell;
  }
  .imgbox.painting .crop,
  .imgbox.painting .grip {
    pointer-events: none;
  }
  .marks {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .marks polyline {
    fill: none;
    stroke: rgba(80, 255, 120, 0.45);
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .circle {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    outline: 1px dashed #ffd23c;
    box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.35);
    pointer-events: none;
  }
  .crop {
    overflow: visible;
  }
  .side .on {
    background: #cfe9d6;
  }
  .small {
    font: 11px Tahoma, sans-serif !important;
  }
  .shade {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
    pointer-events: none;
  }
  .crop {
    position: absolute;
    outline: 1px solid #63ffd8;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6);
    cursor: move;
  }
  .gl {
    position: absolute;
    background: rgba(99, 255, 216, 0.45);
    pointer-events: none;
  }
  .gl.v {
    top: 0;
    bottom: 0;
    width: 1px;
  }
  .gl.h {
    left: 0;
    right: 0;
    height: 1px;
  }
  .grip {
    position: absolute;
    width: 11px;
    height: 11px;
    background: #63ffd8;
    border: 1px solid #071713;
    margin: -6px 0 0 -6px;
  }
  .grip.n { left: 50%; top: 0; cursor: ns-resize; }
  .grip.s { left: 50%; top: 100%; cursor: ns-resize; }
  .grip.e { left: 100%; top: 50%; cursor: ew-resize; }
  .grip.w { left: 0; top: 50%; cursor: ew-resize; }
  .grip.nw { left: 0; top: 0; cursor: nwse-resize; }
  .grip.se { left: 100%; top: 100%; cursor: nwse-resize; }
  .grip.ne { left: 100%; top: 0; cursor: nesw-resize; }
  .grip.sw { left: 0; top: 100%; cursor: nesw-resize; }
  .side {
    display: flex;
    flex-direction: column;
    gap: 6px;
    /* room for the first fieldset's legend, which sits above its border */
    padding-top: 8px;
    font: 12px Tahoma, sans-serif;
    min-height: 0;
    overflow: auto;
  }
  .row2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
  }
  .wide {
    width: 100%;
    margin-bottom: 4px;
  }
  .ang {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-bottom: 4px;
  }
  .ang span {
    font: bold 13px "Lucida Console", monospace;
  }
  .check {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }
  .out {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    background: #071713;
    color: #63ffd8;
    font: 11px "Lucida Console", monospace;
    text-shadow: 0 0 5px rgba(99, 255, 216, 0.6);
  }
  .out .exp {
    color: #ffd36b;
    white-space: normal;
  }
  .actions {
    margin-top: auto;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
  }
</style>
