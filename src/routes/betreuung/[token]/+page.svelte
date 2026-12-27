<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Ferienbetreuung · {data.family}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 p-4">
	<h1 class="text-2xl font-bold">🏖️ Hallo {data.name}!</h1>
	<p class="text-muted">
		{data.family} sucht noch jemanden für diese Ferientage. Kreuz an, was du übernehmen kannst – die Eltern
		bekommen sofort Bescheid.
	</p>
	<FormError {form} />
	{#if form && 'accepted' in form}
		<p class="alert-success" role="status">Danke! Ist eingetragen.</p>
	{/if}
	{#if data.mine.length}
		<p class="card" data-testid="care-mine">Du übernimmst: {data.mine.join(', ')}</p>
	{/if}
	{#if data.open.length === 0}
		<p class="card text-muted">Alles geregelt – gerade ist kein Tag mehr offen.</p>
	{:else}
		<form method="POST" action="?/accept" class="space-y-3" {@attach enhanced()}>
			<ul class="space-y-2">
				{#each data.open as d (d.day)}
					<li class="card" data-testid="care-open-day">
						<p class="font-semibold">{d.label}</p>
						<div class="flex flex-wrap gap-4">
							{#each d.children as c (c.id)}
								<label class="flex items-center gap-2">
									<input type="checkbox" name="pick" value="{c.id}|{d.day}" />
									{c.name}
								</label>
							{/each}
						</div>
					</li>
				{/each}
			</ul>
			<button class="btn-primary">Ich übernehme</button>
		</form>
	{/if}
</main>
