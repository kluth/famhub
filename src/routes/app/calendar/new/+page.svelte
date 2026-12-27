<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import SecretPicker from '#lib/components/SecretPicker.svelte';
	import { enhanced } from '#lib/forms.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Neuer Termin · FamHub</title></svelte:head>

<BackLink href="/app/calendar" label="Kalender" />
<h1 class="text-2xl font-bold">Neuer Termin</h1>

<!-- Feldfehler stehen am Feld; oben nur, was keinem Feld gehört -->
{#if !form?.field}<FormError {form} />{/if}

<form method="POST" class="space-y-4 card" {@attach enhanced()}>
	<EventForm
		calendars={data.calendars}
		members={data.members}
		initial={data.initial}
		error={form}
	/>
	<SecretPicker members={data.members} me={data.me} allowPrivate={data.allowPrivate} />
	<button class="btn-primary w-full sm:w-auto">Termin speichern</button>
</form>
