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

<svelte:head><title>Pflegetagebuch {data.name} · FamHub</title></svelte:head>

<div class="print:hidden">
	<BackLink href="/app/health/angehoerige" label="Angehörige pflegen" />
</div>
<h1 class="text-2xl font-bold">Pflegetagebuch {data.name}</h1>
<p class="hint text-sm text-muted print:hidden">
	Für den Begutachtungstermin beim Medizinischen Dienst: was wann wie lange gebraucht wurde.
</p>
<pre class="card font-sans text-sm whitespace-pre-wrap" data-testid="diary-text">{data.text}</pre>
<div class="flex flex-wrap gap-2 print:hidden">
	<button type="button" class="btn-primary" onclick={() => window.print()}>🖨️ Drucken</button>
	<button type="button" class="btn-secondary" onclick={copy}>📋 Kopieren</button>
	{#if copied}<p class="self-center text-sm text-success" role="status">Kopiert.</p>{/if}
</div>
