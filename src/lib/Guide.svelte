<script lang="ts">
  import type { FormatDef, SlotDef } from "./cases";
  import { t } from "./i18n.svelte";
  import Rich from "./Rich.svelte";

  let { format, discs, slots, onclose }: { format: FormatDef; discs: number; slots: SlotDef[]; onclose: () => void } = $props();

  interface Row {
    key: string;
    label: string;
    hint: string;
    names: string[];
    icon: string;
  }

  /** File names recognised for each part (first one is the recommended one). */
  const NAMES: Record<string, string[]> = {
    front: ["Front", "Cover", "Folder", "Portada", "Frente"],
    back: ["Back", "Inlay", "Rear", "Contratapa"],
    spine: ["Spine", "Lomo", "Side"],
    trayInside: ["Back Tray", "Back, Tray", "Tray"],
    frontCard: ["Front, Spine", "Front Card", "Front (151×118)"],
    frontCardInside: ["Front Tray", "Front, Tray", "Front Card Inside"],
    cover: ["Outside", "Cover", "J-Card"],
    insideCover: ["Inside", "Inside Cover", "Interior"],
    innerSleeve: ["Inner Sleeve", "Funda interna"],
    bookletBack: ["Booklet Back"],
    obi: ["Obi", "Obi Front"],
    obiBack: ["Obi Back"],
    slipcover: ["Slipcase", "Slipcover", "O-Card", "J-Card"],
    slipFront: ["Slipcase Front"],
    slipBack: ["Slipcase Back"],
    slipSpine: ["Slipcase Spine"],
    sticker: ["Sticker", "Hype Sticker", "Pegatina"],
    topSticker: ["Top Sticker", "Title Strip", "Wrap Around Label"],
  };

  const ICON: Record<string, string> = {
    front: "front",
    back: "back",
    spine: "spine",
    trayInside: "tray",
    frontCard: "front",
    frontCardInside: "tray",
    cover: "outside",
    insideCover: "inside",
    innerSleeve: "innerSleeve",
    bookletBack: "bookletBack",
    obi: "obi",
    obiBack: "obiBack",
    slipcover: "slip",
    slipFront: "slipFront",
    slipBack: "slipBack",
    slipSpine: "slipSpine",
    sticker: "sticker",
    topSticker: "topSticker",
  };

  const rows = $derived.by((): Row[] => {
    const out: Row[] = [];
    for (const s of slots) {
      const disc = s.id.match(/^disc(\d+)$/);
      const matrix = s.id.match(/^matrix(\d+)$/);
      const sides = format.family === "vinyl" || format.family === "cassette";
      if (disc && sides) {
        if (+disc[1] > 1) continue;
        out.push({
          key: "disc",
          label: format.family === "cassette" ? "Tape Side A" : "Side A",
          hint: format.family === "cassette" ? t("hint.tapeA") : t("gd.sideA"),
          names: format.family === "cassette" ? ["Tape Side A", "Side A", "Label A"] : ["Side A", "Label A", "Record 2 Side A", "Lado A"],
          icon: format.family === "cassette" ? "tape" : "record",
        });
      } else if (matrix && sides) {
        if (+matrix[1] > 1) continue;
        out.push({
          key: "matrix",
          label: format.family === "cassette" ? "Tape Side B" : "Side B",
          hint: t("gd.sideB"),
          names: format.family === "cassette" ? ["Tape Side B", "Side B", "Label B"] : ["Side B", "Label B", "Record 2 Side B", "Lado B"],
          icon: format.family === "cassette" ? "tape" : "record",
        });
      } else if (disc) {
        const n = +disc[1];
        if (n > 1) continue;
        out.push({
          key: "disc",
          label: discs > 1 ? `Disc 1 … Disc ${discs}` : "Disc",
          hint: t("gd.disc"),
          names: discs > 1 ? ["Disc 1", "Disc 2", "CD1", "CD 2", "CD2/Disc"] : ["Disc", "CD", "Label"],
          icon: "disc",
        });
      } else if (matrix) {
        if (+matrix[1] > 1) continue;
        out.push({
          key: "matrix",
          label: discs > 1 ? "Disc N Matrix" : "Matrix",
          hint: t("gd.matrix"),
          names: discs > 1 ? ["Disc 1 Matrix", "Disc 2 Matrix", "CD2/Matrix"] : ["Matrix", "Disc Matrix"],
          icon: "matrix",
        });
      } else {
        out.push({ key: s.id, label: s.label, hint: s.hint, names: [...(NAMES[s.id] ?? [s.label]), ...(s.id === "cover" ? [t("gd.wholeSpread")] : [])], icon: ICON[s.id] ?? "front" });
      }
    }
    const caseEnd = out.findIndex((r) => r.key === "disc");
    out.splice(caseEnd < 0 ? out.length : caseEnd, 0, {
      key: "booklet",
      label: "Booklet Page #",
      hint: t("gd.pages"),
      names: ["Booklet Page 01", "Booklet 02-03", "Booklet 04", "Booklet/01"],
      icon: "booklet",
    });
    out.push({
      key: "extra",
      label: "Insert · Card · Postcard",
      hint: t("gd.extra"),
      names: ["Insert", "Insert 1 Front", "Insert 1 Back", "Card", "Postcard", "Poster"],
      icon: "extra",
    });
    return out;
  });

  let hover = $state<string | null>(null);

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
  }
