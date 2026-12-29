<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import type { SubmitFunction } from '$app/forms';
	import Pantry from '#lib/components/Pantry.svelte';
	import StockExtras from '#lib/components/StockExtras.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let error = $state<string | null>(null);

	function submit(onSuccess?: (data: Record<string, unknown> | undefined) => void): SubmitFunction {
		return () =>
			async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					error = null;
					onSuccess?.(result.data);
				} else if (result.type === 'failure') {
					error = (result.data as { error?: string } | undefined)?.error ?? 'Fehler.';
				} else if (result.type === 'error') {
					error = 'Das hat nicht geklappt.';
				}
			};
	}
</script>

<svelte:head><title>Vorrat · FamHub</title></svelte:head>

<div class="flex items-center gap-2">
	<a href="/app/shopping" class="btn-ghost size-11 p-0" aria-label="Zurück zur Einkaufsliste">
		<ArrowLeft class="size-5" aria-hidden="true" />
	</a>
	<h1 class="text-2xl font-bold">Vorrat &amp; Haltbarkeit</h1>
</div>

{#if error}
	<p class="alert-error" role="alert">{error}</p>
{/if}

<Pantry
	items={data.items}
	recipes={data.recipes}
	today={data.today}
	recipeHref={(id) => `/app/meals/rezeptbuch/${id}`}
	{submit}
/>

<StockExtras stock={data.stock} today={data.today} showStock={false} {submit} />
