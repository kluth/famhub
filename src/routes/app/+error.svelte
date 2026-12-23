<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/ErrorView.svelte';
</script>

<svelte:head>
	<title>{page.status === 404 ? 'Nicht gefunden' : 'Fehler'} · FamHub</title>
</svelte:head>

<!-- Innerhalb der App-Navigation: Kopf und untere Leiste bleiben, der Weg zurück ist da -->
<ErrorView
	status={page.status}
	message={page.error?.message}
	home="/app"
	homeLabel="Zur Übersicht"
/>
