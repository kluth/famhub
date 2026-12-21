<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';

	/** Ein Wert zum Abschreiben oder Kopieren, z. B. die Weiterleitungs-URI für Google. */
	let { label, value, testid }: { label: string; value: string; testid?: string } = $props();
	const id = $props.id();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			// Ohne HTTPS gibt es keine Zwischenablage – der Text lässt sich markieren
		}
	}
</script>

<div class="space-y-2">
	<p class="label" id="{id}-label">{label}</p>
	<code
		class="block rounded-control border border-line-strong bg-raised p-3 font-mono text-sm break-all select-all"
		aria-labelledby="{id}-label"
		data-testid={testid}
	>
		{value}
	</code>
	<button type="button" class="btn-secondary" onclick={copy}>
		{#if copied}<Check class="size-4" aria-hidden="true" />Kopiert
		{:else}<Copy class="size-4" aria-hidden="true" />{label} kopieren{/if}
	</button>
	<span class="sr-only" role="status">{copied ? `${label} kopiert` : ''}</span>
</div>
