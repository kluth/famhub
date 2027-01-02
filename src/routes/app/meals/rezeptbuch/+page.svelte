<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import Search from '@lucide/svelte/icons/search';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let filter = $state('');

	const shown = $derived(
		data.dishes.filter((d) =>
			d.name.toLocaleLowerCase('de-DE').includes(filter.trim().toLocaleLowerCase('de-DE'))
		)
	);
</script>

<svelte:head><title>Rezeptbuch · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div class="flex items-center gap-2">
		<a class="btn-ghost px-2" href="/app/meals" aria-label="Zum Essensplan">
			<ChevronLeft class="size-5" aria-hidden="true" />
		</a>
		<h1 class="text-2xl font-bold">Rezeptbuch</h1>
	</div>
	{#if data.canPlan}
		<a class="btn-secondary" href="/app/meals/rezepte">
			<Search class="size-4" aria-hidden="true" /> Neue Rezepte suchen
		</a>
	{/if}
</div>

<p class="hint text-sm text-muted">
	Alle Lieblingsgerichte und übernommenen Rezepte – mit Zutaten und Zubereitung, auch am Tablet.
</p>

{#if data.dishes.length === 0}
	<p class="card text-muted">
		Noch leer. Rezepte aus der Suche und Lieblingsgerichte aus dem Essensplan landen hier.
	</p>
{:else}
	{#if data.dishes.length > 6}
		<input
			class="input"
			type="search"
			bind:value={filter}
			placeholder="Im Rezeptbuch suchen"
			aria-label="Im Rezeptbuch suchen"
		/>
	{/if}
	<ul class="grid gap-3 sm:grid-cols-2" data-testid="cookbook">
		{#each shown as dish (dish.id)}
			<li>
				<a
					class="flex h-full items-center gap-3 card p-3 hover:border-line-strong"
					href="/app/meals/rezeptbuch/{dish.id}"
					data-testid="cookbook-entry"
				>
					{#if dish.image}
						<img
							src={dish.image}
							alt=""
							class="size-16 shrink-0 rounded-control object-cover"
							loading="lazy"
							referrerpolicy="no-referrer"
						/>
					{:else}
						<span
							class="flex size-16 shrink-0 items-center justify-center rounded-control bg-raised text-3xl"
							aria-hidden="true"
						>
							{dish.icon}
						</span>
					{/if}
					<span class="min-w-0">
						<span class="block font-semibold break-words hyphens-auto">{dish.name}</span>
						<span class="text-sm text-muted">
							{[
								dish.ingredients
									? `${dish.ingredients} ${dish.ingredients === 1 ? 'Zutat' : 'Zutaten'}`
									: 'ohne Zutaten',
								dish.hasRecipe ? 'mit Rezept' : null
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if shown.length === 0}
		<p class="text-muted">Nichts gefunden.</p>
	{/if}
{/if}
