<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import ChoreForm from '#lib/components/ChoreForm.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{data.chore.title} · FamHub</title></svelte:head>

<BackLink href="/app/chores" label="Aufgaben" />
<h1 class="text-2xl font-bold">{data.chore.icon} {data.chore.title}</h1>

<FormError {form} />

<form method="POST" action="?/update" class="space-y-4 card">
	<ChoreForm members={data.members} initial={data.chore} today={data.today} />
	<button class="btn-primary">Speichern</button>
</form>

<form
	method="POST"
	action="?/archive"
	class="flex items-center justify-between gap-4 card"
	onsubmit={(e) => {
		if (!confirm(`„${data.chore.title}“ entfernen? Gesammelte Punkte bleiben erhalten.`)) {
			e.preventDefault();
		}
	}}
>
	<p class="hint text-sm text-muted">Aufgabe entfernen – gesammelte Punkte bleiben erhalten.</p>
	<button class="btn-danger">Entfernen</button>
</form>