</script>

<svelte:window onkeydown={onKey} />

{#snippet icon(kind: string)}
  <svg viewBox="0 0 120 84" aria-hidden="true">
    <defs>
      <radialGradient id="silver-{kind}" cx="50%" cy="50%" r="50%">
        <stop offset="0.15" stop-color="#f4f4f4" />
        <stop offset="0.5" stop-color="#b9c7d6" />
        <stop offset="0.75" stop-color="#e9d6f2" />
        <stop offset="1" stop-color="#9fb0c0" />
      </radialGradient>
    </defs>
    {#if kind === "front" || kind === "sticker" || kind === "obi"}
      <!-- closed case from the front -->
      <rect x="30" y="10" width="64" height="64" class="case" />
      <rect x="26" y="10" width="5" height="64" class="case dim" />
      <rect x="34" y="14" width="56" height="56" class={kind === "front" ? "hl" : "paper"} />
      {#if kind === "sticker"}<rect x="70" y="18" width="17" height="10" rx="2" class="hl" />{/if}
      {#if kind === "obi"}<rect x="26" y="10" width="15" height="64" class="hl" />{/if}
    {:else if kind === "topSticker"}
      <polygon points="26,22 86,22 96,12 36,12" class="hl2" />
      <rect x="26" y="22" width="60" height="54" class="case" />
      <polygon points="86,22 96,12 96,66 86,76" class="case dim" />
      <rect x="34" y="22" width="44" height="6" class="hl" />
      <polygon points="34,22 78,22 86,14 42,14" class="hl" />
    {:else if kind === "back" || kind === "obiBack"}
      <rect x="22" y="14" width="76" height="58" class="case" />
      <rect x="22" y="14" width="5" height="58" class={kind === "back" ? "hl2" : "paper"} />
      <rect x="93" y="14" width="5" height="58" class={kind === "back" ? "hl2" : "paper"} />
      <rect x="27" y="14" width="66" height="58" class={kind === "back" ? "hl" : "paper"} />
      {#if kind === "obiBack"}<rect x="82" y="14" width="16" height="58" class="hl" />{/if}
    {:else if kind === "spine"}
      <!-- isometric case, spine highlighted -->
      <polygon points="40,14 96,14 104,22 48,22" class="case dim" />
      <polygon points="48,22 104,22 104,76 48,76" class="paper" />
      <polygon points="40,14 48,22 48,76 40,68" class="hl" />
    {:else if kind === "tray"}
      <!-- open case: lid on the left, tray with the disc removed on the right -->
      <rect x="6" y="14" width="52" height="56" class="case dim" />
      <rect x="62" y="14" width="52" height="56" class="hl" />
      <circle cx="88" cy="42" r="22" class="ghost" />
      <circle cx="88" cy="42" r="4" class="case" />
    {:else if kind === "outside" || kind === "inside"}
      <!-- flat wrap: back | spine | front -->
      <rect x="6" y="18" width="50" height="48" class="hl" />
      <rect x="56" y="18" width="8" height="48" class="hl2" />
      <rect x="64" y="18" width="50" height="48" class="hl" />
      <text x="31" y="45" class="lbl">{kind === "outside" ? "BACK" : t("gd.left")}</text>
      <text x="60" y="45" class="lbl v">{kind === "outside" ? "◆" : "·"}</text>
      <text x="89" y="45" class="lbl">{kind === "outside" ? "FRONT" : t("gd.right")}</text>
    {:else if kind === "disc"}
      <circle cx="60" cy="42" r="34" class="hl" />
      <circle cx="60" cy="42" r="12" class="case dim" />
      <circle cx="60" cy="42" r="5" class="bg" />
      <text x="60" y="24" class="lbl">1</text>
    {:else if kind === "record"}
      <circle cx="60" cy="42" r="36" class="case" />
      <circle cx="60" cy="42" r="28" class="ghost" />
      <circle cx="60" cy="42" r="13" class="hl" />
      <circle cx="60" cy="42" r="2" class="bg" />
    {:else if kind === "tape"}
      <rect x="14" y="14" width="92" height="58" rx="5" class="case" />
      <rect x="20" y="18" width="80" height="32" class="hl" />
      <rect x="40" y="30" width="40" height="12" class="bg" />
      <circle cx="48" cy="36" r="4" class="paper" />
      <circle cx="72" cy="36" r="4" class="paper" />
    {:else if kind === "matrix"}
      <circle cx="60" cy="42" r="34" fill="url(#silver-{kind})" class="hlstroke" />
      <circle cx="60" cy="42" r="12" class="case dim" />
      <circle cx="60" cy="42" r="5" class="bg" />
      <text x="60" y="71" class="lbl small">ABC-123</text>
    {:else if kind === "booklet"}
      <rect x="12" y="16" width="48" height="52" class="hl" />
      <rect x="60" y="16" width="48" height="52" class="hl" />
      <line x1="60" y1="16" x2="60" y2="68" class="fold" />
      <text x="36" y="46" class="lbl">2</text>
      <text x="84" y="46" class="lbl">3</text>
    {:else if kind === "bookletBack"}
      <rect x="36" y="16" width="52" height="52" class="hl" />
      <rect x="32" y="16" width="4" height="52" class="paper" />
      <text x="62" y="46" class="lbl">{t("gd.last")}</text>
    {:else if kind === "slip" || kind === "slipFront" || kind === "slipBack" || kind === "slipSpine"}
      <!-- slipcase box with the case sliding out to the right -->
      <rect x="66" y="18" width="46" height="50" class="case dim" />
      <polygon points="18,12 70,12 78,18 26,18" class="paper" />
      <polygon points="26,18 78,18 78,74 26,74" class={kind === "slip" || kind === "slipFront" ? "hl" : "paper"} />
      <polygon points="18,12 26,18 26,74 18,68" class={kind === "slip" || kind === "slipSpine" ? "hl2" : "paper"} />
      {#if kind === "slipBack"}<text x="52" y="48" class="lbl">BACK</text>{/if}
    {:else if kind === "innerSleeve"}
      <rect x="10" y="12" width="60" height="60" class="case dim" />
      <rect x="44" y="16" width="56" height="54" class="hl" />
      <circle cx="96" cy="43" r="20" class="ghost" />
    {:else if kind === "extra"}
      <rect x="18" y="22" width="44" height="54" transform="rotate(-8 40 49)" class="paper" />
      <rect x="54" y="10" width="54" height="40" transform="rotate(6 81 30)" class="hl" />
      <text x="81" y="34" class="lbl small" transform="rotate(6 81 30)">POSTCARD</text>
    {/if}
  </svg>
{/snippet}

<div class="veil" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="win" role="dialog" aria-modal="true" aria-label={t("gd.title")}>
    <header class="titlebar">
      <span class="ttl">📖 {t("gd.title")} · {format.label}</span>
      <button class="close" onclick={onclose} title={t("close")}>×</button>
    </header>
    <div class="gbody">
      <div class="intro">
        <p><Rich text={t("gd.intro")} /></p>
        <p class="small"><Rich text={t("gd.intro2")} /></p>
      </div>
      <table>
        <thead><tr><th>{t("gd.part")}</th><th>{t("gd.where")}</th><th>{t("gd.file")}</th></tr></thead>
        <tbody>
          {#each rows as r (r.key)}
            <tr class:hover={hover === r.key} onmouseenter={() => (hover = r.key)} onmouseleave={() => (hover = null)}>
              <td class="pic">{@render icon(r.icon)}</td>
              <td>
                <strong>{r.label}</strong>
                <small>{r.hint}</small>
              </td>
              <td class="names">
                {#each r.names as n, i}
                  <code class:main={i === 0}>{n}{n.includes("(") ? "" : ".jpg"}</code>
                {/each}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <div class="keys">
        <b>{t("gd.keys")}</b>
        <dl>
          <dt>{t("key.space")}</dt><dd>{t("key.space.do")}</dd>
          <dt>{t("key.shiftSpace")}</dt><dd>{t("play.back")}</dd>
          <dt>← →</dt><dd>{t("key.arrows.do")}</dd>
          <dt>{t("key.homeEnd")}</dt><dd>{t("key.homeEnd.do")}</dd>
          <dt>1 2 3 4 5</dt><dd>{t("key.views.do")}</dd>
          <dt>C · B · E · D · T</dt><dd>{t("key.modes.do")}</dd>
          <dt>R</dt><dd>{t("play.spin.tip")}</dd>
          <dt>F</dt><dd>{t("key.full.do")}</dd>
          <dt>P · V · M · I</dt><dd>{t("key.export.do")}</dd>
          <dt>K</dt><dd>{t("key.compare.do")}</dd>
          <dt>O · L · G</dt><dd>{t("key.open.do")}</dd>
        </dl>
      </div>
      <div class="example">
        <b>{t("gd.example")}</b>
        <pre>{t("gd.exampleRoot")}/
├─ Front.jpg
├─ Back.jpg
├─ Spine.jpg
├─ Tray.jpg
├─ Obi.jpg
├─ Booklet/
│  ├─ Booklet Page 01.jpg
│  └─ Booklet Page 02-03.jpg
├─ CD1/
│  ├─ Disc.jpg
│  └─ Matrix.jpg
├─ CD2/
│  └─ Disc.jpg
└─ Insert 1 Front.jpg / Insert 1 Back.jpg</pre>
      </div>
    </div>
  </div>
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    background: rgba(20, 8, 16, 0.45);
    display: grid;
    place-items: center;
    z-index: 50;
  }
  .win {
    width: min(860px, 92vw);
    max-height: 86vh;
    display: flex;
    flex-direction: column;
    background: var(--putty, #d3c9b1);
    box-shadow:
      inset 1px 1px 0 #fff8e8,
      inset -1px -1px 0 #6b6150,
      4px 6px 0 rgba(0, 0, 0, 0.35);
    border: 1px solid #2c2418;
  }
  .titlebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 6px 4px 10px;
    background: linear-gradient(90deg, #4b1f3a, #b5542c);
    color: #fff3dc;
    font: bold 12px Tahoma, sans-serif;
    letter-spacing: 0.04em;
  }
  .close {
    width: 20px;
    height: 18px;
    padding: 0;
    line-height: 14px;
    font-weight: bold;
  }
  .gbody {
    overflow: auto;
    padding: 12px 14px 14px;
    font: 12px Tahoma, sans-serif;
    color: #2c2418;
  }
  .intro p {
    margin: 0 0 6px;
    line-height: 1.45;
  }
  .small {
    color: #5a4f3e;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    background: #ebe3cf;
    box-shadow:
      inset 1px 1px 0 #6b6150,
      inset -1px -1px 0 #fff8e8;
  }
  th {
    text-align: left;
    font-size: 11px;
    padding: 4px 8px;
    background: #bfb497;
    border-bottom: 1px solid #6b6150;
  }
  td {
    padding: 4px 8px;
    vertical-align: middle;
    border-bottom: 1px dotted #a99d82;
  }
  tr.hover td {
    background: #fff4d6;
  }
  td strong {
    display: block;
    font-size: 12.5px;
  }
  td small {
    display: block;
    color: #5a4f3e;
    font-size: 11px;
    line-height: 1.35;
  }
  .pic {
    width: 96px;
  }
  .pic svg {
    width: 90px;
    height: 63px;
    display: block;
    background: #071713;
    border: 1px solid #2c2418;
  }
  .names {
    width: 44%;
  }
  .names code {
    display: inline-block;
    margin: 1px 2px;
  }
  .names code.main {
    background: #8dff5a;
    border-color: #3f8a1f;
    font-weight: bold;
  }
  .example {
    margin-top: 10px;
  }
  .keys {
    margin-top: 10px;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 3px 12px;
    margin: 4px 0 0;
    padding: 8px 10px;
    background: #ebe3cf;
    box-shadow:
      inset 1px 1px 0 #6b6150,
      inset -1px -1px 0 #fff8e8;
  }
  dt {
    font: bold 11px "Lucida Console", monospace;
  }
  dd {
    margin: 0;
    font-size: 11.5px;
  }
  pre {
    margin: 4px 0 0;
    padding: 8px 10px;
    background: #071713;
    color: #63ffd8;
    font: 11px/1.45 "Lucida Console", monospace;
  }
  /* drawing styles */
  :global(.pic svg .case) {
    fill: #2e3a44;
    stroke: #6f8597;
    stroke-width: 1;
  }
  :global(.pic svg .dim) {
    opacity: 0.6;
  }
  :global(.pic svg .paper) {
    fill: #384650;
    stroke: #6f8597;
    stroke-width: 0.8;
  }
  :global(.pic svg .hl) {
    fill: #d9471c;
    stroke: #ffd2a8;
    stroke-width: 1.2;
  }
  :global(.pic svg .hl2) {
    fill: #f08a3c;
    stroke: #ffd2a8;
    stroke-width: 1;
  }
  :global(.pic svg .hlstroke) {
    stroke: #d9471c;
    stroke-width: 2.5;
  }
  :global(.pic svg .ghost) {
    fill: none;
    stroke: #63ffd8;
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  :global(.pic svg .bg) {
    fill: #071713;
  }
  :global(.pic svg .fold) {
    stroke: #ffd2a8;
    stroke-width: 1;
  }
  :global(.pic svg .lbl) {
    fill: #fff3dc;
    font: bold 10px Tahoma, sans-serif;
    text-anchor: middle;
  }
  :global(.pic svg .lbl.small) {
    font-size: 7px;
  }
  :global(.pic svg .lbl.v) {
    font-size: 7px;
  }
</style>
