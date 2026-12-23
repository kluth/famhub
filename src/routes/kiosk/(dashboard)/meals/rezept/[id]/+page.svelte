<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { dishIngredients } from '#lib/recipes/dish.js';
	import { formatQuantity } from '#lib/recipes/quantity.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const dish = $derived(data.dish);
	// svelte-ignore state_referenced_locally
	let portions = $state(data.dish.servings ?? 4);
	const scaled = $derived(dishIngredients(dish.ingredients, dish.servings, portions));
	/** Abgehakte Schritte – nur auf diesem Gerät, zum Mitlesen beim Kochen */
	let done = $state<number[]>([]);

	function toggle(i: number) {
		done = done.includes(i) ? done.filter((d) => d !== i) : [...done, i];
	}
</script>

<section
	class="flex min-h-0 grow flex-col gap-5 rounded-card border border-line bg-surface p-6"
	aria-label="Rezept {dish.name}"
>
	<div class="flex items-center gap-4">
		<a
			href="/kiosk/meals"
			class="flex size-14 shrink-0 items-center justify-center rounded-full border border-line bg-raised"
			aria-label="Zurück zum Essensplan"
		>
			<ChevronLeft class="size-7" aria-hidden="true" />
		</a>
		{#if dish.image}
			<img
				src={dish.image}
				alt=""
				class="size-16 shrink-0 rounded-card object-cover"
				referrerpolicy="no-referrer"
			/>
		{:else}
			<span class="text-5xl" aria-hidden="true">{dish.icon}</span>
		{/if}
		<h2 class="grow text-3xl font-bold break-words hyphens-auto">{dish.name}</h2>
		{#if dish.minutes}<span class="shrink-0 text-xl text-muted">⏱️ {dish.minutes} Min.</span>{/if}
	</div>

	<div class="grid min-h-0 grow grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6">
		<div class="flex min-h-0 flex-col gap-3">
			<div class="flex items-center justify-between gap-3">
				<h3 class="text-2xl font-bold">Zutaten</h3>
				{#if dish.servings}
					<div class="flex items-center gap-2" role="group" aria-label="Portionen">
						<button
							type="button"
							class="flex size-14 items-center justify-center rounded-full border border-line bg-raised active:scale-95"
							onclick={() => (portions = Math.max(1, portions - 1))}
							aria-label="Eine Portion weniger"
						>
							<Minus class="size-6" aria-hidden="true" />
						</button>
						<span class="min-w-24 text-center text-xl font-semibold" data-testid="kiosk-portions">
							{portions} Port.
						</span>
						<button
							type="button"
							class="flex size-14 items-center justify-center rounded-full border border-line bg-raised active:scale-95"
							onclick={() => (portions = Math.min(30, portions + 1))}
							aria-label="Eine Portion mehr"
						>
							<Plus class="size-6" aria-hidden="true" />
						</button>
					</div>
				{/if}
			</div>
			<ul class="min-h-0 divide-y divide-line overflow-y-auto text-2xl">
				{#each scaled as ing, i (i)}
					<li class="py-2" data-testid="kiosk-ingredient">
						<span class="font-semibold">{formatQuantity(ing.amount, ing.unit) ?? ''}</span>
						{ing.name}
						{#if ing.note}<span class="text-muted">({ing.note})</span>{/if}
					</li>
				{:else}
					<li class="py-2 text-muted">Keine Zutaten hinterlegt.</li>
				{/each}
			</ul>
		</div>

		<div class="flex min-h-0 flex-col gap-3">
			<h3 class="text-2xl font-bold">Zubereitung</h3>
			{#if dish.stepsLang === 'en'}<p class="text-muted">Anleitung im Original (englisch).</p>{/if}
			<ol class="min-h-0 space-y-3 overflow-y-auto">
				{#each dish.steps as s, i (i)}
					<li>
						<button
							type="button"
							class="flex w-full gap-4 rounded-card border p-4 text-left text-xl leading-snug {done.includes(
								i
							)
								? 'border-line bg-canvas text-subtle line-through'
								: 'border-line bg-raised'}"
							aria-pressed={done.includes(i)}
							onclick={() => toggle(i)}
						>
							<span
								class="flex size-10 shrink-0 items-center justify-center rounded-full font-bold {done.includes(
									i
								)
									? 'bg-accent text-on-accent'
									: 'bg-accent-soft text-accent'}"
								aria-hidden="true"
							>
								{#if done.includes(i)}<Check class="size-6" strokeWidth={3} />{:else}{i + 1}{/if}
							</span>
							<span>{s}</span>
						</button>
					</li>
				{:else}
					<li class="text-xl text-muted">Keine Zubereitung hinterlegt.</li>
				{/each}
			</ol>
		</div>
	</div>
</section>
