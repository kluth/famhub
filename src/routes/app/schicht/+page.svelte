<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import { shrinkPage } from '#lib/letters-client.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { ESCORT_LABELS } from '#lib/escort.js';
	import {
		DEFAULT_SLEEP_HOURS,
		DEFAULT_TIMES,
		SHIFT_CODES,
		SHIFT_ICONS,
		SHIFT_LABELS
	} from '#lib/shifts.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const adults = $derived(data.people.filter((p) => p.role !== 'child'));
	const nameOf = (id: string | null) => data.people.find((p) => p.id === id)?.displayName ?? '?';
	const planOf = (id: string) => data.plans.find((p) => p.memberId === id);
	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
	const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
	const wd = (d: string) => WD[new Date(`${d}T12:00:00Z`).getUTCDay()];
	const at = $derived(form && 'at' in form ? form.at : null);
	const saved = $derived(form && 'saved' in form ? form.saved : null);
	const suggest = $derived(form && 'suggest' in form ? form.suggest : null);
	let reading = $state('');
	/** Werte fürs Formular: Vorschlag aus dem Foto, sonst der gespeicherte Plan */
	const valuesFor = (id: string) => {
		const plan = planOf(id);
		if (suggest && at === id) return { ...suggest, sleepHours: plan?.sleepHours };
		return plan;
	};
</script>

<svelte:head><title>Schichtdienst · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Schichtdienst</h1>
<p class="text-sm text-muted">
	Tragt ein rollierendes Muster ein, z. B. <strong>FFSSNN--</strong> (zwei Früh-, zwei Spät-, zwei
	Nachtdienste, zwei Tage frei). FamHub zeigt dann, wo Bringen und Abholen mit der Schicht
	kollidiert, hält das Tablet nach dem Nachtdienst still („Papa schläft bis 13 Uhr“) und rechnet
	beim Einkauf nur mit denen, die mitessen. Dienstpläne aus einer App lassen sich zusätzlich als
	<a class="underline" href="/app/calendar/abos">Kalender abonnieren</a>.
</p>

