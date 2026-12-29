<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import AmpelLights from '#lib/components/AmpelLights.svelte';
	import { ampelState } from '#lib/together.js';
	import { localDate, localTime } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let now = $state(new Date());

	$effect(() => {
		const tick = setInterval(() => (now = new Date()), 5000);
		const refresh = setInterval(() => void invalidateAll(), 10 * 60_000);
		return () => {
			clearInterval(tick);
			clearInterval(refresh);
		};
	});

	const entries = $derived(
		data.ampel.flatMap((a) => {
			const member = data.members.find((m) => m.id === a.memberId);
			const s = ampelState(
				a.wakeTimes,
				a.yellowMinutes,
				localDate(now, data.timezone),
				localTime(now, data.timezone)
			);
			return member && s ? [{ member, ...s, waitPoints: a.waitPoints }] : [];
		})
	);
</script>

<svelte:head><title>Aufsteh-Ampel · FamHub</title></svelte:head>

<!-- Kinderzimmer: nur Rot und gedimmtes Amber auf Schwarz, nichts Weißes (Richtlinien N7–N11) -->
<main
	class="flex h-screen flex-col items-center justify-center gap-10 bg-black p-8 select-none"
	style="color: #b07a1e;"
>
	<h1 class="sr-only">Aufsteh-Ampel</h1>
	{#if entries.length}
		<AmpelLights {entries} full />
	{:else if data.ampel.length}
		<p class="text-4xl font-bold"><span aria-hidden="true">☀️</span> Schönen Tag!</p>
	{:else}
		<p class="max-w-2xl text-center text-3xl leading-snug">
			Noch keine Aufstehzeiten.<br />In der App unter Mehr → Abendroutine einstellen.
		</p>
	{/if}
	<p class="text-7xl font-bold tabular-nums" aria-label="Uhrzeit">
		{localTime(now, data.timezone)}
	</p>
</main>
