<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { PET_SPECIES, formatRoutine } from '#lib/pets.js';
	import { telHref } from '#lib/health.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};
	const de = (day: string | null) =>
		day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : '';
	const stateText = { due: 'fällig', soon: 'bald', ok: '', unknown: 'Datum fehlt' };
	const stateClass = {
		due: 'text-danger font-semibold',
		soon: 'text-warn',
		ok: 'text-muted',
		unknown: 'text-muted'
	};
	const speciesKeys = Object.keys(PET_SPECIES) as (keyof typeof PET_SPECIES)[];
</script>

<svelte:head><title>Haustiere · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Haustiere</h1>
<p class="hint text-sm text-muted">
	Wer hat Bello schon gefüttert? Tagesablauf zum Abhaken, Impfungen und Entwurmung mit Erinnerung,
	Tierarzt und ein Zettel für den Tiersitter. Am Tablet erscheint, was gerade dran ist – Tiere
	werden aber nie begrüßt oder angesprochen.
</p>

{#snippet feedback(key: string)}
	{#if at === key && form}
		<FormError {form} />
		{#if 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
	{/if}
{/snippet}

{#each data.pets as p (p.id)}
	<section class="space-y-3 card" aria-labelledby="pet-{p.id}" data-testid="pet-{p.name}">
		<h2 id="pet-{p.id}" class="text-lg font-bold">
			<span aria-hidden="true">{PET_SPECIES[p.species].icon}</span>
			{p.name}
			<span class="text-sm font-normal text-muted">{PET_SPECIES[p.species].label}</span>
		</h2>
		{@render feedback(p.id)}

		<div class="space-y-1">
			<h3 class="font-semibold">Heute</h3>
			{#if p.routine.length}
				<ul class="flex flex-wrap gap-2">
					{#each p.routine as s (s.key)}
						<li data-testid="slot">
							<form method="POST" action="?/slot" {@attach enhanced(from(p.id))}>
								<input type="hidden" name="petId" value={p.id} />
								<input type="hidden" name="slot" value={s.key} />
								{#if s.done}<input type="hidden" name="undo" value="1" />{/if}
								<button
									class="min-h-11 rounded-control border px-3 text-sm {s.done
										? 'border-success bg-success-soft text-success'
										: 'border-line bg-raised'}"
									aria-pressed={s.done}
								>
									{s.done ? '✓' : '○'}
									{s.time}
									{s.task}{s.by ? ` · ${s.by}` : ''}
								</button>
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-sm text-muted">Kein Tagesablauf eingetragen.</p>
			{/if}
		</div>

		<div class="space-y-1">
			<h3 class="font-semibold">Vorsorge</h3>
			<ul class="divide-y divide-line">
				{#each p.care as c (c.id)}
					<li class="flex flex-wrap items-center gap-2 py-2" data-testid="pet-care">
						<span class="grow">
							{c.title}
							<span class="block text-sm {stateClass[c.state]}">
								{#if c.lastOn}zuletzt {de(c.lastOn)}{/if}
								{#if c.next}{c.lastOn ? ' · ' : ''}nächstes Mal {de(c.next)}{/if}
								{stateText[c.state] ? ` – ${stateText[c.state]}` : ''}
							</span>
						</span>
						<form method="POST" action="?/careDone" {@attach enhanced(from(p.id))}>
							<input type="hidden" name="id" value={c.id} />
							<input type="hidden" name="petId" value={p.id} />
							<button class="btn-ghost min-h-10 px-3 text-sm">Heute gemacht</button>
						</form>
						{#if isParent}
							<form method="POST" action="?/careRemove" {@attach enhanced(from(p.id))}>
								<input type="hidden" name="id" value={c.id} />
								<input type="hidden" name="petId" value={p.id} />
								<button class="btn-ghost min-h-10 px-3 text-sm" aria-label="{c.title} löschen">
									✕
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			{#if isParent}
				<details>
					<summary class="cursor-pointer text-sm text-accent">+ Vorsorge eintragen</summary>
					<form
						method="POST"
						action="?/care"
						class="mt-2 grid gap-2 sm:grid-cols-4"
						{@attach enhanced(from(p.id))}
					>
						<input type="hidden" name="petId" value={p.id} />
						<div>
							<label class="label" for="care-title-{p.id}">Was</label>
							<input class="input" id="care-title-{p.id}" name="title" maxlength="60" required />
						</div>
						<div>
							<label class="label" for="care-last-{p.id}">Zuletzt</label>
							<input
								class="input"
								id="care-last-{p.id}"
								name="lastOn"
								type="date"
								max={data.today}
							/>
						</div>
						<div>
							<label class="label" for="care-months-{p.id}">Alle … Monate</label>
							<input
								class="input"
								id="care-months-{p.id}"
								name="months"
								type="number"
								min="1"
								max="60"
								inputmode="numeric"
							/>
						</div>
						<div>
							<label class="label" for="care-due-{p.id}">Oder fester Termin</label>
							<input class="input" id="care-due-{p.id}" name="dueOn" type="date" />
						</div>
						<div class="sm:col-span-4">
							<button class="btn-secondary">Eintragen</button>
						</div>
					</form>
				</details>
			{/if}
		</div>

		<p class="text-sm">
			Tierarzt:
			{#if p.vetName}
				{p.vetName}{#if p.vetPhone}
					· <a class="text-accent" href={telHref(p.vetPhone)}>📞 {p.vetPhone}</a>{/if}
			{:else}<span class="text-muted">noch nicht eingetragen</span>{/if}
		</p>
		<a class="btn-secondary" href="/app/tiere/{p.id}">📝 Zettel für den Tiersitter</a>

		{#if isParent}
			<details>
				<summary class="cursor-pointer text-sm text-accent">Ändern</summary>
				{@render editPet(p)}
			</details>
		{/if}
	</section>
{/each}

{#snippet editPet(p: (typeof data.pets)[number] | null)}
	<form
		method="POST"
		action={p ? '?/update' : '?/add'}
		class="mt-2 grid gap-3 sm:grid-cols-2"
		{@attach enhanced(from(p?.id ?? 'new', !p))}
	>
		{#if p}<input type="hidden" name="id" value={p.id} />{/if}
		<div>
			<label class="label" for="pet-name-{p?.id ?? 'new'}">Name</label>
			<input
				class="input"
				id="pet-name-{p?.id ?? 'new'}"
				name="name"
				maxlength="30"
				required
				value={p?.name ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="pet-species-{p?.id ?? 'new'}">Tierart</label>
			<select class="input" id="pet-species-{p?.id ?? 'new'}" name="species" required>
				{#each speciesKeys as k (k)}
					<option value={k} selected={p?.species === k}>
						{PET_SPECIES[k].icon}
						{PET_SPECIES[k].label}
					</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="pet-birthday-{p?.id ?? 'new'}">Geburtstag (optional)</label>
			<input
				class="input"
				id="pet-birthday-{p?.id ?? 'new'}"
				name="birthday"
				type="date"
				value={p?.birthday ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="pet-chip-{p?.id ?? 'new'}">Chip-Nummer (optional)</label>
			<input
				class="input"
				id="pet-chip-{p?.id ?? 'new'}"
				name="chip"
				maxlength="40"
				value={p?.chip ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="pet-vet-{p?.id ?? 'new'}">Tierarzt (optional)</label>
			<input
				class="input"
				id="pet-vet-{p?.id ?? 'new'}"
				name="vetName"
				maxlength="80"
				value={p?.vetName ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="pet-vetphone-{p?.id ?? 'new'}">Telefon Tierarzt (optional)</label>
			<input
				class="input"
				id="pet-vetphone-{p?.id ?? 'new'}"
				name="vetPhone"
				type="tel"
				maxlength="40"
				value={p?.vetPhone ?? ''}
			/>
		</div>
		{#if p}
			<div class="sm:col-span-2">
				<label class="label" for="pet-routine-{p.id}">Tagesablauf (je Zeile „07:30 Füttern“)</label>
				<textarea
					class="input min-h-28"
					id="pet-routine-{p.id}"
					name="routine"
					value={formatRoutine(p.routine)}></textarea>
			</div>
		{/if}
		<div class="sm:col-span-2">
			<label class="label" for="pet-notes-{p?.id ?? 'new'}">
				Hinweise für den Tiersitter (optional)
			</label>
			<textarea
				class="input"
				id="pet-notes-{p?.id ?? 'new'}"
				name="notes"
				maxlength="800"
				placeholder="Futtermenge, Eigenheiten, wo die Leine hängt …"
				value={p?.notes ?? ''}></textarea>
		</div>
		<div class="flex gap-2 sm:col-span-2">
			<button class="btn-primary">{p ? 'Speichern' : 'Tier eintragen'}</button>
			{#if p}<button class="btn-ghost text-danger" formaction="?/remove">Löschen</button>{/if}
		</div>
	</form>
{/snippet}

{#if isParent}
	<section class="card" aria-labelledby="new-pet">
		<h2 id="new-pet" class="text-lg font-bold">
			{data.pets.length ? '+ Weiteres Tier' : 'Habt ihr ein Haustier?'}
		</h2>
		{@render feedback('new')}
		{@render editPet(null)}
	</section>
{:else if !data.pets.length}
	<p class="card text-muted">Noch kein Tier eingetragen – das machen Mama oder Papa.</p>
{/if}
