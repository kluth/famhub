<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import Plus from '@lucide/svelte/icons/plus';
	import Utensils from '@lucide/svelte/icons/utensils';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { dayLabel, dayOfMonth, weekdayShort } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { MEAL_SLOTS, SLOT_LABELS, mealKey, type MealSlot } from '#lib/meals.js';
	import { hourIn } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Meal = (typeof data.meals)[number];

	let editing = $state<{ date: string; slot: MealSlot } | null>(null);

	const withRecipe = $derived(new Set(data.withRecipe));
	const mealMap = $derived(new Map(data.meals.map((m) => [mealKey(m.date, m.slot), m])));
	const me = $derived(ctx.activeMember);
	const editingMeal = $derived(editing ? mealMap.get(mealKey(editing.date, editing.slot)) : null);

	$effect(() => {
		if (!me) editing = null;
	});

	function tap(date: string, slot: MealSlot) {
		ctx.withMember(() => {
			if (ctx.activeMember?.role === 'parent') editing = { date, slot };
			else ctx.notify('Das Essen planen Mama oder Papa 😊');
		}, 'Wer plant das Essen? Tippe unten auf dein Bild 👇');
	}

	/** Stunde in der Familie – das heutige Mittagessen ist nachmittags vorbei */
	// svelte-ignore state_referenced_locally
	let hour = $state(hourIn(new Date(), data.family.timezone));
	$effect(() => {
		const timer = setInterval(() => (hour = hourIn(new Date(), data.family.timezone)), 60_000);
		return () => clearInterval(timer);
	});
	const LAST_HOUR: Record<MealSlot, number> = { lunch: 15, dinner: 21 };
	function over(day: string, slot: MealSlot) {
		return day === data.today && hour >= (LAST_HOUR[slot] ?? 24);
	}

	/** Lange Wörter („Ofenkartoffeln“) passen kleiner ohne Silbentrennung in die Spalte */
	function longWord(title: string) {
		return title.split(/\s+/).some((w) => w.length > 10);
	}

	function heading(day: string) {
		if (day === data.today) return 'Heute';
		if (day === addDays(data.today, 1)) return 'Morgen';
		return `${weekdayShort(day)} ${dayOfMonth(day)}.`;
	}
</script>

<section
	class="flex min-h-0 grow flex-col gap-4 rounded-card border border-line bg-surface p-6"
	aria-label="Essensplan"
