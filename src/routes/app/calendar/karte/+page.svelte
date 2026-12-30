<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import PlaceRecheck from '#lib/components/PlaceRecheck.svelte';
	import { distanceLabel } from '#lib/maps.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const found = $derived(data.stops.filter((s) => s.place));
	const missing = $derived(data.stops.filter((s) => !s.place));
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
							lon: s.place.lon,
							href: `/app/calendar/${s.id}`
						}
					]
				: []
		)
	);
</script>

<svelte:head><title>Termine auf der Karte · FamHub</title></svelte:head>

<BackLink href="/app/calendar" label="Kalender" />
<h1 class="text-2xl font-bold">Termine auf der Karte</h1>
<p class="text-muted">Wohin es in den nächsten zwei Wochen geht.</p>

{#if !data.enabled}
	<p class="card">
		Die Karte ist ausgeschaltet. Einschalten unter
		<a class="link" href="/app/calendar/settings#karte">Kalender-Einstellungen</a>.
	</p>
{:else if !data.stops.length}
	<p class="card" data-testid="map-empty">
		In den nächsten zwei Wochen hat kein Termin einen Ort. Trag beim Termin unter „Ort“ eine Adresse
		ein – dann erscheint er hier.
	</p>
{:else}
	<MapView
		{points}
		home={data.home}
		attribution={data.attribution}
		label="Karte der nächsten Termine"
		class="h-[50vh] min-h-72"
	/>
	<ol class="divide-y divide-line card" data-testid="map-stops">
		{#each found as s, i (s.key)}
			<li class="flex min-h-11 items-center gap-3 py-2">
				<span
					class="grid size-8 shrink-0 place-items-center rounded-full font-bold text-[#111]"
					style="background:{s.color}"
					aria-hidden="true"
				>
					{i + 1}
				</span>
				<a href="/app/calendar/{s.id}" class="min-w-0 grow">
					<span class="block font-semibold">{s.title}</span>
					<span class="block text-sm text-muted">
						{s.when} · {s.location}{s.place?.km != null ? ` · ${distanceLabel(s.place.km)}` : ''}
					</span>
				</a>
			</li>
		{/each}
	</ol>
	{#if missing.length}
		<section class="space-y-2 card" aria-labelledby="missing-heading" data-testid="map-missing">
			<h2 id="missing-heading" class="font-bold">Noch nicht auf der Karte</h2>
			<p class="text-sm text-muted">
				FamHub sucht diese Orte noch – oder hat sie nicht gefunden. Am Termin kannst du die Stelle
				selbst antippen.
			</p>
			<ul class="space-y-1">
				{#each missing as s (s.key)}
					<li>
						<a class="link" href="/app/calendar/{s.id}">{s.title}</a>
						<span class="text-sm text-muted">· {s.when} · {s.location}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<PlaceRecheck active={data.searching} />
