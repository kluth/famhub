<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Pantry from '#lib/components/Pantry.svelte';
	import StockExtras from '#lib/components/StockExtras.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	let tab = $state<'dated' | 'staples'>('dated');
	const submit = (onSuccess?: (data: Record<string, unknown> | undefined) => void) =>
		kioskSubmit(ctx, onSuccess);
</script>

<section
	class="flex min-h-0 grow flex-col rounded-card border border-line bg-surface p-6"
	aria-labelledby="pantry-title"
>
	<div class="mb-4 flex items-center gap-3">
		<a href="/kiosk/shopping" class="btn-ghost size-14 p-0" aria-label="Zurück zur Einkaufsliste">
			<ArrowLeft class="size-7" aria-hidden="true" />
		</a>
		<h2 id="pantry-title" class="text-2xl font-bold">🥫 Vorrat &amp; Haltbarkeit</h2>
		<div class="ml-auto flex gap-2" role="group" aria-label="Ansicht">
			<button
				type="button"
				class="btn-secondary min-h-14 text-xl {tab === 'dated' ? 'border-accent' : ''}"
				aria-pressed={tab === 'dated'}
				onclick={() => (tab = 'dated')}
			>
				Mit Datum
			</button>
			<button
				type="button"
				class="btn-secondary min-h-14 text-xl {tab === 'staples' ? 'border-accent' : ''}"
				aria-pressed={tab === 'staples'}
				onclick={() => (tab = 'staples')}
			>
				Grundvorrat &amp; Reste
			</button>
		</div>
	</div>
	{#if tab === 'dated'}
		<Pantry
			items={data.items}
			recipes={data.recipes}
			today={data.today}
			large
			recipeHref={(id) => `/kiosk/meals/rezept/${id}`}
			{submit}
		/>
	{:else}
		<div class="min-h-0 grow overflow-y-auto pr-1">
			<StockExtras stock={data.stock} today={data.today} large {submit} />
		</div>
	{/if}
</section>
