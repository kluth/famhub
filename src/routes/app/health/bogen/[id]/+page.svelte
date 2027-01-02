<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let copied = $state(false);
	// Änderungen gelten nur für diesen Bogen
	let text = $derived(data.text);
	async function copy() {
		await navigator.clipboard.writeText(text);
		copied = true;
	}
</script>

<svelte:head><title>Gesundheitsbogen {data.name} · FamHub</title></svelte:head>

<div class="print:hidden">
	<BackLink href="/app/health/vorsorge" label="Vorsorge & Jahreslauf" />
</div>
<h1 class="text-2xl font-bold">Gesundheitsbogen {data.name}</h1>
<p class="hint text-sm text-muted print:hidden">
	Aus dem, was in FamHub steht. Ergänzt hier, was fehlt (z. B. Lebensmittel-Allergien,
	Schwimmabzeichen) – geändert wird nur dieser Bogen.
</p>
<label class="sr-only" for="sheet-text">Gesundheitsbogen</label>
<textarea
	id="sheet-text"
	class="input min-h-96 font-mono text-sm print:border-0"
	bind:value={text}
	data-testid="sheet"></textarea>
<div class="flex flex-wrap gap-2 print:hidden">
	<button type="button" class="btn-primary" onclick={() => window.print()}>🖨️ Drucken</button>
	<button type="button" class="btn-secondary" onclick={copy}>📋 Kopieren</button>
	{#if copied}<p class="self-center text-sm text-success" role="status">Kopiert.</p>{/if}
</div>
