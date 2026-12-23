<script lang="ts">
	import { invalidate } from '$app/navigation';
	import DepartureBoard from '#lib/components/DepartureBoard.svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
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

	/** Symbol je Stand, damit man es ohne Lesen erkennt */
	const STATUS_ICON: Record<string, string> = {
		out: '🚚',
		failed: '⚠️',
		transit: '📦',
		pre: '🏷️',
		unknown: '📦',
		delivered: '✅'
	};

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
			<p class="text-sm text-muted">Daten: Transitous · © OpenStreetMap-Mitwirkende</p>
		</div>
	{/if}
	{#if parcels.length}
		<section
			class="flex shrink-0 flex-col gap-3 {data.boards.length ? 'w-96' : 'grow'}"
			aria-label="Pakete"
		>
			<h2 class="text-2xl font-bold">📦 Pakete</h2>
			<ul class="flex flex-col gap-2">
				{#each parcels as p (p.id)}
					<li
						class="flex items-center gap-4 rounded-card border p-4 {p.status === 'out'
							? 'border-accent bg-accent-soft'
							: p.status === 'failed'
								? 'border-warn/50 bg-warn-soft'
								: 'border-line bg-surface'}"
						data-testid="kiosk-parcel"
					>
						<span class="text-5xl leading-none" aria-hidden="true">
							{STATUS_ICON[p.status] ?? '📦'}
						</span>
						<span class="min-w-0 grow">
							<span class="block text-xl font-bold break-words hyphens-auto">
								{p.label ??
									`Paket von ${isCarrier(p.carrier) ? CARRIERS[p.carrier].name : p.carrier}`}
							</span>
							<span class="block text-lg">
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
							</span>
							{#if nameOf(p.memberId)}<span class="block text-base text-muted">
									für {nameOf(p.memberId)}
								</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if !data.boards.length && !parcels.length}
		<KioskEmpty
			icon="🚏"
			title="Keine Haltestellen und keine Pakete."
			text="Mit einer Haltestelle zeigt das Tablet, wann ihr los müsst. Pakete erscheinen hier bis zur Zustellung."
			app="Unterwegs"
		/>
	{/if}
</div>
