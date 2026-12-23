<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/ErrorView.svelte';
	import { onMount } from 'svelte';
	import { isNightHour } from '#lib/time.js';

	// Unbekannte Adressen landen immer hier (ohne App- oder Tablet-Rahmen): Bereich an der URL erkennen
	const kiosk = $derived(page.url.pathname.startsWith('/kiosk'));
	// Ohne Familiendaten: Uhrzeit des Tablets (nicht des Servers) und die üblichen Nachtgrenzen
	let night = $state(false);
	onMount(() => {
		night = kiosk && isNightHour(new Date().getHours());
	});
</script>

<svelte:head>
	<title>{page.status === 404 ? 'Nicht gefunden' : 'Fehler'} · FamHub</title>
</svelte:head>

<main class={kiosk ? 'flex min-h-screen flex-col' : ''}>
	{#if kiosk}
		<ErrorView
			status={page.status}
			message={page.error?.message}
			variant="tablet"
			home="/kiosk"
			homeLabel="Zur Übersicht"
			{night}
			fullscreen
		/>
	{:else}
		<ErrorView
			status={page.status}
			message={page.error?.message}
			home="/"
			homeLabel="Zur Startseite"
			fullscreen
		/>
	{/if}
</main>
