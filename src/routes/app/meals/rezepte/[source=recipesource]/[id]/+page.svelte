<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { MEAL_SLOTS, SLOT_LABELS } from '#lib/meals.js';
	import { formatQuantity, isPantryStaple, scaleIngredient } from '#lib/recipes/quantity.js';
	import { SOURCE_LABELS } from '#lib/recipes/types.js';
	import { weekStart } from '#lib/chores/schedule.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let portions = $state(data.familySize);
	// svelte-ignore state_referenced_locally
	let plan = $state(!!data.plan);

	const recipe = $derived(data.recipe);
	const factor = $derived(portions / recipe.servings);
	const scaled = $derived(recipe.ingredients.map((i) => scaleIngredient(i, factor)));
	const backParams = $derived(data.plan ? `?date=${data.plan.date}&slot=${data.plan.slot}` : '');

	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });

	function step(delta: number) {
		portions = Math.min(30, Math.max(1, portions + delta));
	}
</script>

<svelte:head><title>{recipe.title} · Rezepte · FamHub</title></svelte:head>

<div class="flex items-start gap-3">
	<a class="btn-ghost px-2" href="/app/meals/rezepte{backParams}" aria-label="Zurück zur Suche">
		<ChevronLeft class="size-5" aria-hidden="true" />
	</a>
	<div class="min-w-0">
		<h1 class="text-2xl font-bold break-words hyphens-auto">{recipe.title}</h1>
		<p class="text-sm text-muted">
			{[recipe.info, SOURCE_LABELS[recipe.source], `Original für ${recipe.servings} Portionen`]
				.filter(Boolean)
				.join(' · ')}
		</p>
	</div>
</div>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status" data-testid="recipe-saved">
		{form.saved}
		<a class="underline" href="/app/meals/{form.date ? weekStart(form.date) : ''}">
			Zum Essensplan
		</a>
		{#if form.dishId}
			· <a class="underline" href="/app/meals/rezeptbuch/{form.dishId}">Im Rezeptbuch</a>
		{/if}
	</p>
{/if}

{#if recipe.image}
	<img
		src={recipe.image}
		alt=""
		class="max-h-64 w-full rounded-card object-cover"
		referrerpolicy="no-referrer"
	/>
{/if}

<form method="POST" action="?/use" {@attach enhanced(keep)} class="space-y-4">
	<section class="space-y-4 card">
		<div>
			<label class="label" for="title">Name im Essensplan</label>
			<input
				class="input"
				id="title"
				name="title"
				value={recipe.title.slice(0, 60)}
				maxlength="60"
				required
			/>
			{#if recipe.lang === 'en'}
				<p class="mt-1 text-xs text-muted">
					Gern auf Deutsch umbenennen – so steht es dann im Plan.
				</p>
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-3">
			<span class="label mb-0" id="portions-label">Portionen</span>
			<div class="flex items-center gap-1" role="group" aria-labelledby="portions-label">
				<button
					type="button"
					class="btn-secondary px-3"
					onclick={() => step(-1)}
					aria-label="Eine Portion weniger"
				>
					<Minus class="size-4" aria-hidden="true" />
				</button>
				<input
					class="input w-16 text-center"
					name="portions"
					type="number"
					min="1"
					max="30"
					bind:value={portions}
					aria-label="Portionen"
					data-testid="recipe-portions"
				/>
				<button
					type="button"
					class="btn-secondary px-3"
					onclick={() => step(1)}
					aria-label="Eine Portion mehr"
				>
					<Plus class="size-4" aria-hidden="true" />
				</button>
			</div>
		</div>
	</section>

	<section class="space-y-2 card" aria-labelledby="zutaten">
		<h2 class="text-lg font-bold" id="zutaten">Zutaten für {portions} Portionen</h2>
		<p class="hint text-xs text-muted">Angehakt = kommt auf die Einkaufsliste.</p>
		<ul class="divide-y divide-line">
			{#each scaled as ing, i (i)}
				<li>
					<label class="flex items-start gap-3 py-2" data-testid="recipe-ingredient">
						<input
							type="checkbox"
							name="take"
							value={i}
							class="mt-1 size-5 rounded"
							checked={!isPantryStaple(ing.name)}
						/>
						<span>
							<span class="font-semibold" data-testid="recipe-quantity">
								{formatQuantity(ing.amount, ing.unit) ?? ''}
							</span>
							{ing.name}
							{#if ing.note}<span class="text-sm text-muted">({ing.note})</span>{/if}
						</span>
					</label>
				</li>
			{/each}
		</ul>
	</section>

	<section class="space-y-4 card">
		<h2 class="text-lg font-bold">Übernehmen</h2>
		<label class="flex items-center gap-3">
			<input type="checkbox" name="plan" class="size-5 rounded" bind:checked={plan} />
			<span>In den Essensplan eintragen</span>
		</label>
		{#if plan}
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="date">Tag</label>
					<input
						class="input"
						id="date"
						name="date"
						type="date"
						value={data.plan?.date ?? data.today}
						required
					/>
				</div>
				<div>
					<label class="label" for="slot">Mahlzeit</label>
					<select class="input" id="slot" name="slot" value={data.plan?.slot ?? 'dinner'}>
						{#each MEAL_SLOTS as s (s)}<option value={s}>{SLOT_LABELS[s]}</option>{/each}
					</select>
				</div>
			</div>
		{/if}
		<label class="flex items-center gap-3">
			<input type="checkbox" name="dish" class="size-5 rounded" checked />
			<span>
				Ins Rezeptbuch (mit Zutaten für {portions} Portionen und Zubereitung) – geplante Rezepte kommen
				immer hinein
			</span>
		</label>
		<div>
			<label class="label" for="listId">Angehakte Zutaten auf die Einkaufsliste</label>
			<select class="input" id="listId" name="listId" value={data.lists[0]?.id ?? ''}>
				<option value="">Nicht auf die Einkaufsliste</option>
				{#each data.lists as l (l.id)}<option value={l.id}>{l.icon} {l.name}</option>{/each}
			</select>
			<p class="hint mt-1 text-xs text-muted">
				Steht etwas schon auf der Liste, werden die Mengen zusammengerechnet.
			</p>
		</div>
		<button class="btn-primary">Übernehmen</button>
	</section>
</form>

{#if recipe.steps.length}
	<section class="space-y-2 card">
		<h2 class="text-lg font-bold">Zubereitung</h2>
		{#if recipe.lang === 'en'}<p class="text-xs text-muted">
				Anleitung im Original (englisch).
			</p>{/if}
		<ol class="list-decimal space-y-2 pl-5">
			{#each recipe.steps as s, i (i)}<li>{s}</li>{/each}
		</ol>
	</section>
{/if}
{#if recipe.sourceUrl}
	<a class="btn-ghost" href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer external">
		<ExternalLink class="size-4" aria-hidden="true" /> Original-Rezept öffnen
	</a>
{/if}
