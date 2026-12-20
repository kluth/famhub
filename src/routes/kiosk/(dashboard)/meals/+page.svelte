<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { dayLabel, dayOfMonth, weekdayShort } from '#lib/calendar/view.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { MEAL_SLOTS, SLOT_LABELS, mealKey, type MealSlot } from '#lib/meals.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Meal = (typeof data.meals)[number];

	let editing = $state<{ date: string; slot: MealSlot } | null>(null);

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

	function heading(day: string) {
		if (day === data.today) return 'Heute';
		if (day === addDays(data.today, 1)) return 'Morgen';
		return `${weekdayShort(day)} ${dayOfMonth(day)}.`;
	}
</script>

<section
	class="flex min-h-0 grow flex-col gap-4 rounded-3xl bg-white/70 p-6 ring-1 ring-stone-200"
	aria-label="Essensplan"
>
	<div class="flex items-center justify-between gap-4">
		<h2 class="text-3xl font-bold">🍽️ Essensplan</h2>
		{#if !me || me.role !== 'parent'}
			<p class="text-lg text-stone-500">Mama oder Papa tippen auf einen Tag zum Planen.</p>
		{/if}
	</div>

	<div
		class="grid min-h-0 grow grid-cols-[5.5rem_repeat(7,minmax(0,1fr))] grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-3"
	>
		<span></span>
		{#each data.days as day (day)}
			<p
				class="rounded-2xl py-2 text-center text-xl font-bold {day === data.today
					? 'bg-teal-700 text-white'
					: 'text-stone-700'}"
			>
				{heading(day)}
			</p>
		{/each}

		{#each MEAL_SLOTS as slot (slot)}
			<p class="self-center text-lg font-semibold text-stone-500">{SLOT_LABELS[slot]}</p>
			{#each data.days as day (day)}
				{@render cell(day, slot, mealMap.get(mealKey(day, slot)))}
			{/each}
		{/each}
	</div>
</section>

{#snippet cell(day: string, slot: MealSlot, meal: Meal | undefined)}
	<button
		type="button"
		class="flex min-h-0 flex-col items-center justify-center gap-2 rounded-3xl p-3 text-center transition-transform active:scale-95 {meal
			? 'bg-white shadow-sm ring-1 ring-stone-200'
			: 'border-2 border-dashed border-stone-200'} {day === data.today
			? 'ring-2 ring-teal-600'
			: ''}"
		onclick={() => tap(day, slot)}
		aria-label="{SLOT_LABELS[slot]} {dayLabel(day, data.today)}: {meal
			? meal.title
			: 'nichts geplant'}"
		data-testid="kiosk-meal"
	>
		{#if meal}
			<span class="text-5xl" aria-hidden="true">{meal.icon}</span>
			<span class="line-clamp-2 text-lg leading-tight font-semibold break-words hyphens-auto">
				{meal.title}
			</span>
		{:else}
			<span class="text-3xl text-stone-300" aria-hidden="true">＋</span>
		{/if}
	</button>
{/snippet}

{#if editing && me}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Essen planen"
	>
		<form
			method="POST"
			action="?/set"
			class="flex max-h-full w-[52rem] flex-col gap-5 rounded-3xl bg-white p-8 shadow-2xl"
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
					class="min-w-0 grow rounded-2xl border border-stone-300 px-5 py-3 text-2xl"
					name="title"
					maxlength="60"
					placeholder="Was gibt es?"
					aria-label="Gericht"
					autocomplete="off"
				/>
				<button class="rounded-full bg-teal-700 px-8 py-3 text-xl font-bold text-white">
					Eintragen
				</button>
			</div>

			{#if data.dishes.length > 0}
				<div class="grid min-h-0 grid-cols-4 gap-3 overflow-y-auto p-1">
					{#each data.dishes as dish (dish.id)}
						<button
							name="pick"
							value={dish.name}
							class="flex flex-col items-center gap-1 rounded-3xl bg-stone-50 p-4 ring-1 ring-stone-200 active:scale-95 {editingMeal?.title ===
							dish.name
								? 'ring-2 ring-teal-600'
								: ''}"
						>
							<span class="text-5xl" aria-hidden="true">{dish.icon}</span>
							<span class="text-center text-lg leading-tight font-semibold">{dish.name}</span>
						</button>
					{/each}
				</div>
			{:else}
				<p class="text-lg text-stone-500">
					Tipp: Lieblingsgerichte legt ihr in der App unter „Essensplan“ an – dann reicht hier ein
					Fingertipp.
				</p>
			{/if}

			<div class="flex justify-between gap-3">
				{#if editingMeal}
					<button
						formaction="?/clear"
						class="rounded-full px-6 py-3 text-xl font-semibold text-rose-700 ring-1 ring-rose-200"
					>
						{editingMeal.icon}
						{editingMeal.title} entfernen
					</button>
				{:else}
					<span></span>
				{/if}
				<button
					type="button"
					class="rounded-full px-6 py-3 text-xl text-stone-600"
					onclick={() => (editing = null)}
				>
					Abbrechen
				</button>
			</div>
		</form>
	</div>
{/if}
