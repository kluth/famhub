<script lang="ts">
	import EventForm from '#lib/components/EventForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Neuer Termin · FamHub</title></svelte:head>

<a href="/app/calendar" class="text-sm text-teal-800">← Kalender</a>
<h1 class="text-2xl font-bold">Neuer Termin</h1>

<FormError {form} />

<form method="POST" class="space-y-4 card">
	<EventForm calendars={data.calendars} members={data.members} initial={data.initial} />
	<button class="btn-primary">Termin speichern</button>
</form>
