<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import SecretPicker from '#lib/components/SecretPicker.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.event.title} · FamHub</title></svelte:head>

<BackLink href="/app/calendar" label="Kalender" />
<h1 class="text-2xl font-bold">{data.event.title}</h1>

{#if !form?.field}<FormError {form} />{/if}

{#if !data.event.writable}
	<p class="alert-error">
		Dieser Termin stammt aus einem Kalender, in den FamHub nicht schreiben darf.
	</p>
{/if}
{#if data.event.recurring}
	<p class="rounded-control bg-warn-soft p-3 text-sm text-warn">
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
			error={form}
		/>
		<SecretPicker
			members={data.members}
			me={data.me}
			hiddenFrom={data.secret.hiddenFrom}
			privateTo={data.secret.privateTo}
			allowPrivate={data.allowPrivate}
		/>
	</fieldset>
	{#if data.event.writable}
		<button class="btn-primary w-full sm:w-auto">Speichern</button>
	{/if}
</form>

{#if data.event.writable}
	<form
		method="POST"
		action="?/delete"
		class="flex items-center justify-between gap-3 card"
		onsubmit={(e) => {
			if (!confirm(`„${data.event.title}“ löschen?`)) e.preventDefault();
		}}
	>
		<p class="text-sm text-muted">
			Termin löschen{data.event.recurring ? ' (nur diesen)' : ''}
		</p>
		<button class="btn-danger">Löschen</button>
	</form>
{/if}
