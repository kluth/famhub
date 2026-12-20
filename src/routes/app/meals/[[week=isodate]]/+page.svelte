<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { dayLabel, rangeLabel } from '#lib/calendar/view.js';
	import { MEAL_ICONS, MEAL_SLOTS, SLOT_LABELS, mealKey, type MealSlot } from '#lib/meals.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Meal = (typeof data.meals)[number];
	const INGREDIENT_HINT = ['500 g Hackfleisch', 'Spaghetti', 'Tomaten'].join('\n');

	let editing = $state<{ date: string; slot: MealSlot } | null>(null);
	let title = $state('');
	let icon = $state('');
	let newIcon = $state('');

	const mealMap = $derived(new Map(data.meals.map((m) => [mealKey(m.date, m.slot), m])));
	const dishNames = $derived(new Set(data.dishes.map((d) => d.name.toLocaleLowerCase('de-DE'))));
	const hasCurrentWeek = $derived(data.days.includes(data.today));
	const weekOver = $derived(data.days[6] < data.today);

	function open(date: string, slot: MealSlot, meal: Meal | undefined) {
		editing = { date, slot };
		title = meal?.title ?? '';
		icon = meal && !dishNames.has(meal.title.toLocaleLowerCase('de-DE')) ? meal.icon : '';
	}

	function close() {
		editing = null;
	}
</script>

