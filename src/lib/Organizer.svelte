<script lang="ts">
  import { onMount } from "svelte";
  import { baseName, pickFolder } from "./albums";
  import { count, t } from "./i18n.svelte";
  import type { AlbumPlan } from "./organize";
  import Rich from "./Rich.svelte";

  let {
    start = "",
    plan,
    apply,
    undo,
    canUndo,
    onclose,
  }: {
    start?: string;
    plan: (dir: string, progress: (text: string) => void) => Promise<AlbumPlan[]>;
    apply: (plans: AlbumPlan[]) => Promise<string>;
    undo: () => Promise<string>;
    canUndo: () => Promise<boolean>;
    onclose: () => void;
  } = $props();

  let dir = $state("");
  let plans = $state<AlbumPlan[]>([]);
  let picked = $state<Record<string, boolean>>({});
  let open = $state<Record<string, boolean>>({});
  let status = $state("");
  let working = $state(false);
  let undoable = $state(false);
  let result = $state("");

  const chosen = $derived(plans.filter((p) => picked[p.path] && !p.error && p.renames.length + p.aside.length > 0));
  const totals = $derived({
    renames: chosen.reduce((n, p) => n + p.renames.length, 0),
    aside: chosen.reduce((n, p) => n + p.aside.length, 0),
  });

  async function load(d: string) {
    dir = d;
    plans = [];
    result = "";
    working = true;
    try {
      plans = await plan(d, (text) => (status = text));
      picked = Object.fromEntries(plans.map((p) => [p.path, p.renames.length + p.aside.length > 0]));
      status = plans.length ? "" : t("shelf.none");
    } catch (e) {
      status = t("err.readFolder", { e: String(e) });
    } finally {
      working = false;
    }
  }

  async function choose() {
    const d = await pickFolder(t("pick.organize"));
    if (d) await load(d);
  }

  async function go() {
    working = true;
    try {
      const done = await apply(chosen);
      undoable = await canUndo();
      await load(dir);
      result = done;
    } catch (e) {
      result = t("org.error", { e: String(e) });
    } finally {
      working = false;
    }
  }

  async function back() {
    working = true;
    try {
      const done = await undo();
      undoable = await canUndo();
      if (dir) await load(dir);
      result = done;
    } catch (e) {
      result = t("org.error", { e: String(e) });
    } finally {
      working = false;
    }
  }

  onMount(async () => {
    undoable = await canUndo();
    if (start) await load(start);
  });
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && !working && onclose()} />

<div class="veil" role="presentation" onclick={(e) => e.target === e.currentTarget && !working && onclose()}>
  <div class="win" role="dialog" aria-modal="true" aria-label={t("org.title")}>
    <header class="titlebar">
      <span>⇅ {t("org.title")}{dir ? ` · ${baseName(dir)}` : ""}</span>
      <button class="close" onclick={onclose} disabled={working} title={t("close")}>×</button>
    </header>
    <div class="bar">
      <button class="primary" onclick={choose} disabled={working}>{t("org.choose")}</button>
      {#if undoable}<button onclick={back} disabled={working} title={t("org.undo.tip")}>{t("org.undo")}</button>{/if}
      <span class="count">{working ? t("org.working") : count(plans.length, "album").toUpperCase()}</span>
    </div>
    <p class="intro"><Rich text={t("org.intro", { folder: t("org.folder") })} /></p>
    <div class="list">
      {#if status}<p class="status">{status}</p>{/if}
      {#each plans as p (p.path)}
        <div class="album" class:off={!picked[p.path]}>
          <div class="head">
            <label>
              <input type="checkbox" bind:checked={picked[p.path]} disabled={!!p.error || p.renames.length + p.aside.length === 0} />
              <b>{p.name}</b>
            </label>
            <span class="sum">
              {#if p.error}<em class="err">{p.error}</em>
              {:else if !p.renames.length && !p.aside.length}<em class="ok">{t("org.tidy")}</em>
              {:else}
                {t("org.toRename", { n: p.renames.length })}{#if p.aside.length} · <em class="warn">{t("lib.unknown", { n: p.aside.length })}</em>{/if}
                {#if p.kept} · {t("org.kept", { n: p.kept })}{/if}
              {/if}
            </span>
            {#if p.renames.length || p.aside.length}
              <button class="more" onclick={() => (open[p.path] = !open[p.path])}>{open[p.path] ? t("org.hide") : t("org.show")}</button>
            {/if}
          </div>
          {#if open[p.path]}
            <table>
              <tbody>
                {#each p.renames as m}
                  <tr><td>{m.from}</td><td class="arrow">→</td><td>{m.to}</td></tr>
                {/each}
                {#each p.aside as m}
                  <tr class="aside"><td>{m.from}</td><td class="arrow">→</td><td>{m.to}</td></tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </div>
      {/each}
    </div>
    <footer>
      {#if result}<span class="result">{result}</span>{/if}
      <button class="primary" onclick={go} disabled={working || !chosen.length}>
        {t("org.go", {
          folders: count(chosen.length, "folder"),
          what: count(totals.renames, "rename") + (totals.aside ? `, ${t("org.aside", { n: totals.aside })}` : ""),
        })}
      </button>
    </footer>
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
    width: min(980px, 94vw);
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
    padding: 8px 8px 0;
  }
  .count {
    margin-left: auto;
    padding: 3px 10px;
    background: #071713;
    color: #63ffd8;
    font: 11px "Lucida Console", monospace;
    letter-spacing: 1px;
  }
  .intro {
    margin: 6px 10px;
    font-size: 11.5px;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0 8px;
    padding: 6px;
    background: #ebe3cf;
    box-shadow:
      inset 1px 1px 0 #6b6150,
      inset -1px -1px 0 #fff8e8;
  }
  .status {
    font: 11px "Lucida Console", monospace;
  }
  .album {
    padding: 4px 6px;
    border-bottom: 1px solid #c9bfa6;
    content-visibility: auto;
    contain-intrinsic-size: auto 28px;
  }
  .album.off b {
    opacity: 0.55;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .head label {
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
    flex: 1;
  }
  .head b {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sum {
    font-size: 11px;
    white-space: nowrap;
  }
  .warn {
    color: #a8320f;
    font-style: normal;
    font-weight: bold;
  }
  .ok {
    color: #2c6b3a;
    font-style: normal;
  }
  .err {
    color: #a8320f;
  }
  .more {
    padding: 1px 6px;
    font-size: 11px;
  }
  table {
    width: 100%;
    margin: 4px 0 2px 22px;
    font: 11px "Lucida Console", monospace;
    border-collapse: collapse;
  }
  td {
    padding: 1px 4px;
  }
  .arrow {
    width: 16px;
    color: #6b6150;
  }
  tr.aside td:last-child {
    color: #a8320f;
  }
  footer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
  }
  footer .primary {
    margin-left: auto;
  }
  .result {
    font-size: 11.5px;
  }
</style>
