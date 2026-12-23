<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/ErrorView.svelte';
	import { hourIn, isNightHour } from '#lib/time.js';

	// Innerhalb des Tablet-Rahmens: Familienzeitzone und eingestellte Nachtzeit gelten
	const night = $derived.by(() => {
		const d = page.data as {
			family?: { timezone?: string };
			screensaver?: { nightStart?: number; nightEnd?: number };
		};
		if (!d.family?.timezone) return false;
		return isNightHour(
			hourIn(new Date(), d.family.timezone),
			d.screensaver?.nightStart,
			d.screensaver?.nightEnd
		);
	});
</script>

<svelte:head>
	<title>{page.status === 404 ? 'Nicht gefunden' : 'Fehler'} · FamHub</title>
</svelte:head>

<ErrorView
	status={page.status}
	message={page.error?.message}
	variant="tablet"
	home="/kiosk"
	homeLabel="Zur Übersicht"
	{night}
/>
