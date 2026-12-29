<script lang="ts">
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ListIcon from '@lucide/svelte/icons/scroll-text';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { dayLabel, rangeLabel } from '#lib/calendar/view.js';
	import { MEAL_ICONS, MEAL_SLOTS, SLOT_LABELS, mealKey, type MealSlot } from '#lib/meals.js';
	import { formatCents } from '#lib/shopping/offers.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Meal = (typeof data.meals)[number];
	const INGREDIENT_HINT = ['500 g Hackfleisch', 'Spaghetti', 'Tomaten'].join('\n');

	let editing = $state<{ date: string; slot: MealSlot } | null>(null);
	let title = $state('');
	let icon = $state('');
	let newIcon = $state('');
	let guests = $state(0);

	const mealMap = $derived(new Map(data.meals.map((m) => [mealKey(m.date, m.slot), m])));
	const dishNames = $derived(new Set(data.dishes.map((d) => d.name.toLocaleLowerCase('de-DE'))));
	const hasCurrentWeek = $derived(data.days.includes(data.today));
	const weekOver = $derived(data.days[6] < data.today);

	function open(date: string, slot: MealSlot, meal: Meal | undefined) {
		editing = { date, slot };
		title = meal?.title ?? '';
		guests = meal?.guests ?? 0;
		icon = meal && !dishNames.has(meal.title.toLocaleLowerCase('de-DE')) ? meal.icon : '';
	}

	function close() {
		editing = null;
	}

	// Wochenvorschlag: Gericht je Tag, mit Ausweich-Gerichten zum Tauschen
	type Proposal = Extract<NonNullable<typeof form>, { suggestion: unknown }>['suggestion'];
	type Option = { name: string; icon: string; reasons: string[]; idea: boolean };
	type Row = { date: string; slot: MealSlot; options: Option[]; at: number; keep: boolean };

	let rows = $state<Row[]>([]);
	let proposal = $state<Proposal | null>(null);
	let thinking = $state(false);

	$effect(() => {
		if (form && 'suggestion' in form && form.suggestion) {
			proposal = form.suggestion;
			rows = form.suggestion.suggestions.map((s) => ({
				date: s.date,
				slot: s.slot,
				options: [
					{ name: s.name, icon: s.icon, reasons: s.reasons, idea: s.idea },
					...s.alternatives.map((a) => ({
						name: a.name,
						icon: a.icon,
						reasons: a.reasons,
						idea: false
					}))
				],
				at: 0,
				keep: true
			}));
		} else if (form && 'saved' in form) {
			proposal = null;
			rows = [];
		}
	});

	function swap(row: Row) {
		if (row.options.length < 2) return;
		// Lieber ein Gericht, das an keinem anderen Tag steht
		const holder = (name: string) => rows.find((r) => r !== row && r.options[r.at].name === name);
		for (let step = 1; step < row.options.length; step++) {
			const next = (row.at + step) % row.options.length;
			if (!holder(row.options[next].name)) {
				row.at = next;
				return;
			}
		}
		// Alle anderen schon verplant: mit dem Tag tauschen, an dem das nächste steht
		const next = (row.at + 1) % row.options.length;
		const other = holder(row.options[next].name);
		const mine = row.options[row.at];
		if (other) {
			let at = other.options.findIndex((o) => o.name === mine.name);
			if (at < 0) {
				other.options.push(mine);
				at = other.options.length - 1;
			}
			other.at = at;
		}
		row.at = next;
	}
</script>

<svelte:head><title>Essensplan · FamHub</title></svelte:head>

