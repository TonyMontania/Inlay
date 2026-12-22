<script lang="ts">
  // Settings for one part: framing, turn, mirror and colour. Changes show on the 3D case at once.
  import { t as tr } from "./i18n.svelte";
  import { isPlain, tweakDefaults, type Tweak } from "./tweak";

  let {
    value,
    of,
    onchange,
    oncrop,
    onswap,
    onclear,
  }: {
    value: Tweak | undefined;
    of: string;
    onchange: (t: Tweak | null) => void;
    oncrop: () => void;
    onswap: () => void;
    onclear: () => void;
  } = $props();

  const t = $derived(value && value.of === of ? value : tweakDefaults(of));

  function set<K extends keyof Tweak>(k: K, v: Tweak[K]) {
    const next = { ...t, [k]: v };
    onchange(isPlain(next) ? null : next);
  }

  const num = (e: Event) => +(e.target as HTMLInputElement).value;
</script>

<div class="adjust">
  <div class="row btns">
    <button title={tr("adj.left")} onclick={() => set("turn", ((t.turn + 3) % 4) as Tweak["turn"])}>⟲ 90°</button>
    <button title={tr("adj.right")} onclick={() => set("turn", ((t.turn + 1) % 4) as Tweak["turn"])}>⟳ 90°</button>
    <button class:on={t.flipH} title={tr("adj.mirrorH")} onclick={() => set("flipH", !t.flipH)}>{tr("adj.mirror")}</button>
    <button class:on={t.flipV} title={tr("adj.mirrorV")} onclick={() => set("flipV", !t.flipV)}>⇵</button>
  </div>

  <label>{tr("adj.zoom")} <span>{Math.round(t.zoom * 100)}%</span>
    <input type="range" min="0.5" max="3" step="0.01" value={t.zoom} oninput={(e) => set("zoom", num(e))} ondblclick={() => set("zoom", 1)} />
  </label>
  <label>{tr("adj.move")} ↔ <span>{Math.round(t.x * 100)}</span>
    <input type="range" min="-1" max="1" step="0.01" value={t.x} disabled={t.zoom === 1} oninput={(e) => set("x", num(e))} ondblclick={() => set("x", 0)} />
  </label>
  <label>{tr("adj.move")} ↕ <span>{Math.round(t.y * 100)}</span>
    <input type="range" min="-1" max="1" step="0.01" value={t.y} disabled={t.zoom === 1} oninput={(e) => set("y", num(e))} ondblclick={() => set("y", 0)} />
  </label>
  <label>{tr("adj.tilt")} <span>{t.angle.toFixed(1)}°</span>
    <input type="range" min="-10" max="10" step="0.1" value={t.angle} oninput={(e) => set("angle", num(e))} ondblclick={() => set("angle", 0)} />
  </label>
  <label>{tr("adj.bright")} <span>{t.bright}%</span>
    <input type="range" min="40" max="160" step="1" value={t.bright} oninput={(e) => set("bright", num(e))} ondblclick={() => set("bright", 100)} />
  </label>
  <label>{tr("adj.contrast")} <span>{t.contrast}%</span>
    <input type="range" min="40" max="160" step="1" value={t.contrast} oninput={(e) => set("contrast", num(e))} ondblclick={() => set("contrast", 100)} />
  </label>
  <label>{tr("adj.sat")} <span>{t.sat}%</span>
    <input type="range" min="0" max="200" step="1" value={t.sat} oninput={(e) => set("sat", num(e))} ondblclick={() => set("sat", 100)} />
  </label>
  {#if t.zoom < 1 || t.angle}
    <label class="fill">{tr("adj.fill")} <input type="color" value={t.fill} oninput={(e) => set("fill", (e.target as HTMLInputElement).value)} /></label>
  {/if}

  <div class="row btns">
    <button onclick={oncrop} title={tr("adj.crop.tip")}>{tr("adj.crop")}</button>
    <button onclick={onswap} title={tr("adj.swap.tip")}>{tr("adj.swap")}</button>
    <button onclick={onclear} title={tr("adj.clear.tip")}>{tr("adj.clear")}</button>
  </div>
  <div class="row foot">
    <small>{tr("adj.dblclick")}</small>
    <button disabled={isPlain(t)} onclick={() => onchange(null)}>{tr("adj.reset")}</button>
  </div>
</div>

<style>
  .adjust {
    display: grid;
    gap: 3px;
    padding: 6px 8px 8px;
    background: #e6dcc5;
    box-shadow: inset 1px 1px 0 #8f846f, inset -1px -1px 0 #fff8e8;
    font-size: 11px;
  }
  label {
    display: grid;
    grid-template-columns: 70px 1fr;
    grid-template-areas: "name val" "bar bar";
    align-items: center;
  }
  label span {
    grid-area: val;
    justify-self: end;
    font-variant-numeric: tabular-nums;
    color: #5a5040;
  }
  label input[type="range"] {
    grid-area: bar;
    width: 100%;
    margin: 0;
  }
  label.fill {
    grid-template-areas: none;
    grid-template-columns: 1fr auto;
  }
  .row {
    display: flex;
    gap: 3px;
    align-items: center;
  }
  .btns button {
    flex: 1;
    padding: 2px 4px;
    font-size: 11px;
  }
  .btns button.on {
    box-shadow: inset 1px 1px 0 #6b6150, inset -1px -1px 0 #fff8e8;
    background: #cfc3a7;
  }
  .foot {
    justify-content: space-between;
    margin-top: 2px;
  }
  .foot small {
    color: #6b6150;
    font-size: 10px;
  }
  .foot button {
    font-size: 11px;
    padding: 2px 6px;
  }
</style>
