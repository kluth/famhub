<script lang="ts">
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { dayLabel } from '#lib/calendar/view.js';
	import { weekStart } from '#lib/chores/schedule.js';
	import { SLOT_LABELS } from '#lib/meals.js';
	import { dishIngredients } from '#lib/recipes/dish.js';
	import { formatQuantity, isPantryStaple } from '#lib/recipes/quantity.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const dish = $derived(data.dish);
	// svelte-ignore state_referenced_locally
	let portions = $state(data.dish.servings ?? 4);
	const scaled = $derived(dishIngredients(dish.ingredients, dish.servings, portions));

	function step(delta: number) {
		portions = Math.min(30, Math.max(1, portions + delta));
	}

	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>{dish.name} · Rezeptbuch · FamHub</title></svelte:head>

<div class="flex items-start gap-3">
	<a class="btn-ghost px-2" href="/app/meals/rezeptbuch" aria-label="Zum Rezeptbuch">
		<ChevronLeft class="size-5" aria-hidden="true" />
	</a>
	<div class="min-w-0">
		<h1 class="text-2xl font-bold break-words hyphens-auto">
			<span aria-hidden="true">{dish.icon}</span>
			{dish.name}
		</h1>
		<p class="text-sm text-muted">
			{[
				dish.servings ? `Zutaten für ${dish.servings} Portionen` : null,
				dish.minutes ? `${dish.minutes} Min.` : null
			]
				.filter(Boolean)
				.join(' · ')}
		</p>
	</div>
</div>

{#if data.next}
	<a
		class="flex items-center gap-2 rounded-control border border-accent/40 bg-accent-soft px-4 py-2 font-semibold"
		href="/app/meals/{weekStart(data.next.date)}"
		data-testid="dish-next"
	>
		<CalendarDays class="size-4 text-accent" aria-hidden="true" />
		Geplant: {dayLabel(data.next.date, data.today)}, {SLOT_LABELS[data.next.slot]}
	</a>
{/if}

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if dish.image}
	<img
		src={dish.image}
		alt=""
		class="max-h-64 w-full rounded-card object-cover"
		referrerpolicy="no-referrer"
	/>
{/if}

{#if dish.ingredients.length}
	<form method="POST" action="?/shop" class="space-y-3 card" {@attach enhanced(keep)}>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h2 class="text-lg font-bold" id="zutaten">Zutaten für {portions} Portionen</h2>
			{#if dish.servings}
				<div class="flex items-center gap-1" role="group" aria-label="Portionen">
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
						data-testid="dish-portions"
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
			{/if}
		</div>
		<ul class="divide-y divide-line" aria-labelledby="zutaten">
			{#each scaled as ing, i (i)}
				<li>
					<label class="flex items-start gap-3 py-2" data-testid="dish-ingredient">
						<input
							type="checkbox"
							name="take"
							value={i}
							class="mt-1 size-5 rounded"
							checked={!isPantryStaple(ing.name)}
						/>
						<span>
							<span class="font-semibold">{formatQuantity(ing.amount, ing.unit) ?? ''}</span>
							{ing.name}
							{#if ing.note}<span class="text-sm text-muted">({ing.note})</span>{/if}
						</span>
					</label>
				</li>
			{/each}
		</ul>
		<div class="flex flex-wrap items-end gap-3 border-t border-line pt-3">
			<div>
				<label class="label" for="listId">Angehakte Zutaten auf die Liste</label>
				<select class="input" id="listId" name="listId">
					{#each data.lists as l (l.id)}<option value={l.id}>{l.icon} {l.name}</option>{/each}
				</select>
			</div>
			<button class="btn-primary">Auf die Einkaufsliste</button>
		</div>
	</form>
{/if}

{#if dish.steps.length}
	<section class="space-y-2 card" aria-labelledby="zubereitung">
		<h2 class="text-lg font-bold" id="zubereitung">Zubereitung</h2>
		{#if dish.stepsLang === 'en'}
			<p class="text-xs text-muted">Anleitung im Original (englisch).</p>
		{/if}
		<ol class="list-decimal space-y-2 pl-5" data-testid="dish-steps">
			{#each dish.steps as s, i (i)}<li>{s}</li>{/each}
		</ol>
	</section>
{:else if !dish.ingredients.length}
	<p class="card text-muted">Zu diesem Gericht ist noch nichts hinterlegt.</p>
{/if}

<div class="flex flex-wrap gap-2">
	{#if dish.sourceUrl}
		<a class="btn-ghost" href={dish.sourceUrl} target="_blank" rel="noopener noreferrer external">
			<ExternalLink class="size-4" aria-hidden="true" /> Original-Rezept öffnen
		</a>
	{/if}
	{#if data.canPlan}
		<a class="btn-ghost" href="/app/meals">Im Essensplan bearbeiten</a>
	{/if}
</div>