<svelte:head><title>Essensplan · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold">Essensplan</h1>
	<nav class="flex items-center gap-2" aria-label="Woche">
		<a class="btn-secondary" href="/app/meals/{data.prevWeek}" aria-label="Vorige Woche">←</a>
		<span class="min-w-36 text-center font-medium" data-testid="meal-week">
			{rangeLabel(data.days[0], data.days[6])}
		</span>
		<a class="btn-secondary" href="/app/meals/{data.nextWeek}" aria-label="Nächste Woche">→</a>
		{#if !hasCurrentWeek}
			<a class="btn-secondary" href="/app/meals">Heute</a>
		{/if}
	</nav>
</div>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="card p-0" aria-label="Woche">
	<ul class="divide-y divide-stone-100">
		{#each data.days as day (day)}
			<li
				class="p-4 {day === data.today ? 'bg-teal-50/60' : ''} {day < data.today
					? 'opacity-60'
					: ''}"
				data-testid="meal-day"
			>
				<p class="mb-2 text-sm font-semibold text-stone-600">{dayLabel(day, data.today)}</p>
				<div class="grid gap-2 sm:grid-cols-2">
					{#each MEAL_SLOTS as slot (slot)}
						{@render slotRow(day, slot, mealMap.get(mealKey(day, slot)))}
					{/each}
				</div>
			</li>
		{/each}
	</ul>
</section>

{#snippet slotRow(day: string, slot: MealSlot, meal: Meal | undefined)}
	<div class="flex items-center gap-3 rounded-xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200">
		<span class="w-14 shrink-0 text-xs font-semibold text-stone-500 uppercase">
			{SLOT_LABELS[slot]}
		</span>
		{#if meal}
			<span class="text-2xl" aria-hidden="true">{meal.icon}</span>
			<span class="min-w-0 grow truncate font-medium">
				<span data-testid="meal-title">{meal.title}</span>
				{#if meal.dishId}<span class="text-xs text-stone-400" title="Mit Zutaten">🧾</span>{/if}
			</span>
		{:else}
			<span class="grow text-sm text-stone-400">–</span>
		{/if}
		{#if data.canPlan}
			<button
				type="button"
				class="shrink-0 rounded-full px-3 py-1 text-sm font-semibold text-teal-700 ring-1 ring-teal-200"
				onclick={() => open(day, slot, meal)}
				aria-label="{SLOT_LABELS[slot]} am {dayLabel(day, data.today)} {meal
					? 'ändern'
					: 'eintragen'}"
			>
				{meal ? 'Ändern' : '+ Eintragen'}
			</button>
		{/if}
	</div>
{/snippet}

{#if data.canPlan}
	<section class="space-y-3 card">
		<h2 class="text-lg font-semibold">🛒 Zutaten einkaufen</h2>
		{#if weekOver}
			<p class="text-sm text-stone-500">Diese Woche ist schon vorbei.</p>
		{:else}
			<p class="text-sm text-stone-600">
				Setzt die Zutaten aller Lieblingsgerichte {hasCurrentWeek
					? 'ab heute bis Sonntag'
					: 'dieser Woche'} auf eine Einkaufsliste. Was schon draufsteht, kommt nicht doppelt.
			</p>
			<form
				method="POST"
				action="?/shop"
				class="flex flex-wrap items-end gap-3"
				{@attach enhanced()}
			>
				<input type="hidden" name="week" value={data.days[0]} />
				<div>
					<label class="label" for="shop-list">Liste</label>
					<select class="input" id="shop-list" name="listId">
						{#each data.lists as list (list.id)}
							<option value={list.id}>{list.icon} {list.name}</option>
						{/each}
					</select>
				</div>
				<button class="btn-primary">Zutaten auf die Liste</button>
			</form>
		{/if}
	</section>
{/if}

<section class="space-y-4 card" aria-label="Lieblingsgerichte">
	<div>
		<h2 class="text-lg font-semibold">⭐ Lieblingsgerichte</h2>
		<p class="text-sm text-stone-600">
			Am Tablet zum Antippen. Mit Zutaten wandern sie per Knopfdruck auf die Einkaufsliste.
		</p>
	</div>
	{#if data.dishes.length === 0}
		<p class="text-sm text-stone-500">Noch keine Lieblingsgerichte.</p>
	{:else}
		<ul class="divide-y divide-stone-100">
			{#each data.dishes as dish (dish.id)}
				<li class="py-2" data-testid="dish">
					<details>
						<summary class="flex cursor-pointer items-center gap-3">
							<span class="text-2xl" aria-hidden="true">{dish.icon}</span>
							<span class="grow font-medium">{dish.name}</span>
							<span class="text-sm text-stone-500">
								{dish.ingredients.length === 0
									? 'ohne Zutaten'
									: `${dish.ingredients.length} ${dish.ingredients.length === 1 ? 'Zutat' : 'Zutaten'}`}
							</span>
						</summary>
						{#if data.canPlan}
							<form method="POST" action="?/saveDish" class="mt-3 space-y-3" {@attach enhanced()}>
								<input type="hidden" name="name" value={dish.name} />
								<input type="hidden" name="icon" value={dish.icon} />
								<div>
									<label class="label" for="ing-{dish.id}">Zutaten (eine pro Zeile)</label>
									<textarea class="input min-h-28" id="ing-{dish.id}" name="ingredients"
										>{dish.ingredients.join('\n')}</textarea
									>
								</div>
								<div class="flex gap-2">
									<button class="btn-primary">Speichern</button>
									<button class="btn-danger" formaction="?/deleteDish" name="id" value={dish.id}>
										Löschen
									</button>
								</div>
							</form>
						{:else if dish.ingredients.length > 0}
							<p class="mt-2 text-sm text-stone-600">{dish.ingredients.join(' · ')}</p>
						{/if}
					</details>
				</li>
			{/each}
		</ul>
	{/if}

	{#if data.canPlan}
		<form method="POST" action="?/saveDish" class="space-y-3 border-t pt-4" {@attach enhanced()}>
			<h3 class="font-semibold">Neues Lieblingsgericht</h3>
			<div>
				<label class="label" for="dish-name">Name</label>
				<input
					class="input"
					id="dish-name"
					name="name"
					required
					maxlength="60"
					placeholder="z. B. Spaghetti Bolognese"
				/>
			</div>
			{@render iconPicker('dish-icon', 'newIcon')}
			<div>
				<label class="label" for="dish-ingredients">Zutaten (eine pro Zeile, optional)</label>
				<textarea
					class="input min-h-28"
					id="dish-ingredients"
					name="ingredients"
					placeholder={INGREDIENT_HINT}></textarea>
			</div>
			<button class="btn-primary">Gericht speichern</button>
		</form>
	{/if}
</section>

{#snippet iconPicker(id: string, which: 'icon' | 'newIcon')}
	<fieldset>
		<legend class="label">Bild</legend>
		<div class="flex flex-wrap gap-1.5" {id}>
			<label
				class="flex h-10 cursor-pointer items-center rounded-xl px-3 text-sm ring-1 ring-stone-200 has-checked:bg-teal-100 has-checked:ring-2 has-checked:ring-teal-700"
			>
				{#if which === 'icon'}
					<input type="radio" class="sr-only" name="icon" value="" bind:group={icon} />
				{:else}
					<input type="radio" class="sr-only" name="icon" value="" bind:group={newIcon} />
				{/if}
				Automatisch
			</label>
			{#each MEAL_ICONS as option (option)}
				<label
					class="flex size-10 cursor-pointer items-center justify-center rounded-xl text-xl ring-1 ring-stone-200 has-checked:bg-teal-100 has-checked:ring-2 has-checked:ring-teal-700"
				>
					{#if which === 'icon'}
						<input
							type="radio"
							class="sr-only"
							name="icon"
							value={option}
							bind:group={icon}
							aria-label={option}
						/>
					{:else}
						<input
							type="radio"
							class="sr-only"
							name="icon"
							value={option}
							bind:group={newIcon}
							aria-label={option}
						/>
					{/if}
					{option}
				</label>
			{/each}
		</div>
	</fieldset>
{/snippet}

{#if editing}
	<div
		class="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 sm:items-center"
		role="dialog"
		aria-modal="true"
		aria-label="Essen eintragen"
	>
		<form
			method="POST"
			action="?/set"
			class="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') close();
			})}
		>
			<input type="hidden" name="date" value={editing.date} />
			<input type="hidden" name="slot" value={editing.slot} />
			<h2 class="text-lg font-semibold">
				{SLOT_LABELS[editing.slot]} · {dayLabel(editing.date, data.today)}
			</h2>
			{#if data.dishes.length > 0}
				<div class="flex flex-wrap gap-2" aria-label="Lieblingsgerichte">
					{#each data.dishes as dish (dish.id)}
						<button
							type="button"
							class="rounded-full px-3 py-1.5 text-sm ring-1 {title === dish.name
								? 'bg-teal-700 text-white ring-teal-700'
								: 'ring-stone-300'}"
							onclick={() => {
								title = dish.name;
								icon = '';
							}}
						>
							{dish.icon}
							{dish.name}
						</button>
					{/each}
				</div>
			{/if}
			<div>
				<label class="label" for="meal-title">Gericht</label>
				<input
					class="input"
					id="meal-title"
					name="title"
					required
					maxlength="60"
					bind:value={title}
					placeholder="z. B. Pfannkuchen"
				/>
			</div>
			{@render iconPicker('meal-icon', 'icon')}
			<!-- „Eintragen“ steht im DOM zuerst, damit Enter nicht „Entfernen“ auslöst -->
			<div class="flex flex-row-reverse flex-wrap justify-between gap-2">
				<div class="flex flex-row-reverse gap-2">
					<button class="btn-primary">Eintragen</button>
					<button type="button" class="btn-secondary" onclick={close}>Abbrechen</button>
				</div>
				{#if mealMap.has(mealKey(editing.date, editing.slot))}
					<button class="btn-danger" formaction="?/clear" formnovalidate>Entfernen</button>
				{/if}
			</div>
		</form>
	</div>
{/if}
