<script lang="ts">
	import Search from '@lucide/svelte/icons/search';
	import { invalidate } from '$app/navigation';
	import { enhanced } from '#lib/forms.js';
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
</script>

<svelte:head><title>Abfahrten · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Abfahrten</h1>
<p class="text-sm text-muted">
	Bus und Bahn an euren Haltestellen, mit Verspätungen und Fußweg. Auf dem Tablet erscheinen sie
	morgens im gewählten Zeitfenster auf der Startseite.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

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
	{#if !isParent}<p class="card text-muted">Noch keine Haltestelle eingerichtet.</p>{/if}
{/each}

{#if isParent}
	{#each data.stops as s (s.id)}
		<details class="card">
			<summary class="cursor-pointer font-semibold">{s.label ?? s.name} einstellen</summary>
			<div class="mt-3">{@render settings(s, `s-${s.id}`)}</div>
			<form method="POST" action="?/remove" class="mt-3" {@attach enhanced()}>
				<input type="hidden" name="id" value={s.id} />
				<button class="btn-ghost text-danger">Haltestelle entfernen</button>
			</form>
		</details>
	{/each}

	{#if data.stops.length < MAX_STOPS}
		<section class="card">
			<h2 class="mb-3 text-lg font-bold">Haltestelle hinzufügen</h2>
			<form method="POST" action="?/search" class="flex items-end gap-2" {@attach enhanced()}>
				<label class="grow">
					<span class="label">Haltestelle suchen</span>
					<input
						class="input"
						name="query"
						placeholder="z. B. Lindenplatz Musterstadt"
						value={form && 'query' in form ? form.query : ''}
						autocomplete="off"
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
		{@attach enhanced(
			s
				? () =>
						({ update }) =>
							update({ reset: false })
				: undefined
		)}
	>
		{#if s}
			<input type="hidden" name="id" value={s.id} />
		{:else if found}
			<fieldset class="flex flex-col gap-1">
				<legend class="label">Gefunden</legend>
				{#each found as f, i (f.id)}
					<label class="flex items-start gap-2 rounded-lg border border-line p-2">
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
		<button class="btn-primary self-start">{s ? 'Speichern' : 'Hinzufügen'}</button>
	</form>
{/snippet}
