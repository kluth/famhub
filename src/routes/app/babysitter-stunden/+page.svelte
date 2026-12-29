<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { hoursText } from '#lib/sitter-hours.js';
	import { monthName } from '#lib/milestones.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const money = (c: number) =>
		(c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
</script>

<svelte:head><title>Babysitter-Stunden · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">⏱️ Babysitter-Stundenkonto</h1>
<p class="text-muted">
	Läuft der Babysitter-Modus, zählt FamHub die Zeit mit. Abends ohne Tablet einfach von Hand
	nachtragen. Pro Monat gibt es die Summe und eine Quittung – die gehört in die
	<a class="underline" href="/app/steuer">Steuer-Mappe</a> (Kinderbetreuungskosten, nur mit Überweisung).
</p>

<nav class="flex items-center gap-2" aria-label="Monat">
	<a class="btn-secondary" href="?monat={data.prev}">← {monthName(data.prev)}</a>
	<strong class="px-2">{monthName(data.month)} {data.month.slice(0, 4)}</strong>
	<a class="btn-secondary" href="?monat={data.next}">{monthName(data.next)} →</a>
</nav>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="sum-h">
	<h2 id="sum-h" class="text-lg font-bold">Summe im {monthName(data.month)}</h2>
	{#if data.totals.length}
		<ul class="divide-y divide-line">
			{#each data.totals as t (t.name)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="sitter-total">
					<span class="flex-1">
						<strong>{t.name}</strong>: {hoursText(t.minutes)} · {money(t.cents)}
						{#if t.openCents}<span class="text-warn">· offen {money(t.openCents)}</span>{/if}
					</span>
					{#if t.openCents}
						<form method="POST" action="?monat={data.month}&/paid" {@attach enhanced()}>
							<input type="hidden" name="month" value={data.month} />
							<input type="hidden" name="name" value={t.name} />
							<button class="btn-secondary" aria-label="Bezahlt: {t.name}">Bezahlt</button>
						</form>
					{/if}
					<a
						class="btn-secondary"
						href="/app/babysitter-stunden/quittung?monat={data.month}&name={encodeURIComponent(
							t.name
						)}"
					>
						Quittung
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">In diesem Monat ist nichts eingetragen.</p>
	{/if}
</section>

{#if data.shifts.length}
	<section class="space-y-2 card" aria-labelledby="list-h">
		<h2 id="list-h" class="text-lg font-bold">Einzelne Zeiten</h2>
		<ul class="divide-y divide-line">
			{#each data.shifts as s (s.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="sitter-shift">
					<span class="flex-1">
						{dm(s.day)} · {s.from}–{s.to} · {s.name} · {hoursText(s.minutes)} · {money(s.cents)}
						{#if s.running}<span class="font-semibold">· läuft</span>{/if}
						{#if s.paid}<span class="text-muted">· bezahlt</span>{/if}
						{#if s.note}<span class="text-muted">· {s.note}</span>{/if}
					</span>
					<form method="POST" action="?monat={data.month}&/remove" {@attach enhanced()}>
						<input type="hidden" name="id" value={s.id} />
						<button class="btn-secondary" aria-label="Entfernen: {s.name} am {dm(s.day)}">✕</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="space-y-3 card" aria-labelledby="add-h">
	<h2 id="add-h" class="text-lg font-bold">Von Hand nachtragen</h2>
	<form
		method="POST"
		action="?monat={data.month}&/add"
		class="grid gap-3 sm:grid-cols-3"
		{@attach enhanced()}
	>
		<div>
			<label class="label" for="sh-name">Wer</label>
			<input class="input" id="sh-name" name="name" required maxlength="40" />
		</div>
		<div>
			<label class="label" for="sh-day">Tag</label>
			<input class="input" id="sh-day" name="day" type="date" required max={data.today} />
		</div>
		<div>
			<label class="label" for="sh-rate">Stundenlohn (€)</label>
			<input class="input" id="sh-rate" name="rate" inputmode="decimal" placeholder="wie zuletzt" />
		</div>
		<div>
			<label class="label" for="sh-from">Von</label>
			<input class="input" id="sh-from" name="from" type="time" required />
		</div>
		<div>
			<label class="label" for="sh-to">Bis</label>
			<input class="input" id="sh-to" name="to" type="time" required />
		</div>
		<div>
			<label class="label" for="sh-note">Notiz</label>
			<input class="input" id="sh-note" name="note" maxlength="120" />
		</div>
		<div class="sm:col-span-3">
			<button class="btn-primary" data-testid="sitter-add">Eintragen</button>
		</div>
	</form>
</section>
