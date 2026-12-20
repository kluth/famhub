<script lang="ts">
	import EventForm from '#lib/components/EventForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.event.title} · FamHub</title></svelte:head>

<a href="/app/calendar" class="text-sm text-teal-800">← Kalender</a>
<h1 class="text-2xl font-bold">{data.event.title}</h1>

<FormError {form} />

{#if !data.event.writable}
	<p class="alert-error">
		Dieser Termin stammt aus einem Kalender, in den FamHub nicht schreiben darf.
	</p>
{/if}
{#if data.event.recurring}
	<p class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
		Teil einer Terminserie: Änderungen gelten nur für diesen einen Termin.
	</p>
{/if}

<form method="POST" action="?/update" class="space-y-4 card">
	<fieldset disabled={!data.event.writable} class="space-y-4">
		<EventForm
			calendars={data.calendars}
			members={data.members}
			initial={data.initial}
			lockCalendar
		/>
	</fieldset>
	{#if data.event.writable}
		<button class="btn-primary">Speichern</button>
	{/if}
</form>

{#if data.event.writable}
	<form
		method="POST"
		action="?/delete"
		class="flex items-center justify-between card"
		onsubmit={(e) => {
			if (!confirm(`„${data.event.title}“ löschen?`)) e.preventDefault();
		}}
	>
		<p class="text-sm text-stone-600">
			Termin löschen{data.event.recurring ? ' (nur diesen)' : ''}
		</p>
		<button class="btn-danger">Löschen</button>
	</form>
{/if}