<div class="space-y-3">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-2xl font-bold">Essensplan</h1>
		<div class="flex flex-wrap gap-2">
			<a class="btn-secondary px-3" href="/app/meals/rezeptbuch" data-testid="cookbook-link">
				<BookOpen class="size-4" aria-hidden="true" /> Rezeptbuch
			</a>
			{#if data.canPlan}
				<a class="btn-secondary px-3" href="/app/meals/rezepte" data-testid="recipes-link">
					<Search class="size-4" aria-hidden="true" /> Rezepte suchen
				</a>
			{/if}
		</div>
	</div>
	<!-- Wochenwechsel als eigene Zeile: passt auch auf schmale Handys, ohne seitlich zu scrollen -->
	<nav class="flex items-center gap-2" aria-label="Woche">
		<a class="btn-secondary px-3" href="/app/meals/{data.prevWeek}" aria-label="Vorige Woche">
			<ChevronLeft class="size-5" aria-hidden="true" />
		</a>
		<span class="min-w-0 grow text-center font-semibold sm:grow-0 sm:px-2" data-testid="meal-week">
			{rangeLabel(data.days[0], data.days[6])}
		</span>
		<a class="btn-secondary px-3" href="/app/meals/{data.nextWeek}" aria-label="Nächste Woche">
			<ChevronRight class="size-5" aria-hidden="true" />
		</a>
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
	<ul class="divide-y divide-line">
		{#each data.days as day (day)}
			<!-- Vergangene Tage dunkler hinterlegt statt durchscheinend: Text bleibt gut lesbar -->
			<li
				class="p-4 {day === data.today ? 'bg-accent-soft/60' : ''} {day < data.today
					? 'bg-canvas'
					: ''}"
				data-testid="meal-day"
				data-past={day < data.today ? '' : undefined}
			>
				{#if day < data.today}
					<!-- Vergangene Tage eingeklappt: oben steht, was heute und demnächst ansteht -->
					<details class="group">
						<summary
							class="-my-2 flex min-h-11 cursor-pointer list-none items-center gap-1.5 eyebrow text-subtle [&::-webkit-details-marker]:hidden"
						>
							<ChevronRight
								class="size-4 shrink-0 transition-transform group-open:rotate-90"
								aria-hidden="true"
							/>
							{dayLabel(day, data.today)} · vorbei
						</summary>
						<div class="mt-3">{@render slots(day)}</div>
					</details>
				{:else}
					<p class="mb-2 eyebrow {day === data.today ? 'text-accent' : ''}">
						{dayLabel(day, data.today)}
					</p>
					{#if data.birthdayHints[day]}
						<p class="mb-2 text-sm font-semibold text-accent" data-testid="meal-birthday">
							<span aria-hidden="true">🎂</span>
							{data.birthdayHints[day]}
						</p>
					{/if}
					{#if data.mensaHints[day]}
						<p class="mb-2 text-sm text-muted" data-testid="meal-mensa">
							<span aria-hidden="true">🍽️</span>
							{data.mensaHints[day]}
						</p>
					{/if}
					{@render slots(day)}
				{/if}
			</li>
		{/each}
	</ul>
</section>

{#snippet rating(meal: Meal)}
	<form
		method="POST"
		action="?/rate"
		class="flex w-full flex-wrap items-center gap-2 text-sm"
		{@attach enhanced(
			() =>
				async ({ update }) =>
					update({ reset: false })
		)}
	>
		<input type="hidden" name="mealId" value={meal.id} />
		<span class="text-muted">Wie war's?</span>
		<button
			name="rating"
			value={data.rated[meal.id].mine > 0 ? '0' : '1'}
			class="min-h-11 rounded-full border px-3 {data.rated[meal.id].mine > 0
				? 'border-success bg-success-soft text-success'
				: 'border-line'}"
			aria-pressed={data.rated[meal.id].mine > 0}
			aria-label="Lecker: {meal.title}"
		>
			👍
		</button>
		<button
			name="rating"
			value={data.rated[meal.id].mine < 0 ? '0' : '-1'}
			class="min-h-11 rounded-full border px-3 {data.rated[meal.id].mine < 0
				? 'border-danger bg-danger-soft text-danger'
				: 'border-line'}"
			aria-pressed={data.rated[meal.id].mine < 0}
			aria-label="Nicht so lecker: {meal.title}"
		>
			👎
		</button>
		{#if data.rated[meal.id].likes.length || data.rated[meal.id].dislikes.length}
			<span class="text-muted" data-testid="meal-rated">
				{[
					data.rated[meal.id].likes.length ? `👍 ${data.rated[meal.id].likes.join(', ')}` : '',
					data.rated[meal.id].dislikes.length ? `👎 ${data.rated[meal.id].dislikes.join(', ')}` : ''
				]
					.filter(Boolean)
					.join(' · ')}
			</span>
		{/if}
	</form>
{/snippet}

{#snippet slots(day: string)}
	<div class="grid gap-2 sm:grid-cols-2">
		{#each MEAL_SLOTS as slot (slot)}
			{@render slotRow(day, slot, mealMap.get(mealKey(day, slot)))}
		{/each}
	</div>
{/snippet}

{#snippet slotRow(day: string, slot: MealSlot, meal: Meal | undefined)}
	<div
		class="flex min-h-14 min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-control border border-line bg-raised px-3 py-2"
		data-testid="meal-slot-{day}-{slot}"
	>
		<span class="w-14 shrink-0 text-xs font-bold text-subtle uppercase">
			{SLOT_LABELS[slot]}
		</span>
		{#if meal}
			<span class="text-2xl" aria-hidden="true">{meal.icon}</span>
			<span class="min-w-0 grow font-semibold break-words hyphens-auto">
				{#if meal.dishId}
					<a
						class="underline decoration-line-strong underline-offset-4 hover:decoration-accent"
						href="/app/meals/rezeptbuch/{meal.dishId}"
						data-testid="meal-recipe-link"
					>
						<span data-testid="meal-title">{meal.title}</span>
						<ListIcon class="inline size-3.5 text-subtle" aria-hidden="true" /><span
							class="sr-only"
						>
							– Rezept öffnen
						</span>
					</a>
				{:else}
					<span data-testid="meal-title">{meal.title}</span>
				{/if}
			</span>
		{:else}
			<span class="grow text-sm text-subtle">–</span>
		{/if}
		{#if data.canPlan}
			<button
				type="button"
				class="flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-accent/60 px-3 text-sm font-semibold text-accent hover:bg-accent-soft"
				onclick={() => open(day, slot, meal)}
				aria-label="{SLOT_LABELS[slot]} am {dayLabel(day, data.today)} {meal
					? 'ändern'
					: 'eintragen'}"
			>
				{#if meal}Ändern{:else}<Plus class="size-4" aria-hidden="true" />Eintragen{/if}
			</button>
		{/if}
		{#if meal && day >= data.today && data.eaterTexts[`${day}|${slot}`]}
			<p class="w-full text-xs text-muted" data-testid="meal-eaters">
				<span aria-hidden="true">👥</span>
				{data.eaterTexts[`${day}|${slot}`]}
			</p>
		{/if}
		{#if meal && day <= data.today && data.rated[meal.id]}
			{@render rating(meal)}
		{/if}
	</div>
{/snippet}

{#if data.canPlan && !weekOver}
	<section class="space-y-4 card" aria-labelledby="suggest-title" data-testid="suggest">
		<div>
			<h2 class="flex items-center gap-2 text-lg font-bold" id="suggest-title">
				<Sparkles class="size-5 text-accent" aria-hidden="true" /> Woche vorschlagen
			</h2>
			<p class="text-sm text-muted">
				Füllt die freien Tage mit Gerichten aus eurem Rezeptbuch: was im Vorrat bald abläuft, was
				{data.offersZip
					? 'gerade im Angebot ist'
					: 'im Angebot ist (Postleitzahl unter Einkauf → Angebote)'}, was es lange nicht gab – und
				nicht zweimal hintereinander dasselbe. Du kannst jeden Tag noch tauschen.
			</p>
		</div>
		<form
			method="POST"
			action="?/suggest"
			class="space-y-3"
			{@attach enhanced(() => {
				thinking = true;
				return async ({ update }) => {
					await update({ reset: false });
					thinking = false;
				};
			})}
		>
			<input type="hidden" name="week" value={data.days[0]} />
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="suggest-slots">Für</label>
					<select class="input" id="suggest-slots" name="slots">
						<option
							value="dinner"
							selected={form && 'slotChoice' in form ? form.slotChoice === 'dinner' : true}
						>
							Abendessen
						</option>
						<option
							value="lunch"
							selected={!!form && 'slotChoice' in form && form.slotChoice === 'lunch'}
						>
							Mittagessen
						</option>
						<option
							value="both"
							selected={!!form && 'slotChoice' in form && form.slotChoice === 'both'}
						>
							Mittag und Abend
						</option>
					</select>
				</div>
				{#if data.ai}
					<label class="flex min-h-11 items-center gap-2 self-end text-sm font-semibold">
						<input type="checkbox" class="size-5" name="ai" checked data-testid="suggest-ai" />
						Mit KI planen
					</label>
				{/if}
			</div>
			<div>
				<label class="label" for="suggest-wishes">Wünsche (optional)</label>
				<textarea
					class="input min-h-16"
					id="suggest-wishes"
					name="wishes"
					maxlength="300"
					placeholder="z. B. zweimal vegetarisch, Freitag Fisch, Mittwoch muss es schnell gehen"
					value={form && 'wishes' in form ? form.wishes : ''}></textarea>
				{#if !data.ai}
					<p class="mt-1 text-xs text-muted">
						Wünsche berücksichtigt nur die KI (Anthropic-Schlüssel oder KI-Abo in den
						Einstellungen).
					</p>
				{/if}
			</div>
			<button class="btn-primary" disabled={thinking} data-testid="suggest-run">
				{#if thinking}Ich überlege …{:else if proposal}<Shuffle class="size-4" aria-hidden="true" /> Neu
					vorschlagen{:else}<Sparkles class="size-4" aria-hidden="true" /> Vorschlagen{/if}
			</button>
		</form>

		{#if proposal && rows.length}
			<form
				method="POST"
				action="?/applySuggest"
				class="space-y-3 border-t pt-4"
				{@attach enhanced()}
				data-testid="suggest-result"
			>
				<p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted" role="status">
					<span>{proposal.by === 'ai' ? 'Geplant mit KI' : 'Nach euren Rezepten geplant'}</span>
					{#if proposal.savings > 0}
						<span class="font-semibold text-fg" data-testid="suggest-savings">
							Spart laut Prospekt ca. {formatCents(proposal.savings)}
						</span>
					{/if}
					{#if proposal.aiNote}<span data-testid="suggest-note">{proposal.aiNote}</span>{/if}
				</p>
				<ul class="space-y-2">
					{#each rows as row (row.date + row.slot)}
						<li
							class="flex items-start gap-3 rounded-control border border-line bg-raised p-3 {row.keep
								? ''
								: 'opacity-60'}"
							data-testid="suggest-row"
						>
							<input
								type="checkbox"
								class="mt-1 size-5 shrink-0"
								bind:checked={row.keep}
								aria-label="{row.options[row.at].name} am {dayLabel(
									row.date,
									data.today
								)} übernehmen"
							/>
							{#if row.keep}
								<input
									type="hidden"
									name="pick"
									value="{row.date}|{row.slot}|{row.options[row.at].name}"
								/>
							{/if}
							<span class="text-2xl" aria-hidden="true">{row.options[row.at].icon}</span>
							<div class="min-w-0 grow">
								<p class="eyebrow">
									{dayLabel(row.date, data.today)}{proposal.suggestions.some(
										(s) => s.slot !== row.slot
									)
										? ` · ${SLOT_LABELS[row.slot]}`
										: ''}
								</p>
								<p class="font-semibold break-words hyphens-auto" data-testid="suggest-dish">
									{row.options[row.at].name}
									{#if row.options[row.at].idea}
										<span class="ml-1 text-xs font-normal text-muted">(neue Idee)</span>
									{/if}
								</p>
								<ul class="text-sm text-muted">
									{#each row.options[row.at].reasons as reason (reason)}
										<li data-testid="suggest-reason">{reason}</li>
									{/each}
								</ul>
							</div>
							{#if row.options.length > 1}
								<button
									type="button"
									class="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full border border-line px-2 text-sm font-semibold hover:bg-accent-soft sm:px-3"
									onclick={() => swap(row)}
									aria-label="Anderes Gericht am {dayLabel(row.date, data.today)}"
								>
									<Shuffle class="size-4" aria-hidden="true" /><span class="hidden sm:inline">
										Anderes
									</span>
								</button>
							{/if}
						</li>
					{/each}
				</ul>
				<button
					class="btn-primary"
					disabled={!rows.some((r) => r.keep)}
					data-testid="suggest-apply"
				>
					{rows.filter((r) => r.keep).length} in den Plan übernehmen
				</button>
			</form>
		{/if}
	</section>
{/if}

{#if data.canPlan}
	<section class="space-y-3 card">
		<h2 class="text-lg font-bold">Zutaten einkaufen</h2>
		{#if weekOver}
			<p class="text-sm text-muted">Diese Woche ist schon vorbei.</p>
		{:else}
			<p class="text-sm text-muted">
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
		<h2 class="text-lg font-bold">Lieblingsgerichte</h2>
		<p class="text-sm text-muted">
			Am Tablet zum Antippen. Mit Zutaten wandern sie per Knopfdruck auf die Einkaufsliste. Alle
			stehen auch im <a class="underline" href="/app/meals/rezeptbuch">Rezeptbuch</a>.
		</p>
	</div>
	{#if data.dishes.length === 0}
		<p class="text-sm text-muted">Noch keine Lieblingsgerichte.</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.dishes as dish (dish.id)}
				<li class="py-2" data-testid="dish">
					<details>
						<summary class="flex min-h-11 cursor-pointer items-center gap-3">
							<span class="text-2xl" aria-hidden="true">{dish.icon}</span>
							<span class="grow font-semibold">{dish.name}</span>
							<span class="text-sm text-muted">
								{dish.ingredients.length === 0
									? 'ohne Zutaten'
									: `${dish.ingredients.length} ${dish.ingredients.length === 1 ? 'Zutat' : 'Zutaten'}`}
							</span>
						</summary>
						<a
							class="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent underline"
							href="/app/meals/rezeptbuch/{dish.id}"
						>
							<BookOpen class="size-4" aria-hidden="true" />
							{dish.hasRecipe ? 'Rezept öffnen' : 'Im Rezeptbuch öffnen'}
						</a>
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
									<button
										class="btn-danger"
										formaction="?/deleteDish"
										formnovalidate
										name="id"
										value={dish.id}
										onclick={(e) => {
											if (!confirm(`„${dish.name}“ aus den Lieblingsgerichten löschen?`))
												e.preventDefault();
										}}
									>
										Löschen
									</button>
								</div>
							</form>
						{:else if dish.ingredients.length > 0}
							<p class="mt-2 text-sm text-muted">{dish.ingredients.join(' · ')}</p>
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
					autocomplete="off"
					autocapitalize="sentences"
					enterkeyhint="next"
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
				class="flex h-11 cursor-pointer items-center rounded-control border border-line px-3 text-sm focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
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
					class="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line text-xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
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
		class="scrim items-end p-0 sm:items-center sm:p-4"
		role="dialog"
		aria-modal="true"
		aria-label="Essen eintragen"
	>
		<form
			method="POST"
			action="?/set"
			class="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto panel rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-card"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') close();
			})}
		>
			<input type="hidden" name="date" value={editing.date} />
			<input type="hidden" name="slot" value={editing.slot} />
			<h2 class="text-lg font-bold">
				{SLOT_LABELS[editing.slot]} · {dayLabel(editing.date, data.today)}
			</h2>
			{#if data.dishes.length > 0}
				<div class="flex flex-wrap gap-2" aria-label="Lieblingsgerichte">
					{#each data.dishes as dish (dish.id)}
						<button
							type="button"
							class="min-h-11 rounded-full border px-3 text-sm font-semibold {title === dish.name
								? 'border-accent bg-accent text-on-accent'
								: 'border-line bg-raised'}"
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
					autocomplete="off"
					autocapitalize="sentences"
					enterkeyhint="done"
					placeholder="z. B. Pfannkuchen"
				/>
			</div>
			{@render iconPicker('meal-icon', 'icon')}
			<div class="flex items-center gap-3">
				<label class="label mb-0" for="meal-guests">Gäste, die mitessen</label>
				<input
					class="input w-24"
					id="meal-guests"
					name="guests"
					type="number"
					min="0"
					max="30"
					inputmode="numeric"
					value={guests}
				/>
			</div>
			<a
				class="inline-flex items-center gap-2 text-sm font-semibold text-accent underline"
				href="/app/meals/rezepte?date={editing.date}&slot={editing.slot}"
				data-testid="meal-recipe-search"
			>
				<BookOpen class="size-4" aria-hidden="true" /> Oder ein Rezept suchen
			</a>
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
