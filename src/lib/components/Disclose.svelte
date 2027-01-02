<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import type { Snippet } from 'svelte';

	/**
	 * Einstellungen innerhalb einer Karte: zu sieht man nur „Fahrplan einstellen ▾“, antippen zeigt
	 * das Formular. So bleibt die Karte selbst (Name, Stand von heute) kurz.
	 */
	let {
		label,
		open = $bindable(false),
		children,
		testid
	}: { label: string; open?: boolean; children: Snippet; testid?: string } = $props();
</script>

<details class="group" bind:open data-testid={testid} data-fold>
	<summary
		class="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-accent [&::-webkit-details-marker]:hidden"
	>
		{label}
		<ChevronDown class="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
	</summary>
	<div class="mt-3">{@render children()}</div>
</details>
