<script lang="ts">
  import { t } from "./i18n.svelte";

  // The obi scan with two lines to drag: where its spine starts and ends.
  // [back | spine | front] — the front goes on the case's front, the spine on its side.
  let {
    url,
    at,
    auto,
    flip,
    onchange,
  }: {
    url: string;
    /** Set by hand, or null. */
    at: [number, number] | null;
    /** What the automatic search found. */
    auto: [number, number] | null;
    flip: boolean;
    onchange: (at: [number, number] | null) => void;
  } = $props();

  let box: HTMLDivElement;
  let drag = $state<0 | 1 | -1>(-1);
  const shown = $derived<[number, number]>(at ?? auto ?? [0.4, 0.6]);

  function move(e: PointerEvent) {
    if (drag === -1) return;
    const i: 0 | 1 = drag;
    const r = box.getBoundingClientRect();
    const v = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const next: [number, number] = [shown[0], shown[1]];
    next[i] = v;
    if (next[0] > next[1] - 0.02) {
      if (i === 0) next[0] = next[1] - 0.02;
      else next[1] = next[0] + 0.02;
    }
    onchange(next);
  }

  function down(e: PointerEvent) {
    const r = box.getBoundingClientRect();
    const v = (e.clientX - r.left) / r.width;
    drag = Math.abs(v - shown[0]) <= Math.abs(v - shown[1]) ? 0 : 1;
    box.setPointerCapture(e.pointerId);
    move(e);
  }

  function nudge(i: 0 | 1, d: number) {
    const next: [number, number] = [shown[0], shown[1]];
    next[i] = Math.min(1, Math.max(0, next[i] + d));
    if (next[0] < next[1] - 0.01) onchange(next);
  }
</script>

<div class="obifold">
  <span class="row">
    {t("obi.title")}
    <em>{at ? t("obi.manual") : t("obi.auto")}</em>
  </span>
  <div
    class="strip"
    bind:this={box}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={() => (drag = -1)}
    role="slider"
    aria-label={t("obi.edges")}
    aria-valuenow={Math.round(shown[0] * 100)}
    tabindex="0"
    onkeydown={(e) => {
      const d = e.shiftKey ? 0.01 : 0.003;
      if (e.key === "ArrowLeft") nudge(e.altKey ? 1 : 0, -d);
      if (e.key === "ArrowRight") nudge(e.altKey ? 1 : 0, d);
    }}
  >
    <img src={url} alt="" draggable="false" />
    <div class="zone side" style="left:0;width:{shown[0] * 100}%"><b>{flip ? t("obi.front") : t("obi.back")}</b></div>
    <div class="zone spine" style="left:{shown[0] * 100}%;width:{(shown[1] - shown[0]) * 100}%"><b>{t("obi.spine")}</b></div>
    <div class="zone side" style="left:{shown[1] * 100}%;right:0"><b>{flip ? t("obi.back") : t("obi.front")}</b></div>
    <i class="line" class:on={drag === 0} style="left:{shown[0] * 100}%"></i>
    <i class="line" class:on={drag === 1} style="left:{shown[1] * 100}%"></i>
  </div>
  <p class="tip">{t("obi.tip")}</p>
  {#if at}<button onclick={() => onchange(null)}>{t("obi.reset")}</button>{/if}
</div>

<style>
  .obifold {
    display: grid;
    gap: 4px;
    margin: 2px 0 4px;
  }
  .row {
    display: flex;
    justify-content: space-between;
  }
  .row em {
    font-style: normal;
    opacity: 0.7;
  }
  .strip {
    position: relative;
    cursor: ew-resize;
    border: 1px solid #000;
    background: #222;
    touch-action: none;
    user-select: none;
    line-height: 0;
  }
  .strip img {
    width: 100%;
    max-height: 220px;
    object-fit: fill;
    display: block;
    pointer-events: none;
  }
  .zone {
    position: absolute;
    top: 0;
    bottom: 0;
    display: flex;
    flex-direction: row;
    align-items: flex-end;
    justify-content: center;
    pointer-events: none;
    overflow: hidden;
  }
  .zone b {
    font: 700 10px/1.4 Tahoma, Verdana, sans-serif;
    color: #fff;
    background: rgba(0, 0, 0, 0.65);
    padding: 0 3px;
    margin-bottom: 3px;
    white-space: nowrap;
  }
  .zone.side {
    background: rgba(0, 0, 0, 0.25);
  }
  .zone.spine {
    box-shadow: inset 0 0 0 1px rgba(255, 210, 60, 0.6);
  }
  .zone.spine b {
    background: #c8352a;
  }
  .line {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 3px;
    margin-left: -1.5px;
    background: #ffd23c;
    box-shadow: 0 0 0 1px #000;
    pointer-events: none;
  }
  .line.on {
    background: #fff;
  }
  .tip {
    margin: 0;
    font-size: 10px;
    opacity: 0.8;
  }
</style>
