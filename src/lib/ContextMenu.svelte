<script lang="ts" module>
  export interface MenuItem {
    label?: string;
    /** A greyed title line. */
    heading?: string;
    sep?: boolean;
    checked?: boolean;
    disabled?: boolean;
    hint?: string;
    action?: () => void;
    sub?: MenuItem[];
  }
</script>

<script lang="ts">
  // The app's own right-click menu, in the Model 98 look. Submenus open to the side on hover.
  import { tick } from "svelte";
  import Self from "./ContextMenu.svelte";

  let { x, y, items, onclose, nested = false }: { x: number; y: number; items: MenuItem[]; onclose: () => void; nested?: boolean } = $props();

  let el: HTMLDivElement;
  let pos = $state({ left: 0, top: 0 });
  let open = $state<{ i: number; x: number; y: number } | null>(null);
  let timer = 0;

  // Keep the menu inside the window.
  $effect(() => {
    items;
    pos = { left: x, top: y };
    tick().then(() => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      let left = x, top = y;
      if (left + r.width > innerWidth - 4) left = nested ? x - r.width - (el.parentElement?.offsetWidth ?? 0) : innerWidth - r.width - 4;
      if (top + r.height > innerHeight - 4) top = Math.max(4, innerHeight - r.height - 4);
      pos = { left: Math.max(4, left), top };
    });
  });

  function enter(i: number, e: MouseEvent) {
    clearTimeout(timer);
    const it = items[i];
    if (!it.sub || it.disabled) {
      timer = window.setTimeout(() => (open = null), 180);
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    open = { i, x: r.right - 2, y: r.top - 4 };
  }

  function run(it: MenuItem, i: number, e: MouseEvent) {
    if (it.disabled) return;
    if (it.sub) {
      enter(i, e);
      return;
    }
    it.action?.();
    onclose();
  }
</script>

<div class="cmenu" bind:this={el} style:left="{pos.left}px" style:top="{pos.top}px" role="menu" tabindex="-1" oncontextmenu={(e) => e.preventDefault()}>
  {#each items as it, i}
    {#if it.sep}
      <hr />
    {:else if it.heading}
      <div class="head" title={it.heading}>{it.heading}</div>
    {:else}
      <button
        role="menuitem"
        class:active={open?.i === i}
        disabled={it.disabled}
        title={it.hint ?? ""}
        onmouseenter={(e) => enter(i, e)}
        onclick={(e) => run(it, i, e)}
      >
        <span class="check">{it.checked ? "✔" : ""}</span>
        <span class="label">{it.label}</span>
        {#if it.sub}<span class="arrow">▸</span>{/if}
      </button>
    {/if}
  {/each}
</div>
{#if open && items[open.i]?.sub}
  <Self x={open.x} y={open.y} items={items[open.i].sub!} {onclose} nested />
{/if}

<style>
  .cmenu {
    position: fixed;
    z-index: 200;
    min-width: 180px;
    max-width: 300px;
    max-height: calc(100vh - 8px);
    overflow: auto;
    padding: 3px;
    background: var(--putty, #d3c9b1);
    border: 1px solid #2c2418;
    box-shadow:
      inset 1px 1px 0 #fff8e8,
      inset -1px -1px 0 #6b6150,
      3px 4px 0 rgba(0, 0, 0, 0.35);
    font: 12px Tahoma, Verdana, sans-serif;
  }
  button {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    padding: 3px 8px 3px 2px;
    border: 0;
    background: none;
    box-shadow: none;
    text-align: left;
    color: var(--ink, #1d1a14);
    font: inherit;
    min-height: 0;
  }
  button:hover:not(:disabled),
  button.active {
    background: linear-gradient(90deg, #4b1f3a, #b5542c);
    color: #fff3dc;
  }
  button:disabled {
    color: #8a7f6a;
  }
  .check {
    width: 16px;
    text-align: center;
    flex: none;
    font-size: 11px;
  }
  .label {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .arrow {
    font-size: 10px;
    margin-left: 10px;
  }
  .head {
    padding: 3px 8px 2px 20px;
    font-weight: bold;
    font-size: 11px;
    color: #6b6150;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  hr {
    border: 0;
    border-top: 1px solid #8f846f;
    border-bottom: 1px solid #fff8e8;
    margin: 3px 2px;
  }
</style>
