<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { CARE_KINDS, CARE_LEVELS } from '#lib/care.js';
	import { telHref } from '#lib/health.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const me = $derived(data.member?.id ?? null);
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
	const nameOf = (id: string | null) => data.people.find((p) => p.id === id)?.displayName ?? '';
	const adults = $derived(data.people.filter((p) => p.role !== 'child'));
</script>

<svelte:head><title>Angehörige pflegen · FamHub</title></svelte:head>

<BackLink href="/app/health" label="Gesundheit" />
<h1 class="text-2xl font-bold">Angehörige pflegen</h1>
<p class="hint text-sm text-muted">
	Für Oma, Opa und alle, um die ihr euch kümmert: wer sie fährt, welche Fristen bei der Pflegekasse
	anstehen und ein Pflegetagebuch für den Begutachtungstermin. Wer als „gefährdet“ markiert ist,
	wird erwähnt, sobald jemand in der Familie krank eingetragen wird.
</p>

{#snippet feedback(key: string)}
	{#if at === key && form}
		<FormError {form} />
		{#if 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
	{/if}
{/snippet}

{#each data.relatives as r (r.id)}
	<section class="space-y-3 card" aria-labelledby="rel-{r.id}" data-testid="relative-{r.name}">
		<div class="flex flex-wrap items-baseline gap-2">
			<h2 id="rel-{r.id}" class="text-lg font-bold">{r.name}</h2>
			{#if r.careLevel}<span class="text-sm text-muted">Pflegegrad {r.careLevel}</span>{/if}
			{#if r.vulnerable}
				<span class="rounded-full bg-warn-soft px-2 text-sm text-warn">gefährdet</span>
			{/if}
			{#if r.phone}
				<a class="text-sm text-accent" href={telHref(r.phone)}>📞 {r.phone}</a>
			{/if}
		</div>
		{#if r.notes}<p class="text-sm whitespace-pre-line">{r.notes}</p>{/if}
		{@render feedback(r.id)}

		{#if r.cared}
			<div class="space-y-1">
				<h3 class="font-semibold">💊 Medikamentenplan</h3>
				{#if !r.memberId}
					<p class="text-sm text-muted">
						Für einen Medikamentenplan mit Erinnerung {r.name} als Person in der Familie anlegen (Gast)
						und hier verknüpfen.
					</p>
				{:else if r.meds.length}
					<ul class="text-sm">
						{#each r.meds as m (m.id)}
							<li>
								{m.name}{m.dose ? ` (${m.dose})` : ''}: {m.asNeeded
									? 'bei Bedarf'
									: m.times.join(', ')}
							</li>
						{/each}
					</ul>
					<a class="text-sm text-accent" href="/app/health#meds-heading">Medikamente bearbeiten</a>
				{:else}
					<p class="text-sm text-muted">
						Noch keine Medikamente – <a class="text-accent" href="/app/health#meds-heading">
							eintragen
						</a>.
					</p>
				{/if}
			</div>

			<div class="space-y-2">
				<h3 class="font-semibold">Anstehend</h3>
				{#if r.overdue.length}
					<ul class="space-y-1">
						{#each r.overdue as e (e.id)}
							<li class="flex flex-wrap items-center gap-2 text-danger" data-testid="care-overdue">
								<span class="grow">📌 {de(e.on)} {e.title} – überfällig</span>
								<form method="POST" action="?/done" {@attach enhanced(from(r.id))}>
									<input type="hidden" name="id" value={e.id} />
									<input type="hidden" name="relativeId" value={r.id} />
									<button class="btn-ghost min-h-10 px-3 text-sm">Erledigt</button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
				{#if r.upcoming.length}
					<ul class="divide-y divide-line">
						{#each r.upcoming as e (e.id)}
							<li class="flex flex-wrap items-center gap-2 py-2" data-testid="care-upcoming">
								<span class="grow">
									{CARE_KINDS[e.kind].icon}
									<strong>{de(e.on)}{e.time ? ` ${e.time}` : ''}</strong>
									{e.title}
									{#if e.kind === 'ride'}
										<span class="block text-sm {e.driverId ? 'text-success' : 'text-warn'}">
											{e.driverId ? `${nameOf(e.driverId)} fährt` : 'Wer fährt? Noch niemand'}
										</span>
									{/if}
								</span>
								{#if e.kind === 'ride' && me && e.driverId !== me}
									<form method="POST" action="?/claim" {@attach enhanced(from(r.id))}>
										<input type="hidden" name="id" value={e.id} />
										<input type="hidden" name="relativeId" value={r.id} />
										<button class="btn-secondary min-h-10 px-3 text-sm">Ich fahre</button>
									</form>
								{:else if e.kind === 'ride'}
									<form method="POST" action="?/claim" {@attach enhanced(from(r.id))}>
										<input type="hidden" name="id" value={e.id} />
										<input type="hidden" name="relativeId" value={r.id} />
										<input type="hidden" name="release" value="1" />
										<button class="btn-ghost min-h-10 px-3 text-sm">Doch nicht</button>
									</form>
								{:else}
									<form method="POST" action="?/done" {@attach enhanced(from(r.id))}>
										<input type="hidden" name="id" value={e.id} />
										<input type="hidden" name="relativeId" value={r.id} />
										<button class="btn-ghost min-h-10 px-3 text-sm">Erledigt</button>
									</form>
								{/if}
								{#if isParent}
									<form method="POST" action="?/removeEntry" {@attach enhanced(from(r.id))}>
										<input type="hidden" name="id" value={e.id} />
										<input type="hidden" name="relativeId" value={r.id} />
										<button class="btn-ghost min-h-10 px-3 text-sm" aria-label="{e.title} löschen">
											✕
										</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				{:else if !r.overdue.length}
					<p class="text-sm text-muted">Gerade keine Fahrten oder Fristen.</p>
				{/if}
			</div>

			<div class="grid gap-3 sm:grid-cols-3">
				<details class="rounded-control border border-line p-3">
					<summary class="cursor-pointer font-semibold">🚗 Fahrt eintragen</summary>
					<form
						method="POST"
						action="?/entry"
						class="mt-2 space-y-2"
						{@attach enhanced(from(r.id))}
					>
						<input type="hidden" name="relativeId" value={r.id} />
						<input type="hidden" name="kind" value="ride" />
						<label class="label" for="ride-title-{r.id}">Wohin?</label>
						<input
							class="input"
							id="ride-title-{r.id}"
							name="title"
							maxlength="120"
							placeholder="z. B. Hausarzt Dr. Meier"
							required
						/>
						<div class="grid grid-cols-2 gap-2">
							<div>
								<label class="label" for="ride-on-{r.id}">Tag</label>
								<input
									class="input"
									id="ride-on-{r.id}"
									name="on"
									type="date"
									min={data.today}
									required
								/>
							</div>
							<div>
								<label class="label" for="ride-time-{r.id}">Uhrzeit</label>
								<input class="input" id="ride-time-{r.id}" name="time" type="time" />
							</div>
						</div>
						<label class="label" for="ride-driver-{r.id}">Wer fährt?</label>
						<select class="input" id="ride-driver-{r.id}" name="driverId">
							<option value="">Noch offen</option>
							{#each adults as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
						</select>
						<button class="btn-primary w-full">Fahrt eintragen</button>
					</form>
				</details>
				<details class="rounded-control border border-line p-3">
					<summary class="cursor-pointer font-semibold">📌 Frist eintragen</summary>
					<form
						method="POST"
						action="?/entry"
						class="mt-2 space-y-2"
						{@attach enhanced(from(r.id))}
					>
						<input type="hidden" name="relativeId" value={r.id} />
						<input type="hidden" name="kind" value="deadline" />
						<label class="label" for="dl-title-{r.id}">Was?</label>
						<input
							class="input"
							id="dl-title-{r.id}"
							name="title"
							maxlength="120"
							list="care-templates"
							required
						/>
						<label class="label" for="dl-on-{r.id}">Bis wann?</label>
						<input class="input" id="dl-on-{r.id}" name="on" type="date" required />
						<button class="btn-primary w-full">Frist eintragen</button>
					</form>
				</details>
				<details class="rounded-control border border-line p-3">
					<summary class="cursor-pointer font-semibold">📓 Ins Pflegetagebuch</summary>
					<form
						method="POST"
						action="?/entry"
						class="mt-2 space-y-2"
						{@attach enhanced(from(r.id))}
					>
						<input type="hidden" name="relativeId" value={r.id} />
						<input type="hidden" name="kind" value="diary" />
						<label class="label" for="diary-title-{r.id}">Was wurde gemacht?</label>
						<input
							class="input"
							id="diary-title-{r.id}"
							name="title"
							maxlength="120"
							placeholder="z. B. Beim Duschen geholfen"
							required
						/>
						<div class="grid grid-cols-2 gap-2">
							<div>
								<label class="label" for="diary-on-{r.id}">Tag</label>
								<input
									class="input"
									id="diary-on-{r.id}"
									name="on"
									type="date"
									max={data.today}
									defaultValue={data.today}
								/>
							</div>
							<div>
								<label class="label" for="diary-min-{r.id}">Minuten</label>
								<input
									class="input"
									id="diary-min-{r.id}"
									name="minutes"
									type="number"
									min="1"
									max="1440"
									inputmode="numeric"
								/>
							</div>
						</div>
						<button class="btn-primary w-full">Eintragen</button>
					</form>
				</details>
			</div>

			{#if r.diary.length}
				<div class="space-y-1" data-testid="diary">
					<h3 class="font-semibold">📓 Zuletzt im Pflegetagebuch</h3>
					<ul class="text-sm">
						{#each r.diary as e (e.id)}
							<li>{de(e.on)} {e.title}{e.minutes ? ` (${e.minutes} Min.)` : ''}</li>
						{/each}
					</ul>
					<a class="text-sm text-accent" href="/app/health/angehoerige/{r.id}">
						Ganzes Pflegetagebuch als Text
					</a>
				</div>
			{/if}
		{/if}

		{#if isParent}
			<details>
				<summary class="cursor-pointer text-sm text-accent">Ändern</summary>
				{@render editForm(r)}
			</details>
		{/if}
	</section>
{/each}

<datalist id="care-templates">
	{#each data.templates as t (t)}<option value={t}></option>{/each}
</datalist>

{#snippet editForm(r: (typeof data.relatives)[number] | null)}
	<form
		method="POST"
		action={r ? '?/update' : '?/add'}
		class="mt-2 grid gap-3 sm:grid-cols-2"
		{@attach enhanced(from(r?.id ?? 'new', !r))}
	>
		{#if r}<input type="hidden" name="id" value={r.id} />{/if}
		<div>
			<label class="label" for="rel-name-{r?.id ?? 'new'}">Name</label>
			<input
				class="input"
				id="rel-name-{r?.id ?? 'new'}"
				name="name"
				maxlength="40"
				required
				placeholder="z. B. Oma Erna"
				value={r?.name ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="rel-phone-{r?.id ?? 'new'}">Telefon (optional)</label>
			<input
				class="input"
				id="rel-phone-{r?.id ?? 'new'}"
				name="phone"
				type="tel"
				maxlength="40"
				value={r?.phone ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="rel-level-{r?.id ?? 'new'}">Pflegegrad</label>
			<select class="input" id="rel-level-{r?.id ?? 'new'}" name="careLevel">
				{#each CARE_LEVELS as l (l)}
					<option value={l} selected={(r?.careLevel ?? 0) === l}>{l ? l : 'keiner'}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="rel-member-{r?.id ?? 'new'}">Person in FamHub (optional)</label>
			<select class="input" id="rel-member-{r?.id ?? 'new'}" name="memberId">
				<option value="">Keine</option>
				{#each data.people as p (p.id)}
					<option value={p.id} selected={r?.memberId === p.id}>{p.displayName}</option>
				{/each}
			</select>
		</div>
		<label class="flex items-start gap-3">
			<input type="checkbox" name="cared" class="mt-1 size-5" checked={r?.cared ?? true} />
			<span>Wir pflegen mit (Fahrdienst, Fristen, Pflegetagebuch)</span>
		</label>
		<label class="flex items-start gap-3">
			<input
				type="checkbox"
				name="vulnerable"
				class="mt-1 size-5"
				checked={r?.vulnerable ?? true}
			/>
			<span>Gefährdet – warnen, wenn jemand bei uns krank ist</span>
		</label>
		<div class="sm:col-span-2">
			<label class="label" for="rel-notes-{r?.id ?? 'new'}">Hinweise (optional)</label>
			<textarea
				class="input"
				id="rel-notes-{r?.id ?? 'new'}"
				name="notes"
				maxlength="500"
				value={r?.notes ?? ''}></textarea>
		</div>
		<div class="flex gap-2 sm:col-span-2">
			<button class="btn-primary">{r ? 'Speichern' : 'Eintragen'}</button>
			{#if r}
				<button class="btn-ghost text-danger" formaction="?/remove">Löschen</button>
			{/if}
		</div>
	</form>
{/snippet}

{#if isParent}
	<section class="card" aria-labelledby="new-heading">
		<h2 id="new-heading" class="text-lg font-bold">
			{data.relatives.length ? '+ Weitere Person' : 'Um wen kümmert ihr euch?'}
		</h2>
		{@render feedback('new')}
		{@render editForm(null)}
	</section>
{:else if !data.relatives.length}
	<p class="card text-muted">Noch niemand eingetragen – das machen Mama oder Papa.</p>
{/if}
