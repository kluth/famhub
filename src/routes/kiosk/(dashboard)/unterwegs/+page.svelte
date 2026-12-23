<script lang="ts">
	import { invalidate } from '$app/navigation';
	import DepartureBoard from '#lib/components/DepartureBoard.svelte';
	import { liveKey } from '#lib/live-topics.js';
	import {
		CARRIERS,
		STATUS_LABELS,
		expectedText,
		isCarrier,
		type ParcelStatus
	} from '#lib/parcels.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let now = $state(new Date());

	$effect(() => {
		const tick = setInterval(() => (now = new Date()), 10_000);
		const reload = setInterval(() => void invalidate(liveKey('travel')), 60_000);
		return () => {
			clearInterval(tick);
			clearInterval(reload);
		};
	});

	const order: Record<string, number> = {
		out: 0,
		failed: 1,
		transit: 2,
		pre: 3,
		unknown: 4,
		delivered: 5
	};
	const parcels = $derived(
		[...data.parcels].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9))
	);

	function nameOf(id: string | null) {
		return id ? (data.members.find((m) => m.id === id)?.displayName ?? null) : null;
	}
</script>

<svelte:head><title>Unterwegs · FamHub</title></svelte:head>

<!-- Scrollbereich ohne Bedienelemente: per Tastatur erreichbar (axe scrollable-region-focusable) -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="flex min-h-0 grow gap-6 overflow-y-auto"
	tabindex="0"
	role="region"
	aria-label="Abfahrten und Pakete"
>
	{#if data.boards.length}
		<div class="flex min-w-0 grow flex-col gap-6">
			{#each data.boards as b (b.id)}
				<div class="rounded-card border border-line bg-surface p-4">
					<DepartureBoard
						name={b.label ?? b.name}
						walkMinutes={b.walkMinutes}
						departures={b.departures}
						{now}
						timeZone={data.family.timezone}
						count={5}
						large
					/>
				</div>
			{/each}
			<p class="text-xs text-muted">Daten: Transitous · © OpenStreetMap-Mitwirkende</p>
		</div>
	{/if}
	{#if parcels.length}
		<section
			class="flex shrink-0 flex-col gap-2 {data.boards.length ? 'w-80' : 'grow'}"
			aria-label="Pakete"
		>
			<h2 class="text-2xl font-bold">📦 Pakete</h2>
			<ul class="flex flex-col gap-2">
				{#each parcels as p (p.id)}
					<li
						class="rounded-card border p-3 {p.status === 'out'
							? 'border-accent bg-accent-soft'
							: 'border-line bg-surface'}"
						data-testid="kiosk-parcel"
					>
						<p class="text-lg font-bold">
							{p.label ??
								`Paket von ${isCarrier(p.carrier) ? CARRIERS[p.carrier].name : p.carrier}`}
						</p>
						<p>
							<span class="font-semibold">
								{STATUS_LABELS[p.status as ParcelStatus] ?? p.status}
							</span>
							{#if p.status !== 'delivered' && expectedText(p.expectedFrom, p.expectedTo, data.family.timezone, data.today, data.tomorrow)}
								<span class="text-muted">
									· {expectedText(
										p.expectedFrom,
										p.expectedTo,
										data.family.timezone,
										data.today,
										data.tomorrow
									)}
								</span>
							{/if}
						</p>
						{#if nameOf(p.memberId)}<p class="text-sm text-muted">für {nameOf(p.memberId)}</p>{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if !data.boards.length && !parcels.length}
		<p class="text-xl text-muted">Keine Haltestellen und keine Pakete – einrichten in der App.</p>
	{/if}
</div>
