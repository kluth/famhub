<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import PlaceRecheck from '#lib/components/PlaceRecheck.svelte';
	import { distanceKm, distanceLabel, type LatLon } from '#lib/maps.js';
	import { hereAllowed, locateHere } from '#lib/here.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Eigene Position – bleibt im Browser */
	let here = $state<LatLon | null>(null);
	let hereError = $state('');
	let locating = $state(false);

	async function findHere() {
		locating = true;
		hereError = '';
		const result = await locateHere();
		locating = false;
		if ('at' in result) here = result.at;
		else hereError = result.error;
	}

	$effect(() => {
		void hereAllowed().then((ok) => {
			if (ok) void findHere();
		});
	});

	function distances(place: { lat: number; lon: number; km: number | null; far: boolean }) {
		const parts: string[] = [];
		if (place.km != null) parts.push(`${distanceLabel(place.km)} von zu Hause`);
		if (here) parts.push(`${distanceLabel(distanceKm(here, place))} von dir`);
		return parts.length ? ` · ${parts.join(' · ')}` : '';
	}

	// Weit weg gefundene Orte (Namensvettern?) nicht auf die Karte – sie würden alles verkleinern
	const found = $derived(data.stops.filter((s) => s.place && !s.place.far));
	const suspect = $derived(data.stops.filter((s) => s.place?.far));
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
<p class="hint text-muted">Wohin es in den nächsten zwei Wochen geht.</p>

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
	<div class="flex flex-wrap items-center gap-3">
		{#if !here}
			<button type="button" class="btn-secondary" onclick={findHere} disabled={locating}>
				{locating ? 'Suche Standort …' : 'Entfernungen von mir'}
			</button>
		{:else}
			<p class="text-sm text-muted" role="status">Entfernungen auch von deinem Standort.</p>
		{/if}
		{#if !data.home && data.parent}
			<p class="text-sm text-muted" data-testid="map-no-home">
				Für Entfernungen von zu Hause: <a class="link" href="/app/settings#zuhause">
					Adresse des Haushalts eintragen
				</a>.
			</p>
		{/if}
		{#if hereError}<p class="text-sm text-danger" role="alert">{hereError}</p>{/if}
	</div>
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
						{s.when} · {s.location}{s.place ? distances(s.place) : ''}
					</span>
				</a>
			</li>
		{/each}
	</ol>
	{#if suspect.length}
		<section class="space-y-2 card" aria-labelledby="suspect-heading" data-testid="map-suspect">
			<h2 id="suspect-heading" class="font-bold">Ort prüfen</h2>
			<p class="text-sm text-muted">
				Diese Orte hat FamHub weit weg von zu Hause gefunden – vielleicht ein gleichnamiger Ort
				woanders. Am Termin kannst du die richtige Stelle antippen.
			</p>
			<ul class="space-y-1">
				{#each suspect as s (s.key)}
					<li>
						<a class="link" href="/app/calendar/{s.id}">{s.title}</a>
						<span class="text-sm text-muted">
							· {s.when} · {s.location}{s.place?.label ? ` → ${s.place.label}` : ''}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if missing.length}
		<section class="space-y-2 card" aria-labelledby="missing-heading" data-testid="map-missing">
			<h2 id="missing-heading" class="font-bold">Noch nicht auf der Karte</h2>
			<p class="hint text-sm text-muted">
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
