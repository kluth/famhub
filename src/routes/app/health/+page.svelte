<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import type { SubmitFunction } from '$app/forms';
	import Plus from '@lucide/svelte/icons/plus';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { POLLEN_TYPES, levelWord, pollenLabel, pollenRegionName, uvWord } from '#lib/health.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	let editing = $state<string | null>(null);
	let asNeeded = $state(false);

	type Med = (typeof data.medications)[number];
	const running = $derived(data.medications.filter((m) => m.active || m.future));
	const ended = $derived(data.medications.filter((m) => !m.active && !m.future));

	function nameOf(id: string | null) {
		return data.people.find((p) => p.id === id)?.displayName ?? '–';
	}
	function personOf(id: string) {
		return data.people.find((p) => p.id === id);
	}
	function de(day: string | null) {
		return day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.` : '';
	}
	function period(m: Med) {
		if (m.future) return `ab ${de(m.startOn)}`;
		if (m.endOn) return `bis ${de(m.endOn)}`;
		return 'dauerhaft';
	}
	const levelClass = (n: number) =>
		n >= 2.5 ? 'text-danger' : n >= 2 ? 'text-warn' : n >= 1 ? 'text-fg' : 'text-muted';
	function doseOf(s: { medicationId: string; time: string }) {
		return data.doseToday.find((d) => d.medicationId === s.medicationId && d.time === s.time);
	}
	const children = $derived(data.people.filter((p) => p.role === 'child'));

	/** Rückmeldung erscheint am Bereich, in dem abgeschickt wurde (lange Seite) */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true, after?: () => void): SubmitFunction =>
		() => {
			at = key;
			return async ({ result, update }) => {
				await update({ reset });
				if (result.type === 'success') after?.();
			};
		};
	const medKey = (m: { id: string } | null) => (m ? `med-${m.id}` : 'meds-new');
	const confirmRemove =
		(name: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(`„${name}“ mit allen Einträgen löschen?`)) return cancel();
			at = 'meds';
		};
</script>

<svelte:head><title>Gesundheit · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Gesundheit</h1>
<p class="text-sm text-muted">
	Medikamente mit Erinnerung, Vorsorge und Impfungen, Pollenflug und UV – und alles, was ein
	Babysitter wissen muss.
</p>

{#if at === null}{@render feedback()}{/if}

<section class="card" aria-labelledby="today-heading" data-testid="doses-today">
	<h2 id="today-heading" class="mb-2 text-lg font-bold">💊 Heute</h2>
	{#if at === 'today'}{@render feedback()}{/if}
	{#if !data.slots.length && !data.asNeeded.length}
		<p class="text-sm text-muted">Heute ist kein Medikament dran.</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.slots as s (s.medicationId + s.time)}
				<li class="flex items-center gap-3 py-2" data-testid="dose">
					<span class="w-14 shrink-0 font-bold tabular-nums">{s.time}</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold">{s.name}{s.dose ? ` · ${s.dose}` : ''}</span>
						<span class="text-sm text-muted">{nameOf(s.memberId)}</span>
					</span>
					{#if s.given && doseOf(s)}
						<span class="flex items-center gap-1 text-sm font-semibold text-success">
							<Check class="size-4" aria-hidden="true" />Gegeben
						</span>
						<form method="POST" action="?/undo" {@attach enhanced(from('today'))}>
							<input type="hidden" name="id" value={doseOf(s)?.id} />
							<button class="btn-ghost min-w-11 px-0" aria-label="{s.name} {s.time}: wieder öffnen">
								<Undo2 class="size-4" aria-hidden="true" />
							</button>
						</form>
					{:else}
						<form method="POST" action="?/give" {@attach enhanced(from('today'))}>
							<input type="hidden" name="medicationId" value={s.medicationId} />
							<input type="hidden" name="time" value={s.time} />
							<button class="btn-primary" aria-label="{s.name} {s.time}: gegeben">Gegeben</button>
						</form>
					{/if}
				</li>
			{/each}
			{#each data.asNeeded as m (m.id)}
				<li class="flex items-center gap-3 py-2">
					<span class="w-14 shrink-0 text-sm text-muted">Bedarf</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold">{m.name}{m.dose ? ` · ${m.dose}` : ''}</span>
						<span class="text-sm text-muted">
							{nameOf(m.memberId)}{m.given.length
								? ` · heute ${m.given.map((g) => g.time).join(', ')}`
								: ''}
						</span>
					</span>
					<form method="POST" action="?/give" {@attach enhanced(from('today'))}>
						<input type="hidden" name="medicationId" value={m.id} />
						<button class="btn-secondary" aria-label="{m.name}: jetzt gegeben">
							Jetzt gegeben
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section class="card p-0" aria-labelledby="meds-heading">
	<h2 id="meds-heading" class="px-4 pt-4 text-lg font-bold">Medikamente</h2>
	{#if at === 'meds' || (at?.startsWith('med') && form && 'saved' in form)}
		<div class="px-4 pt-3">{@render feedback()}</div>
	{/if}
	{#if !running.length}
		<p class="p-4 text-sm text-muted">
			Gerade nimmt niemand etwas regelmäßig. Tragt Antibiotika, Fiebersaft oder Dauermedikamente ein
			– FamHub erinnert zur Uhrzeit, und am Tablet kann abgehakt werden.
		</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each running as m (m.id)}
				{@render medRow(m)}
			{/each}
		</ul>
	{/if}
	{#if ended.length}
		<details class="border-t border-line px-4 py-2">
			<summary class="cursor-pointer py-2 text-sm font-semibold text-muted">
				Beendet ({ended.length})
			</summary>
			<ul class="divide-y divide-line">
				{#each ended as m (m.id)}
					{@render medRow(m)}
				{/each}
			</ul>
		</details>
	{/if}
	{#if isParent}
		<details class="border-t border-line" open={!data.medications.length}>
			<summary
				class="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold text-accent"
			>
				<Plus class="size-4" aria-hidden="true" />Medikament eintragen
			</summary>
			<div class="px-4 pb-4">
				{@render medForm(null)}
			</div>
		</details>
	{/if}
</section>

{#snippet medRow(m: Med)}
	<li class="px-4 py-3" data-testid="medication">
		<div class="flex items-start gap-3">
			{#if personOf(m.memberId)}<Avatar member={personOf(m.memberId)!} size="sm" />{/if}
			<div class="min-w-0 grow">
				<p class="font-semibold">{m.name}{m.dose ? ` · ${m.dose}` : ''}</p>
				<p class="text-sm text-muted">
					{nameOf(m.memberId)} · {m.asNeeded ? 'bei Bedarf' : m.times.join(', ')} · {period(m)}
				</p>
				{#if m.note}<p class="text-sm">{m.note}</p>{/if}
			</div>
			{#if isParent}
				<button
					type="button"
					class="btn-ghost px-3"
					onclick={() => (editing = editing === m.id ? null : m.id)}
					aria-expanded={editing === m.id}
				>
					Ändern
				</button>
			{/if}
		</div>
		{#if editing === m.id}
			<div class="mt-3 space-y-3 rounded-control border border-line p-3">
				{@render medForm(m)}
				<div class="flex flex-wrap gap-2">
					{#if m.active && m.startOn < data.today}
						<form method="POST" action="?/stop" {@attach enhanced(from('meds'))}>
							<input type="hidden" name="id" value={m.id} />
							<button class="btn-secondary">Ab heute beenden</button>
						</form>
					{/if}
					<form method="POST" action="?/remove" {@attach enhanced(confirmRemove(m.name))}>
						<input type="hidden" name="id" value={m.id} />
						<button class="btn-danger">Löschen</button>
					</form>
				</div>
			</div>
		{/if}
	</li>
{/snippet}

{#snippet medForm(m: Med | null)}
	<form
		method="POST"
		action={m ? '?/update' : '?/add'}
		class="grid gap-3 sm:grid-cols-2"
		{@attach enhanced(
			from(medKey(m), !m, () => {
				if (m) editing = null;
			})
		)}
	>
		{#if m}<input type="hidden" name="id" value={m.id} />{/if}
		<div>
			<label class="label" for="med-member-{m?.id ?? 'new'}">Für wen?</label>
			<select class="input" id="med-member-{m?.id ?? 'new'}" name="memberId" required>
				{#each data.people as p (p.id)}
					<option value={p.id} selected={m?.memberId === p.id}>{p.displayName}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="med-name-{m?.id ?? 'new'}">Medikament</label>
			<input
				class="input"
				id="med-name-{m?.id ?? 'new'}"
				name="name"
				required
				maxlength="60"
				value={m?.name ?? ''}
				enterkeyhint="next"
			/>
		</div>
		<div>
			<label class="label" for="med-dose-{m?.id ?? 'new'}">Menge (optional)</label>
			<input
				class="input"
				id="med-dose-{m?.id ?? 'new'}"
				name="dose"
				maxlength="40"
				placeholder="z. B. 5 ml, 1 Tablette"
				value={m?.dose ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="med-times-{m?.id ?? 'new'}">Uhrzeiten</label>
			<input
				class="input"
				id="med-times-{m?.id ?? 'new'}"
				name="times"
				placeholder="z. B. 8:00, 13:00, 20:00"
				enterkeyhint="next"
				aria-describedby="med-times-hint-{m?.id ?? 'new'}"
				value={m?.times.join(', ') ?? ''}
				disabled={m ? m.asNeeded : asNeeded}
				aria-invalid={(at === medKey(m) && form?.field === 'times') || undefined}
			/>
			{#if at === medKey(m)}<FieldError {form} name="times" />{/if}
			<p class="mt-1 text-sm text-muted" id="med-times-hint-{m?.id ?? 'new'}">
				Mehrere mit Komma trennen.
			</p>
		</div>
		<label class="flex min-h-11 items-center gap-3 sm:col-span-2">
			{#if m}
				<input type="checkbox" name="asNeeded" class="size-5 rounded" checked={m.asNeeded} />
			{:else}
				<input type="checkbox" name="asNeeded" class="size-5 rounded" bind:checked={asNeeded} />
			{/if}
			Bei Bedarf (keine festen Zeiten, nur abhaken, wenn gegeben)
		</label>
		<div>
			<label class="label" for="med-start-{m?.id ?? 'new'}">Ab</label>
			<input
				class="input"
				id="med-start-{m?.id ?? 'new'}"
				name="startOn"
				type="date"
				value={m?.startOn ?? data.today}
			/>
		</div>
		<div>
			<label class="label" for="med-end-{m?.id ?? 'new'}">Bis (leer: dauerhaft)</label>
			<input
				class="input"
				id="med-end-{m?.id ?? 'new'}"
				name="endOn"
				type="date"
				value={m?.endOn ?? ''}
				aria-invalid={(at === medKey(m) && form?.field === 'endOn') || undefined}
			/>
			{#if at === medKey(m)}<FieldError {form} name="endOn" />{/if}
		</div>
		{#if !m}
			<div>
				<label class="label" for="med-days-new">…oder so viele Tage</label>
				<input
					class="input"
					id="med-days-new"
					name="days"
					type="number"
					inputmode="numeric"
					min="1"
					max="365"
					placeholder="z. B. 7"
				/>
			</div>
		{/if}
		<div class={m ? 'sm:col-span-2' : ''}>
			<label class="label" for="med-note-{m?.id ?? 'new'}">Hinweis (optional)</label>
			<input
				class="input"
				id="med-note-{m?.id ?? 'new'}"
				name="note"
				maxlength="200"
				placeholder="z. B. nach dem Essen, im Kühlschrank"
				value={m?.note ?? ''}
			/>
		</div>
		{#if at === medKey(m) && form && 'error' in form}
			<div class="sm:col-span-2"><FormError {form} fields={['times', 'endOn']} /></div>
		{/if}
		<div class="sm:col-span-2">
			<button class="btn-primary w-full sm:w-auto">{m ? 'Speichern' : 'Eintragen'}</button>
		</div>
	</form>
{/snippet}

<section class="card p-0" aria-labelledby="checkups-heading">
	<h2 id="checkups-heading" class="px-4 pt-4 text-lg font-bold">🩺 Vorsorge & Impfungen</h2>
	<ul class="divide-y divide-line">
		{#each data.people as p (p.id)}
			<li>
				<a href="/app/health/{p.id}" class="flex min-h-14 items-center gap-3 px-4 py-2">
					<Avatar member={p} size="sm" />
					<span class="grow font-semibold">{p.displayName}</span>
					<span class="text-sm text-muted">
						{p.role === 'child' ? 'U-Untersuchungen, Impfungen' : 'Impfungen'}
					</span>
					<ChevronRight class="size-5 text-muted" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
	{#if !children.length}
		<p class="px-4 pb-4 text-sm text-muted">Noch keine Kinder angelegt.</p>
	{/if}
</section>

<a href="/app/health/babysitter" class="flex items-center gap-3 card">
	<span class="text-2xl" aria-hidden="true">🧸</span>
	<span class="grow">
		<span class="block font-bold">Babysitter</span>
		<span class="text-sm text-muted">Notfallnummern, Hinweise zu den Kindern, Tablet-Modus</span>
	</span>
	<ChevronRight class="size-5 text-muted" aria-hidden="true" />
</a>

<section class="space-y-3 card" aria-labelledby="pollen-heading" data-testid="pollen">
	<h2 id="pollen-heading" class="text-lg font-bold">🤧 Pollen & UV</h2>
	{#if at === 'pollen'}{@render feedback()}{/if}
	{#if data.uv !== null}
		<p>
			UV-Index heute: <strong>{data.uv} ({uvWord(data.uv)})</strong>{#if data.uv >= 3}
				– Sonnencreme, Kappe, mittags Schatten.{/if}
		</p>
	{/if}
	{#if data.pollen.region === null}
		<p class="text-sm text-muted">
			Wählt euer Gebiet, dann zeigt FamHub den Pollenflug-Gefahrenindex des Deutschen Wetterdienstes
			– und auf der Startseite, wenn es für jemanden von euch stark wird.
		</p>
	{:else if data.pollen.days}
		<div class="overflow-x-auto">
			<table class="w-full text-sm">
				<caption class="sr-only">Pollenflug in {pollenRegionName(data.pollen.region)}</caption>
				<thead>
					<tr class="text-left text-muted">
						<th scope="col" class="py-1 font-semibold">Pollen</th>
						<th scope="col" class="py-1 font-semibold">Heute</th>
						<th scope="col" class="py-1 font-semibold">Morgen</th>
					</tr>
				</thead>
				<tbody>
					{#each POLLEN_TYPES as t (t.key)}
						<tr class="border-t border-line">
							<th scope="row" class="py-1.5 text-left font-medium">{t.label}</th>
							{#each [data.pollen.days.today, data.pollen.days.tomorrow] as day, i (i)}
								<td class="py-1.5 {levelClass(day[t.key] ?? 0)}">{levelWord(day[t.key] ?? 0)}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="text-xs text-muted">
			Quelle: <a
				class="underline"
				href="https://www.dwd.de/pollenflug"
				rel="noopener"
				target="_blank"
			>
				Deutscher Wetterdienst
			</a>{data.pollen.updated ? `, Stand ${data.pollen.updated}` : ''}
		</p>
	{:else}
		<p class="text-sm text-muted">
			Gerade keine Vorhersage vom Deutschen Wetterdienst (außerhalb der Saison oder nicht
			erreichbar).
		</p>
	{/if}

	{#if isParent}
		<form
			method="POST"
			action="?/region"
			class="flex flex-wrap items-end gap-2"
			{@attach enhanced(from('pollen'))}
		>
			<div class="grow">
				<label class="label" for="pollen-region">Gebiet</label>
				<select class="input" id="pollen-region" name="region">
					<option value="">Kein Pollenflug</option>
					{#if data.pollen.regions.mine.length}
						<optgroup label="In eurem Bundesland">
							{#each data.pollen.regions.mine as r (r.id)}
								<option value={r.id} selected={data.pollen.region === r.id}>{r.name}</option>
							{/each}
						</optgroup>
					{/if}
					<optgroup label={data.pollen.regions.mine.length ? 'Andere' : 'Gebiete'}>
						{#each data.pollen.regions.others as r (r.id)}
							<option value={r.id} selected={data.pollen.region === r.id}>{r.name}</option>
						{/each}
					</optgroup>
				</select>
			</div>
			<button class="btn-secondary">Speichern</button>
		</form>

		<div class="space-y-2">
			<h3 class="font-semibold">Wer reagiert auf welche Pollen?</h3>
			<p class="text-sm text-muted">
				Wird es für jemanden stark, zeigt die Startseite einen Hinweis.
			</p>
			{#each data.people as p (p.id)}
				<form
					method="POST"
					action="?/allergies"
					class="rounded-control border border-line p-3"
					{@attach enhanced(from('pollen', false))}
				>
					<input type="hidden" name="memberId" value={p.id} />
					<fieldset>
						<legend class="mb-1 flex items-center gap-2 font-semibold">
							<Avatar member={p} size="sm" />{p.displayName}
						</legend>
						<div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
							{#each POLLEN_TYPES as t (t.key)}
								<label
									class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line bg-raised px-3 text-sm has-[:checked]:border-accent"
								>
									<input
										type="checkbox"
										name="pollen"
										value={t.key}
										class="size-5 rounded"
										checked={p.pollenAllergies.includes(t.key)}
									/>
									{pollenLabel(t.key)}
								</label>
							{/each}
						</div>
					</fieldset>
					<button class="mt-3 btn-secondary">Speichern</button>
				</form>
			{/each}
		</div>
	{/if}
</section>

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
