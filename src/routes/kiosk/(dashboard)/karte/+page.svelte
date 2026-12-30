<script lang="ts">
	import MapView from '#lib/components/MapView.svelte';
	import PlaceRecheck from '#lib/components/PlaceRecheck.svelte';
	import ScrollMore from '#lib/components/ScrollMore.svelte';
	import { distanceLabel } from '#lib/maps.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Weit weg gefundene Orte (Namensvettern?) nicht auf die Karte – sie würden alles verkleinern
	const found = $derived(data.stops.filter((s) => s.place && !s.place.far));
	const suspect = $derived(data.stops.filter((s) => s.place?.far));
	const missing = $derived(data.stops.length - found.length - suspect.length);
	const points = $derived(
		found.flatMap((s) =>
			s.place
				? [
						{
							id: s.key,
							title: s.title,
							when: s.when,
							color: s.color,
							lat: s.place.lat,
							lon: s.place.lon
						}
					]
				: []
		)
	);
</script>

<svelte:head><title>Wohin geht's? · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<h1 class="text-4xl font-black">🗺️ Wohin geht's?</h1>
	{#if !data.enabled}
		<p class="card text-2xl">Die Karte ist in den Kalender-Einstellungen ausgeschaltet.</p>
	{:else if !data.stops.length}
		<p class="card text-2xl" data-testid="kiosk-map-empty">
			In den nächsten sieben Tagen hat kein Termin einen Ort.
		</p>
	{:else}
		<div class="grid min-h-0 grow grid-cols-[1fr_24rem] gap-4">
			<MapView
				{points}
				home={data.home}
				attribution={data.attribution}
				label="Karte der nächsten Termine"
				class="h-full min-h-0"
				big
			/>
			<ScrollMore class="min-h-0 rounded-card border border-line bg-surface">
				<ol class="divide-y divide-line" data-testid="kiosk-map-stops">
					{#each found as s, i (s.key)}
						<li class="flex items-start gap-3 p-3">
							<span
								class="grid size-10 shrink-0 place-items-center rounded-full text-xl font-bold text-[#111]"
								style="background:{s.color}"
								aria-hidden="true"
							>
								{i + 1}
							</span>
							<div class="min-w-0">
								<p class="text-xl font-semibold">{s.title}</p>
								<p class="text-lg text-muted">
									{s.when}{s.place?.km != null ? ` · ${distanceLabel(s.place.km)}` : ''}
								</p>
								<p class="truncate text-base text-muted">{s.location}</p>
							</div>
						</li>
					{/each}
				</ol>
				{#if suspect.length}
					<p class="p-3 text-base text-warn" data-testid="kiosk-map-suspect">
						Weit weg gefunden – Ort prüfen: {suspect.map((x) => x.title).join(', ')}
					</p>
				{/if}
				{#if missing}
					<p class="p-3 text-base text-muted">
						{missing === 1 ? 'Ein Ort wird' : `${missing} Orte werden`} noch gesucht.
					</p>
				{/if}
			</ScrollMore>
		</div>
	{/if}
</div>

<PlaceRecheck active={data.searching} />
