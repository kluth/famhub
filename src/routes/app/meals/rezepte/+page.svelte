<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import Link from '@lucide/svelte/icons/link';
	import Search from '@lucide/svelte/icons/search';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { SLOT_LABELS } from '#lib/meals.js';
	import { dayLabel } from '#lib/calendar/view.js';
	import { SOURCE_LABELS } from '#lib/recipes/types.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const planParams = $derived(data.plan ? `?date=${data.plan.date}&slot=${data.plan.slot}` : '');
	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>Rezepte · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center gap-3">
	<a class="btn-ghost px-2" href="/app/meals" aria-label="Zurück zum Essensplan">
		<ChevronLeft class="size-5" aria-hidden="true" />
	</a>
	<h1 class="text-2xl font-bold">Rezept suchen</h1>
</div>
{#if data.plan}
	<p class="text-sm text-muted" data-testid="recipe-plan-target">
		Für {dayLabel(data.plan.date, data.today)} · {SLOT_LABELS[data.plan.slot]}
	</p>
{/if}

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card">
	<form method="GET" class="flex gap-2" role="search">
		{#if data.plan}
			<input type="hidden" name="date" value={data.plan.date} />
			<input type="hidden" name="slot" value={data.plan.slot} />
		{/if}
		<label class="sr-only" for="q">Rezept suchen</label>
		<input
			class="input grow"
			id="q"
			name="q"
			type="search"
			value={data.query}
			placeholder="z. B. Lasagne, Hähnchen Curry, Pancakes"
			minlength="2"
			maxlength="80"
			required
		/>
		<button class="btn-primary">
			<Search class="size-4" aria-hidden="true" /> Suchen
		</button>
	</form>
	<p class="text-xs text-muted">
		Gesucht wird bei TheMealDB{data.hasSpoonKey ? ' und Spoonacular' : ''}. Die Rezepte dort sind
		englisch – Zutaten und Mengen übersetzt FamHub ins Deutsche und in Gramm und Milliliter.
	</p>
</section>

{#if data.errors.length}
	{#each data.errors as message (message)}<p class="alert-error">{message}</p>{/each}
{/if}

{#if data.results}
	<section aria-label="Suchergebnisse">
		{#if data.results.length === 0}
			<p class="card text-muted" data-testid="recipe-none">
				Nichts gefunden. Englische Begriffe finden oft mehr („chicken“ statt „Hähnchen“) – oder
				unten ein Rezept per Link übernehmen.
			</p>
		{:else}
			<ul class="grid gap-3 sm:grid-cols-2">
				{#each data.results as r (r.source + r.id)}
					<li>
						<a
							class="flex items-center gap-3 card p-3 transition-colors hover:bg-raised"
							href="/app/meals/rezepte/{r.source}/{r.id}{planParams}"
							data-testid="recipe-result"
						>
							{#if r.image}
								<img
									src={r.image}
									alt=""
									class="size-16 shrink-0 rounded-control object-cover"
									loading="lazy"
									referrerpolicy="no-referrer"
								/>
							{:else}
								<span
									class="grid size-16 shrink-0 place-items-center rounded-control bg-raised text-2xl"
									aria-hidden="true"
								>
									🍽️
								</span>
							{/if}
							<span class="min-w-0">
								<span class="block font-semibold break-words hyphens-auto">{r.title}</span>
								<span class="block text-sm text-muted">
									{[r.info, SOURCE_LABELS[r.source]].filter(Boolean).join(' · ')}
								</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<section class="space-y-3 card">
	<h2 class="flex items-center gap-2 text-lg font-bold">
		<Link class="size-5" aria-hidden="true" /> Rezept per Link übernehmen
	</h2>
	<p class="hint text-sm text-muted">
		Deutsche Rezepte von Chefkoch, Lecker, Essen &amp; Trinken und vielen anderen Seiten: Adresse
		eines Rezepts einfügen.
	</p>
	<form
		method="POST"
		action="?/import{planParams ? `&${planParams.slice(1)}` : ''}"
		{@attach enhanced(keep)}
		class="flex flex-wrap gap-2"
	>
		<label class="sr-only" for="url">Adresse des Rezepts</label>
		<input
			class="input grow"
			id="url"
			name="url"
			type="url"
			inputmode="url"
			placeholder="https://www.chefkoch.de/rezepte/…"
			value={form && 'values' in form ? (form.values?.url ?? '') : ''}
			aria-invalid={form && 'field' in form && form.field === 'url' ? true : undefined}
		/>
		<button class="btn-secondary">Übernehmen</button>
	</form>
</section>

<details class="card" open={!!form && 'field' in form && form.field === 'spoonKey'}>
	<summary class="cursor-pointer font-semibold">Mehr Rezepte mit Spoonacular</summary>
	<div class="mt-3 space-y-3">
		<p class="hint text-sm text-muted">
			Spoonacular kennt über 5000 Rezepte mit genauen Mengen. Dafür braucht es einen kostenlosen
			API-Schlüssel von spoonacular.com/food-api (Tageslimit). Der Schlüssel wird verschlüsselt
			gespeichert und nie wieder angezeigt.
		</p>
		{#if data.hasSpoonKey}
			<p class="text-sm" data-testid="spoon-key-set">Ein Schlüssel ist eingerichtet.</p>
			<form method="POST" action="?/forgetSpoonKey" {@attach enhanced(keep)}>
				<button class="btn-ghost text-danger">Schlüssel löschen</button>
			</form>
		{:else}
			<form method="POST" action="?/spoonKey" {@attach enhanced()} class="flex flex-wrap gap-2">
				<label class="sr-only" for="spoonKey">Spoonacular-API-Schlüssel</label>
				<input
					class="input grow"
					id="spoonKey"
					name="spoonKey"
					type="password"
					autocomplete="off"
					spellcheck="false"
					placeholder="API-Schlüssel"
				/>
				<button class="btn-secondary">Prüfen und speichern</button>
			</form>
		{/if}
	</div>
</details>
