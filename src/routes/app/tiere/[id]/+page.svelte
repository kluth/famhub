<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let copied = $state(false);
	async function copy() {
		await navigator.clipboard.writeText(data.text);
		copied = true;
	}
</script>

<svelte:head><title>Tiersitter-Zettel {data.name} · FamHub</title></svelte:head>

<div class="print:hidden">
	<BackLink href="/app/tiere" label="Haustiere" />
</div>
<h1 class="text-2xl font-bold">Tiersitter-Zettel {data.name}</h1>
<p class="hint text-sm text-muted print:hidden">
	Alles, was der Tiersitter wissen muss – zum Ausdrucken oder per Nachricht schicken.
</p>
<pre class="card font-sans text-sm whitespace-pre-wrap" data-testid="sitter-text">{data.text}</pre>
<div class="flex flex-wrap gap-2 print:hidden">
	<button type="button" class="btn-primary" onclick={() => window.print()}>🖨️ Drucken</button>
	<button type="button" class="btn-secondary" onclick={copy}>📋 Kopieren</button>
	{#if copied}<p class="self-center text-sm text-success" role="status">Kopiert.</p>{/if}
</div>
