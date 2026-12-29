<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let name = $state('');
	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
</script>

<svelte:head>
	<title>{data.title}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 p-4">
	<h1 class="text-2xl font-bold">{data.title}</h1>
	{#if data.note}<p>{data.note}</p>{/if}
	<p class="text-sm text-muted">
		Trag dich ein, dann weiß jeder, wer was übernimmt. Die Liste wird am {dateFmt.format(
			new Date(`${data.expiresOn}T00:00:00Z`)
		)} gelöscht – mit allen Namen.
	</p>
	<FormError {form} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
	<div>
		<label class="label" for="who">Dein Name</label>
		<input
			class="input"
			id="who"
			bind:value={name}
			maxlength="40"
			placeholder="z. B. Familie Becker"
			autocomplete="name"
		/>
	</div>
	<ul class="divide-y divide-line card">
		{#each data.items as i (i.id)}
			<li class="flex items-center gap-2 py-2" data-testid="shared-item">
				<span class="flex-1">{i.text}</span>
				{#if i.takenBy}
					<span class="text-sm font-semibold">{i.takenBy}</span>
				{:else}
					<form method="POST" action="?/take" {@attach enhanced()}>
						<input type="hidden" name="id" value={i.id} />
						<input type="hidden" name="name" value={name} />
						<button class="btn-secondary" aria-label="Übernehme ich: {i.text}">
							Übernehme ich
						</button>
					</form>
				{/if}
			</li>
		{:else}
			<li class="py-2 text-muted">Noch nichts eingetragen.</li>
		{/each}
	</ul>
	{#if data.othersAdd}
		<form method="POST" action="?/add" class="space-y-2" {@attach enhanced()}>
			<input type="hidden" name="name" value={name} />
			<label class="label" for="add">Ich bringe noch etwas anderes mit</label>
			<div class="flex gap-2">
				<input class="input flex-1" id="add" name="text" maxlength="80" required />
				<button class="btn-primary">Eintragen</button>
			</div>
		</form>
	{/if}
</main>