>
	<div class="flex items-center justify-between gap-4">
		<h2 class="flex items-center gap-3 text-2xl font-bold">
			<Utensils class="size-7 text-accent" aria-hidden="true" />Essensplan
		</h2>
		{#if data.meals.length === 0}
			<p class="text-lg text-muted" data-testid="meals-empty">
				Noch nichts geplant – Mama oder Papa tippen auf ein ＋.
			</p>
		{:else if !me || me.role !== 'parent'}
			<p class="text-lg text-muted">Mama oder Papa tippen auf einen Tag zum Planen.</p>
		{/if}
	</div>

	<div
		class="grid min-h-0 grow grid-cols-[5.5rem_repeat(7,minmax(0,1fr))] grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-3"
	>
		<span></span>
		{#each data.days as day (day)}
			<p
				class="rounded-card py-2 text-center text-xl font-bold {day === data.today
					? 'bg-accent text-on-accent'
					: 'text-muted'}"
			>
				{heading(day)}
			</p>
		{/each}

		{#each MEAL_SLOTS as slot (slot)}
			<p class="self-center text-lg font-semibold text-muted">{SLOT_LABELS[slot]}</p>
			{#each data.days as day (day)}
				{@render cell(day, slot, mealMap.get(mealKey(day, slot)))}
			{/each}
		{/each}
	</div>
</section>

{#snippet cell(day: string, slot: MealSlot, meal: Meal | undefined)}
	<div class="relative flex min-h-0">
		<button
			type="button"
			class="flex min-h-0 grow flex-col items-center justify-center gap-2 rounded-card p-3 text-center transition-transform active:scale-95 {meal
				? 'border border-line bg-raised'
				: 'border-2 border-dashed border-line text-subtle'} {day === data.today && !over(day, slot)
				? 'ring-1 ring-accent/60'
				: ''} {over(day, slot) ? 'text-muted' : ''} {meal?.dishId && withRecipe.has(meal.dishId)
				? 'pb-14'
				: ''}"
			onclick={() => tap(day, slot)}
			aria-label="{SLOT_LABELS[slot]} {dayLabel(day, data.today)}: {meal
				? meal.title
				: 'nichts geplant'}"
			data-testid="kiosk-meal"
		>
			{#if meal}
				<span class="text-5xl {over(day, slot) ? 'opacity-50' : ''}" aria-hidden="true">
					{meal.icon}
				</span>
				<span
					class="leading-tight font-semibold break-words hyphens-auto {longWord(meal.title)
						? 'text-base'
						: 'text-lg'}"
				>
					{meal.title}
				</span>
			{:else}
				<Plus class="size-7" aria-hidden="true" />
			{/if}
		</button>
		{#if meal?.dishId && withRecipe.has(meal.dishId)}
			<a
				href="/kiosk/meals/rezept/{meal.dishId}"
				class="absolute inset-x-2 bottom-2 flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent-soft font-semibold text-accent"
				aria-label="Rezept für {meal.title}"
				data-testid="kiosk-recipe-link"
			>
				<BookOpen class="size-5" aria-hidden="true" />Rezept
			</a>
		{/if}
	</div>
{/snippet}

{#if editing && me}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Essen planen">
		<form
			method="POST"
			action="?/set"
			class="flex max-h-full w-[52rem] flex-col gap-5 panel p-8"
			{@attach enhanced(
				kioskSubmit(ctx, (result) => {
					editing = null;
					if (result && typeof result.saved === 'string') {
						const icon = typeof result.icon === 'string' ? result.icon : '';
						ctx.notify(`${icon} ${result.saved} ist eingeplant.`);
					}
				})
			)}
		>
			<input type="hidden" name="date" value={editing.date} />
			<input type="hidden" name="slot" value={editing.slot} />
			<h3 class="text-3xl font-bold">
				{SLOT_LABELS[editing.slot]} · {dayLabel(editing.date, data.today)}
			</h3>

			<div class="flex gap-3">
				<input
					class="input min-h-16 min-w-0 grow px-5 text-2xl"
					name="title"
					maxlength="60"
					placeholder="Was gibt es?"
					aria-label="Gericht"
					autocomplete="off"
				/>
				<button class="btn-primary min-h-16 px-8 text-xl"> Eintragen </button>
			</div>

			{#if data.dishes.length > 0}
				<div class="grid min-h-0 grid-cols-4 gap-3 overflow-y-auto p-1">
					{#each data.dishes as dish (dish.id)}
						<button
							name="pick"
							value={dish.name}
							class="flex flex-col items-center gap-1 rounded-card border bg-raised p-4 active:scale-95 {editingMeal?.title ===
							dish.name
								? 'border-accent bg-accent-soft'
								: 'border-line'}"
						>
							<span class="text-5xl" aria-hidden="true">{dish.icon}</span>
							<span class="text-center text-lg leading-tight font-semibold">{dish.name}</span>
						</button>
					{/each}
				</div>
			{:else}
				<p class="text-lg text-muted">
					Tipp: Lieblingsgerichte legt ihr in der App unter „Essensplan“ an – dann reicht hier ein
					Fingertipp.
				</p>
			{/if}

			<div class="flex justify-between gap-3">
				{#if editingMeal}
					<button formaction="?/clear" class="btn-danger min-h-14 px-6 text-xl">
						{editingMeal.icon}
						{editingMeal.title} entfernen
					</button>
				{:else}
					<span></span>
				{/if}
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (editing = null)}
				>
					Abbrechen
				</button>
			</div>
		</form>
	</div>
{/if}
