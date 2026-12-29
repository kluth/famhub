<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Betreuung gesucht · {data.family}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 p-4">
	<h1 class="text-2xl font-bold">🆘 Hallo {data.name}!</h1>
	<p class="text-lg" data-testid="emergency-ask">
		{data.family} sucht {data.when} von {data.fromTime} bis {data.toTime} Uhr jemanden für
		{data.children.join(', ')}.
	</p>
	{#if data.message}<p class="card">{data.message}</p>{/if}
	<FormError {form} />
	{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

	{#if data.mine}
		<p class="card font-semibold" data-testid="emergency-state">✅ Du übernimmst – danke!</p>
	{:else if data.taken}
		<p class="card" data-testid="emergency-state">Schon geregelt – danke trotzdem!</p>
	{:else}
		{#if data.answer === 'no'}
			<p class="text-sm text-muted" data-testid="emergency-state">
				Du hast abgesagt. Falls es doch klappt:
			</p>
		{/if}
		<form method="POST" action="?/answer" class="flex flex-wrap gap-3" {@attach enhanced()}>
			<button class="btn-primary" name="yes" value="1">Ich kann</button>
			{#if data.answer !== 'no'}
				<button class="btn-secondary" name="yes" value="0">Leider nicht</button>
			{/if}
		</form>
	{/if}
</main>