{#if saved && !at}<p class="alert-success" role="status">{saved}</p>{/if}
{#if !at}<FormError {form} />{/if}

{#if data.conflicts.length}
	<section class="space-y-2 card" aria-labelledby="conflicts" data-testid="shift-conflicts">
		<h2 id="conflicts" class="text-lg font-bold">Passt nicht zur Schicht</h2>
		<ul class="divide-y divide-line">
			{#each data.conflicts as c (`${c.day}-${c.memberId}-${c.kind}`)}
				<li class="flex flex-wrap items-center gap-3 py-2" data-testid="shift-conflict">
					<span class="min-w-0 grow">
						<span class="block font-semibold">
							{wd(c.day)}
							{dm(c.day)} · {nameOf(c.memberId)}
							{ESCORT_LABELS[c.kind].toLowerCase()} · {c.time}
						</span>
						<span class="block text-sm text-muted">
							{nameOf(c.escortId)}
							{c.why === 'sleep' ? 'schläft nach dem Nachtdienst' : `hat ${SHIFT_LABELS[c.code]}`}
						</span>
					</span>
					{#if c.suggestion}
						<form method="POST" action="?/resolve" {@attach enhanced()}>
							<input type="hidden" name="memberId" value={c.memberId} />
							<input type="hidden" name="day" value={c.day} />
							<input type="hidden" name="kind" value={c.kind} />
							<input type="hidden" name="escortId" value={c.suggestion} />
							<button class="btn-primary">{nameOf(c.suggestion)} übernimmt</button>
						</form>
					{:else}
						<a class="btn-secondary" href="/app/escort">Jemand anderes …</a>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#each adults as person (person.id)}
	<section class="space-y-3 card" data-testid="shift-plan-{person.displayName}">
		<h2 class="text-lg font-bold">{person.displayName}</h2>
		{#if planOf(person.id)}
			<ol class="flex flex-wrap gap-1" aria-label="Die nächsten zwei Wochen">
				{#each planOf(person.id)?.days ?? [] as d (d.day)}
					<li
						class="w-14 rounded-control border border-line p-1 text-center text-sm"
						data-testid="shift-day"
					>
						<span class="block text-muted">{wd(d.day)} {dm(d.day)}</span>
						<span aria-hidden="true">{SHIFT_ICONS[d.code ?? '-']}</span>
						<span class="block font-semibold">{d.code ?? 'frei'}</span>
					</li>
				{/each}
			</ol>
		{/if}
		<details open={at === person.id && (!saved || !!suggest)}>
			<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
				{planOf(person.id) ? 'Muster ändern' : 'Schichtmuster eintragen'}
			</summary>
			{#if data.hasKey}
				<form
					method="POST"
					action="?/photo"
					enctype="multipart/form-data"
					class="mt-2 flex flex-wrap items-end gap-3 rounded-control border border-line p-3"
					{@attach enhanced(() => {
						reading = person.id;
						return async ({ update }) => {
							await update({ reset: false });
							reading = '';
						};
					})}
				>
					<input type="hidden" name="memberId" value={person.id} />
					<div class="min-w-0 grow">
						<label class="label" for="photo-{person.id}">Foto oder PDF vom Dienstplan</label>
						<input
							class="input"
							id="photo-{person.id}"
							type="file"
							name="pages"
							accept="image/*,application/pdf"
							required
							onchange={async (e) => {
								const input = e.currentTarget;
								const file = input.files?.[0];
								if (!file || file.type === 'application/pdf') return;
								const dt = new DataTransfer();
								dt.items.add(await shrinkPage(file));
								input.files = dt.files;
							}}
						/>
					</div>
					<button class="btn-secondary" disabled={reading === person.id}>
						{reading === person.id ? 'Claude liest den Plan …' : 'Muster vorschlagen'}
					</button>
					<p class="w-full text-xs text-muted">
						Claude liest die Schichten von {person.displayName}; das Foto wird nicht gespeichert. Du
						prüfst den Vorschlag und speicherst ihn selbst.
					</p>
				</form>
			{/if}
			{#if suggest && at === person.id}
				<p class="mt-2 alert-success" role="status" data-testid="shift-suggest">
					{suggest.days} Tage gelesen –
					{suggest.repeats
						? `das Muster ${suggest.pattern} wiederholt sich.`
						: 'kein sich wiederholendes Muster gefunden, der ganze Zeitraum ist eingetragen.'}
					Bitte prüfen und speichern.
				</p>
			{/if}
			<form
				method="POST"
				action="?/save"
				class="mt-2 grid gap-3 sm:grid-cols-2"
				{@attach enhanced(
					() =>
						({ update }) =>
							update({ reset: false })
				)}
			>
				<input type="hidden" name="memberId" value={person.id} />
				<div>
					<label class="label" for="pattern-{person.id}">Muster</label>
					<input
						class="input font-mono"
						id="pattern-{person.id}"
						name="pattern"
						maxlength="120"
						placeholder="FFSSNN--"
						value={at === person.id && form && 'values' in form
							? (form.values?.pattern ?? '')
							: (valuesFor(person.id)?.pattern ?? '')}
					/>
					{#if at === person.id}<FieldError {form} name="pattern" />{/if}
				</div>
				<div>
					<label class="label" for="anchor-{person.id}">Erster Tag des Musters</label>
					<input
						class="input"
						id="anchor-{person.id}"
						name="anchorDay"
						type="date"
						value={valuesFor(person.id)?.anchorDay ?? data.today}
					/>
				</div>
				{#each SHIFT_CODES as code (code)}
					<fieldset class="rounded-control border border-line p-2">
						<legend class="px-1 text-sm font-semibold">
							{SHIFT_ICONS[code]}
							{code} = {SHIFT_LABELS[code]}
						</legend>
						<div class="flex items-center gap-2">
							<input
								class="input"
								type="time"
								name="{code}from"
								aria-label="{SHIFT_LABELS[code]} von"
								value={valuesFor(person.id)?.times[code].from ?? DEFAULT_TIMES[code].from}
							/>
							<span aria-hidden="true">–</span>
							<input
								class="input"
								type="time"
								name="{code}to"
								aria-label="{SHIFT_LABELS[code]} bis"
								value={valuesFor(person.id)?.times[code].to ?? DEFAULT_TIMES[code].to}
							/>
						</div>
					</fieldset>
				{/each}
				<div>
					<label class="label" for="sleep-{person.id}">
						Tagschlaf nach dem Nachtdienst (Stunden)
					</label>
					<input
						class="input w-28"
						id="sleep-{person.id}"
						name="sleepHours"
						type="number"
						min="0"
						max="12"
						value={valuesFor(person.id)?.sleepHours ?? DEFAULT_SLEEP_HOURS}
					/>
				</div>
				<div class="flex items-end sm:col-span-2">
					<button class="btn-primary w-full sm:w-auto">Speichern</button>
				</div>
				<p class="text-sm text-muted sm:col-span-2">
					Muster leeren und speichern löscht den Schichtplan.
				</p>
			</form>
		</details>
		{#if at === person.id}
			{#if saved}<p class="mt-2 alert-success" role="status">{saved}</p>{/if}
			<FormError {form} fields={['pattern']} />
		{/if}
	</section>
{/each}
