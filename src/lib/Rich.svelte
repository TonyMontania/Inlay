<script lang="ts">
  // A translated text with `code` and **bold** marks.
  let { text }: { text: string } = $props();
  const parts = $derived(text.split(/(`[^`]+`|\*\*[^*]+\*\*)/));
</script>

{#each parts as p}{#if p.startsWith("`")}<code>{p.slice(1, -1)}</code>{:else if p.startsWith("**")}<b>{p.slice(2, -2)}</b>{:else}{p}{/if}{/each}
