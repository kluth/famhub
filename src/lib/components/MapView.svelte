<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import type { LatLon, MapPoint } from '#lib/maps.js';
	import { MAX_ZOOM } from '#lib/maps.js';

	/**
	 * Karte (Leaflet) mit nummerierten Punkten und – falls bekannt – dem Zuhause. Die Kartenbilder
	 * kommen von FamHub selbst (`/media/map/…`). Mit `onpick` setzt ein Tipp auf die Karte eine Stelle.
	 */
	let {
		points,
		home = null,
		attribution,
		label = 'Karte',
		class: cls = 'h-72',
		big = false,
		onpick
	}: {
		points: MapPoint[];
		home?: LatLon | null;
		attribution: string;
		label?: string;
		class?: string;
		/** Größere Nummern und Knöpfe (Tablet) */
		big?: boolean;
		onpick?: (at: LatLon) => void;
	} = $props();

	let box = $state<HTMLDivElement>();
	let leaflet = $state<typeof import('leaflet')>();
	let map = $state<import('leaflet').Map>();

	const esc = (s: string) =>
		s.replace(
			/[&<>"']/g,
			(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c
		);

	$effect(() => {
		if (!box) return;
		const el = box;
		let gone = false;
		let created: import('leaflet').Map | undefined;
		void import('leaflet').then((L) => {
			if (gone) return;
			created = L.map(el, {
				zoomControl: true,
				attributionControl: true,
				scrollWheelZoom: false
			});
			created.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
			const zoom = el.querySelectorAll<HTMLAnchorElement>('.leaflet-control-zoom a');
			zoom[0]?.setAttribute('title', 'Größer');
			zoom[0]?.setAttribute('aria-label', 'Größer');
			zoom[1]?.setAttribute('title', 'Kleiner');
			zoom[1]?.setAttribute('aria-label', 'Kleiner');
			L.tileLayer('/media/map/{z}/{x}/{y}', {
				maxZoom: MAX_ZOOM,
				attribution: esc(attribution)
			}).addTo(created);
			leaflet = L;
			map = created;
		});
		return () => {
			gone = true;
			created?.remove();
			map = undefined;
		};
	});

	// Punkte und Ausschnitt bei jeder Änderung neu setzen
	$effect(() => {
		const L = leaflet;
		const m = map;
		if (!L || !m) return;
		const size = big ? 40 : 30;
		const layer = L.layerGroup().addTo(m);
		const all: [number, number][] = [];
		if (home) {
			const marker = L.marker([home.lat, home.lon], {
				icon: L.divIcon({
					className: 'map-home',
					html: '<span aria-hidden="true">🏠</span>',
					iconSize: [size, size]
				}),
				title: 'Zuhause',
				keyboard: false,
				interactive: false
			});
			marker.addTo(layer);
			all.push([home.lat, home.lon]);
		}
		points.forEach((p, i) => {
			const marker = L.marker([p.lat, p.lon], {
				icon: L.divIcon({
					className: 'map-pin',
					html: `<span style="background:${esc(p.color ?? 'var(--color-accent)')}">${i + 1}</span>`,
					iconSize: [size, size]
				}),
				title: p.title
			});
			const link = p.href ? `<br><a href="${esc(p.href)}">Öffnen</a>` : '';
			marker.bindPopup(
				`<strong>${esc(p.title)}</strong>${p.when ? `<br>${esc(p.when)}` : ''}${link}`
			);
			marker.addTo(layer);
			marker.getElement()?.setAttribute('aria-label', `${i + 1}: ${p.title}`);
			all.push([p.lat, p.lon]);
		});
		if (all.length === 1) m.setView(all[0], 15);
		else if (all.length > 1) m.fitBounds(L.latLngBounds(all), { padding: [36, 36], maxZoom: 16 });
		else m.setView([51.1, 10.4], 5);
		return () => {
			layer.remove();
		};
	});

	// Tippen setzt eine Stelle (Ort korrigieren)
	$effect(() => {
		const m = map;
		const pick = onpick;
		if (!m || !pick) return;
		const handler = (e: import('leaflet').LeafletMouseEvent) =>
			pick({ lat: e.latlng.lat, lon: e.latlng.lng });
		m.on('click', handler);
		m.getContainer().style.cursor = 'crosshair';
		return () => {
			m.off('click', handler);
			m.getContainer().style.cursor = '';
		};
	});
</script>

<div
	bind:this={box}
	class="map-view z-0 overflow-hidden rounded-card border border-line {big ? 'map-big' : ''} {cls}"
	role="region"
	aria-label={label}
	data-testid="map"
	data-points={points.length}
></div>

<style>
	.map-view :global(.leaflet-container) {
		font: inherit;
		background: var(--color-surface);
	}
	.map-view :global(.map-pin span),
	.map-view :global(.map-home span) {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		border-radius: 9999px;
		border: 3px solid #fff;
		color: #111;
		font-weight: 800;
		box-shadow: 0 2px 6px rgb(0 0 0 / 0.5);
	}
	.map-view :global(.map-home span) {
		background: #fff;
		border-color: var(--color-line-strong);
	}
	.map-big :global(.map-pin span) {
		font-size: 1.25rem;
	}
	.map-big :global(.leaflet-control-zoom a) {
		width: 3rem;
		height: 3rem;
		line-height: 3rem;
		font-size: 1.75rem;
	}
	.map-view :global(.leaflet-popup-content) {
		font-size: 1rem;
		color: #111;
	}
	.map-view :global(.leaflet-control-attribution) {
		font-size: 0.7rem;
		background: rgb(255 255 255 / 0.85);
		color: #222;
	}
	.map-view :global(.leaflet-control-attribution a) {
		color: #1a4f9c;
		text-decoration: underline;
	}
</style>
