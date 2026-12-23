<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import WasteChip from './WasteChip.svelte';
	import { pickupDayLabel, type Pickup, type PickupDay, type pickupHint } from '#lib/waste.js';

	/**
	 * Müllabfuhr auf den Startseiten: was heute/morgen raus muss (hervorgehoben) und die
	 * nächsten Abholtage danach.
	 */
	let {
		hint,
		days,
		today,
		hour,
		variant
	}: {
		hint: ReturnType<typeof pickupHint>;
		days: PickupDay[];
		today: string;
		/** Stunde in der Zeitzone der Familie: spät abends lautet der Hinweis anders */
		hour?: number;
		variant: 'kiosk' | 'app';
	} = $props();

	const later = $derived(days.filter((d) => d.date !== hint?.pickups[0]?.date));
	const kiosk = $derived(variant === 'kiosk');
</script>

{#snippet chips(list: Pickup[], size: 'sm' | 'md' | 'lg')}
	<span class="flex min-w-0 flex-wrap gap-1.5">
		{#each list as p, i (p.type)}
			{#if i > 0}<span class="sr-only">, </span>{/if}
			<WasteChip pickup={p} {size} />
		{/each}
	</span>
{/snippet}

<div class="flex items-center gap-2 font-bold {kiosk ? 'text-sm text-muted' : 'text-lg'}">
	<Trash2 class="size-5 shrink-0 text-warn" aria-hidden="true" />
	<svelte:element this={kiosk ? 'h3' : 'h2'}>Müllabfuhr</svelte:element>
</div>

{#if hint}
	<p class="mt-2 space-y-1.5" data-testid={kiosk ? 'waste-hint' : 'waste-hint-app'}>
		<span class="block font-bold text-warn {kiosk ? 'text-lg' : 'text-base'}">
			{#if kiosk}
				{hint.when === 'Morgen' ? 'Morgen rausstellen:' : 'Heute Müllabfuhr:'}
			{:else}
				{hint.when}:
			{/if}
		</span>
		{@render chips(hint.pickups, kiosk ? 'lg' : 'md')}
	</p>
	{#if !kiosk && hint.when === 'Morgen'}
		<p class="mt-1.5 text-sm text-muted">
			{hour !== undefined && hour >= 21
				? 'Noch heute rausstellen – morgen früh kommt die Abfuhr.'
				: 'Heute Abend rausstellen.'}
		</p>
	{/if}
{/if}

{#if later.length}
	<ul
		class="space-y-1.5 {hint ? 'mt-3 border-t border-line pt-3' : 'mt-2'}"
		aria-label={hint ? 'Danach' : 'Nächste Abholungen'}
	>
		{#each later as day (day.date)}
			<li class="flex items-center gap-3" data-testid="waste-next">
				<span
					class="shrink-0 text-sm font-semibold {day.date === today ? 'text-warn' : 'text-muted'}"
				>
					{pickupDayLabel(day.date, today)}
				</span>
				{@render chips(day.pickups, kiosk ? 'md' : 'sm')}
			</li>
		{/each}
	</ul>
{/if}
