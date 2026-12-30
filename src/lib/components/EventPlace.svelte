<script lang="ts">
	import MapPin from '@lucide/svelte/icons/map-pin';
	import MapView from './MapView.svelte';
	import { enhanced } from '#lib/forms.js';
	import Navigation from '@lucide/svelte/icons/navigation';
	import { distanceKm, distanceLabel, routeLinks, type LatLon } from '#lib/maps.js';
	import { hereAllowed, locateHere } from '#lib/here.js';

	/** Ort eines Termins in der App: Karte, Entfernung, Route – und die Stelle korrigieren */
	let {
		title,
		location,
		place,
		home,
		attribution,
		canFix
	}: {
		title: string;
		location: string;
		place:
			(LatLon & { label: string | null; manual: boolean; km: number | null; far?: boolean }) | null;
		home: LatLon | null;
		attribution: string;
		canFix: boolean;
	} = $props();

	let fixing = $state(false);
	let picked = $state<LatLon | null>(null);
	const shown = $derived(picked ?? place);
	/** Eigene Position (nur im Browser, geht nicht an den Server) */
	let here = $state<LatLon | null>(null);
	let hereError = $state('');
	let locating = $state(false);
	const hereKm = $derived(here && shown ? distanceKm(here, shown) : null);
	const links = $derived(shown ? routeLinks(shown, title, here ?? home) : null);

	async function findHere() {
		locating = true;
		hereError = '';
		const result = await locateHere();
		locating = false;
		if ('at' in result) here = result.at;
		else hereError = result.error;
	}

	$effect(() => {
		// Schon erlaubt (z. B. am Handy)? Dann ohne Knopf
		void hereAllowed().then((ok) => {
			if (ok) void findHere();
		});
	});
</script>

<section class="space-y-3 card" aria-labelledby="place-heading" data-testid="event-place">
	<h2 id="place-heading" class="flex items-center gap-2 font-bold">
		<MapPin class="size-5 text-muted" aria-hidden="true" />Wo?
	</h2>
	<p>
		{location}
		{#if place?.km != null}<span class="text-muted" data-testid="place-distance">
				· {distanceLabel(place.km)} von zu Hause (Luftlinie)
			</span>{/if}
	</p>
	{#if hereKm != null}
		<p class="text-sm" data-testid="place-here" role="status">
			<Navigation class="inline size-4 text-muted" aria-hidden="true" />
			{distanceLabel(hereKm)} von dir (Luftlinie)
		</p>
	{/if}
	{#if place?.far && !picked}
		<p class="alert-warn text-sm" data-testid="place-far">
			Gefunden wurde ein Ort weit weg von zu Hause{place.label ? ` (${place.label})` : ''} – vielleicht
			ein gleichnamiger Ort woanders.{canFix
				? ' Stimmt das nicht, tippe unten die richtige Stelle an.'
				: ''}
		</p>
	{/if}
	{#if place && !home && canFix}
		<p class="text-sm text-muted" data-testid="place-no-home">
			Für die Entfernung von zu Hause: <a
				class="text-accent underline"
				href="/app/settings#zuhause"
			>
				Adresse des Haushalts eintragen
			</a>.
		</p>
	{/if}
	{#if place?.label && !place.manual}
		<p class="text-sm text-muted">Gefunden: {place.label}</p>
	{/if}
	{#if !place && !picked}
		<p class="text-sm text-muted" data-testid="place-missing">
			Noch nicht auf der Karte – FamHub sucht den Ort bei OpenStreetMap.{canFix
				? ' Du kannst die Stelle auch selbst antippen.'
				: ''}
		</p>
	{/if}

	<MapView
		points={shown ? [{ id: 'place', title, lat: shown.lat, lon: shown.lon }] : []}
		{home}
		{attribution}
		label="Karte: {title}"
		onpick={fixing ? (at: LatLon) => (picked = at) : undefined}
	/>

	{#if links}
		<div class="flex flex-wrap gap-2">
			{#if !here}
				<button type="button" class="btn-secondary" onclick={findHere} disabled={locating}>
					<Navigation class="size-4" aria-hidden="true" />{locating
						? 'Suche Standort …'
						: 'Entfernung von mir'}
				</button>
			{/if}
			<a class="btn-secondary" href={links.route} target="_blank" rel="noopener noreferrer">
				Route planen
			</a>
			<a class="btn-secondary" href={links.app}>In Karten-App öffnen</a>
		</div>
		{#if hereError}<p class="text-sm text-danger" role="alert">{hereError}</p>{/if}
	{/if}

	{#if canFix}
		{#if fixing}
			<form
				method="POST"
				action="?/place"
				class="flex flex-wrap items-center gap-2"
				{@attach enhanced(() => async ({ update }) => {
					fixing = false;
					picked = null;
					await update();
				})}
			>
				<input type="hidden" name="lat" value={picked?.lat ?? ''} />
				<input type="hidden" name="lon" value={picked?.lon ?? ''} />
				<p class="w-full text-sm" role="status">
					{picked ? 'Stelle gewählt – passt das?' : 'Tippe auf der Karte die richtige Stelle an.'}
				</p>
				<button class="btn-primary" disabled={!picked}>Stelle speichern</button>
				<button
					type="button"
					class="btn-secondary"
					onclick={() => {
						fixing = false;
						picked = null;
					}}
				>
					Abbrechen
				</button>
			</form>
		{:else}
			<div class="flex flex-wrap gap-2">
				<button type="button" class="btn-ghost" onclick={() => (fixing = true)}>
					{place ? 'Stelle stimmt nicht? Korrigieren' : 'Stelle selbst antippen'}
				</button>
				{#if place?.manual}
					<form method="POST" action="?/placeReset" {@attach enhanced()}>
						<button class="btn-ghost">Wieder suchen lassen</button>
					</form>
				{/if}
			</div>
		{/if}
	{/if}
</section>
