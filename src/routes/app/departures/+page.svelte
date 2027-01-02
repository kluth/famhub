<script lang="ts">
	import Search from '@lucide/svelte/icons/search';
	import { invalidate } from '$app/navigation';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import DepartureBoard from '#lib/components/DepartureBoard.svelte';
	import { MAX_STOPS, MAX_WALK_MINUTES, STOP_LABEL_MAX } from '#lib/departures.js';
	import { liveKey } from '#lib/live-topics.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const found = $derived(form && 'found' in form ? form.found : null);
	let now = $state(new Date());

	$effect(() => {
		const tick = setInterval(() => (now = new Date()), 15_000);
		const reload = setInterval(() => {
			if (document.visibilityState === 'visible') void invalidate(liveKey('travel'));
		}, 60_000);
		return () => {
			clearInterval(tick);
			clearInterval(reload);
		};
	});

	type Stop = (typeof data.stops)[number];

	/** Rückmeldung erscheint am Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, opts: { reset?: boolean; ask?: string } = {}): SubmitFunction =>
		({ cancel }) => {
			if (opts.ask && !confirm(opts.ask)) return cancel();
			at = key;
			return async ({ update }) => update({ reset: opts.reset ?? true });
		};
</script>

<svelte:head><title>Abfahrten · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Abfahrten</h1>
<p class="hint text-sm text-muted">
	Bus und Bahn an euren Haltestellen, mit Verspätungen und Fußweg. Auf dem Tablet erscheinen sie
	morgens im gewählten Zeitfenster auf der Startseite.
</p>

{#if at === null}{@render feedback()}{/if}

{#each data.boards as b (b.id)}
	<div class="card">
		<DepartureBoard
			name={b.label ?? b.name}
			walkMinutes={b.walkMinutes}
			departures={b.departures}
			{now}
			timeZone={data.family?.timezone ?? 'Europe/Berlin'}
		/>
	</div>
{:else}
	{#if !isParent}
		<div class="card">
			<p class="font-semibold">Noch keine Haltestelle eingerichtet.</p>
			<p class="mt-1 text-sm text-muted">Das richten Mama oder Papa ein.</p>
		</div>
	{/if}
{/each}

{#if isParent}
	{#each data.stops as s (s.id)}
		<details class="card">
			<summary class="flex min-h-11 cursor-pointer items-center font-semibold">
				{s.label ?? s.name} einstellen
			</summary>
			<div class="mt-3">{@render settings(s, `s-${s.id}`)}</div>
			<form
				method="POST"
				action="?/remove"
				class="mt-3"
				{@attach enhanced(from(s.id, { ask: `${s.label ?? s.name} entfernen?` }))}
			>
				<input type="hidden" name="id" value={s.id} />
				<button class="btn-ghost text-danger">Haltestelle entfernen</button>
			</form>
		</details>
		{#if at === s.id}{@render feedback()}{/if}
	{/each}

	{#if data.stops.length < MAX_STOPS}
		<section class="card">
			<h2 class="mb-1 text-lg font-bold">Haltestelle hinzufügen</h2>
			<p class="mb-3 text-sm text-muted">
				{data.stops.length
					? `Bis zu ${MAX_STOPS} Haltestellen.`
					: 'Noch keine Haltestelle. Sucht die, von der ihr morgens losfahrt – mit Ort, damit es eindeutig ist.'}
			</p>
			{#if at === 'new'}{@render feedback()}{/if}
			<form
				method="POST"
				action="?/search"
				class="flex items-end gap-2"
				{@attach enhanced(from('new', { reset: false }))}
			>
				<label class="min-w-0 grow">
					<span class="label">Haltestelle suchen</span>
					<input
						class="input"
						name="query"
						type="search"
						placeholder="z. B. Lindenplatz Musterstadt"
						value={form && 'query' in form ? form.query : ''}
						autocomplete="off"
						enterkeyhint="search"
					/>
				</label>
				<button class="btn-secondary"><Search class="size-4" aria-hidden="true" />Suchen</button>
			</form>
			{#if found?.length}
				<div class="mt-4">{@render settings(null, 'new')}</div>
			{/if}
		</section>
	{/if}
{/if}

<p class="text-xs text-muted">
	Fahrplandaten:
	<a class="underline" href="https://transitous.org/" target="_blank" rel="noopener">Transitous</a>
	(<a class="underline" href="https://transitous.org/sources/" target="_blank" rel="noopener">
		Datenquellen
	</a>) · Karten- und Haltestellendaten © OpenStreetMap-Mitwirkende
</p>

{#snippet settings(s: Stop | null, prefix: string)}
	<form
		method="POST"
		action={s ? '?/update' : '?/add'}
		class="flex flex-col gap-3"
		{@attach enhanced(s ? from(s.id, { reset: false }) : from('new'))}
	>
		{#if s}
			<input type="hidden" name="id" value={s.id} />
		{:else if found}
			<fieldset class="flex flex-col gap-1">
				<legend class="label">Gefunden</legend>
				{#each found as f, i (f.id)}
					<label
						class="flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-line p-3 has-checked:border-accent"
					>
						<input
							type="radio"
							name="pick"
							value="{f.id}|{f.name}"
							checked={i === 0}
							class="mt-1"
						/>
						<span>
							<span class="block font-semibold">{f.name}</span>
							{#if f.area}<span class="block text-xs text-muted">{f.area}</span>{/if}
						</span>
					</label>
				{/each}
			</fieldset>
		{/if}
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="{prefix}-label">Anzeigename (optional)</label>
				<input
					class="input"
					id="{prefix}-label"
					name="label"
					maxlength={STOP_LABEL_MAX}
					value={s?.label ?? ''}
					placeholder="z. B. Schulbus"
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-walk">Fußweg (Minuten)</label>
				<input
					class="input"
					id="{prefix}-walk"
					name="walkMinutes"
					type="number"
					inputmode="numeric"
					min="0"
					max={MAX_WALK_MINUTES}
					value={s?.walkMinutes ?? 5}
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-lines">Nur diese Linien (optional)</label>
				<input
					class="input"
					id="{prefix}-lines"
					name="lines"
					value={s?.lines.join(', ') ?? ''}
					placeholder="z. B. 42, S1"
					autocapitalize="characters"
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-direction">Richtung enthält (optional)</label>
				<input
					class="input"
					id="{prefix}-direction"
					name="direction"
					maxlength="40"
					value={s?.direction ?? ''}
					placeholder="z. B. Schulzentrum"
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-from">Startseite ab</label>
				<input
					class="input"
					id="{prefix}-from"
					name="showFrom"
					type="time"
					value={s?.showFrom ?? '06:30'}
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-until">bis</label>
				<input
					class="input"
					id="{prefix}-until"
					name="showUntil"
					type="time"
					value={s?.showUntil ?? '08:30'}
				/>
			</div>
		</div>
		<div class="grid gap-3 rounded-control border border-line p-3 sm:grid-cols-2">
			<p class="hint text-sm text-muted sm:col-span-2">
				Mitteilung, wenn die eigene Verbindung ausfällt oder sich um 5 Minuten oder mehr verspätet
				(Montag bis Freitag, in der Stunde davor). Mit Fahrzeit prüft FamHub bei Kindern auch, ob es
				noch zur ersten Stunde reicht.
			</p>
			<div>
				<label class="label" for="{prefix}-watch">Meine Verbindung um (optional)</label>
				<input
					class="input"
					id="{prefix}-watch"
					name="watchTime"
					type="time"
					value={s?.watchTime ?? ''}
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-ride">Fahrzeit zur Schule (Minuten, optional)</label>
				<input
					class="input"
					id="{prefix}-ride"
					name="rideMinutes"
					type="number"
					inputmode="numeric"
					min="1"
					max={MAX_WALK_MINUTES * 2}
					value={s?.rideMinutes ?? ''}
				/>
			</div>
		</div>
		<fieldset>
			<legend class="label">Für wen? (leer: alle)</legend>
			<div class="flex flex-wrap gap-2">
				{#each data.people as p (p.id)}
					<label class="chip">
						<input
							type="checkbox"
							name="memberIds"
							value={p.id}
							checked={s?.memberIds.includes(p.id)}
						/>
						{p.avatar}
						{p.displayName}
					</label>
				{/each}
			</div>
		</fieldset>
		<button class="btn-primary w-full sm:w-auto sm:self-start">
			{s ? 'Speichern' : 'Hinzufügen'}
		</button>
	</form>
{/snippet}

{#snippet feedback()}
	<FormError {form} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
