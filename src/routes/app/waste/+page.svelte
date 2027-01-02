<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import WasteChip from '#lib/components/WasteChip.svelte';
	import { addDays } from '#lib/chores/schedule.js';
	import { WASTE_INTERVALS, WASTE_TYPES, WASTE_TYPE_KEYS, pickupsByDay } from '#lib/waste.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const byDay = $derived([...pickupsByDay(data.pickups)]);
	/** So viele Abholtage stehen offen da, der Rest ist eingeklappt */
	const SHOWN = 6;

	const shortDate = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
	const stamp = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });

	function when(date: string) {
		const label = shortDate.format(new Date(`${date}T00:00:00Z`));
		if (date === data.today) return `Heute · ${label}`;
		if (date === addDays(data.today, 1)) return `Morgen · ${label}`;
		return label;
	}

	function interval(weeks: number) {
		if (weeks === 0) return 'einmalig';
		return weeks === 1 ? 'jede Woche' : `alle ${weeks} Wochen`;
	}
</script>

<svelte:head><title>Müllabfuhr · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Müllabfuhr</h1>
<p class="text-sm text-muted">
	Das Tablet zeigt am Vortag, welche Tonne raus muss, und am Abend kommt eine Mitteilung
	(einstellbar unter <a class="font-semibold text-accent" href="/app/notifications">
		Mitteilungen
	</a>).
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#snippet pickupDay(date: string, list: (typeof byDay)[number][1])}
	<li class="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3" data-testid="pickup-day">
		<span
			class="w-40 shrink-0 text-sm font-semibold {date === data.today ? 'text-warn' : 'text-muted'}"
		>
			{when(date)}
		</span>
		{#each list as p, i (p.type)}
			{#if i > 0}<span class="sr-only">, </span>{/if}
			<WasteChip pickup={p} size="sm" />
		{/each}
	</li>
{/snippet}

<section class="card p-0" aria-label="Nächste Abholungen">
	{#if byDay.length === 0}
		<div class="space-y-1 p-4">
			<p class="font-semibold">Noch keine Abholtermine.</p>
			{#if data.isParent}
				<p class="text-sm text-muted">
					Verbinde den Abfuhrkalender deiner Stadt oder trag einen festen Rhythmus ein.
				</p>
				<div class="flex flex-wrap gap-x-4">
					<a href="#url" class="inline-flex min-h-11 items-center font-bold text-accent">
						Kalender-Link eintragen
					</a>
					<a href="#type" class="inline-flex min-h-11 items-center font-bold text-accent">
						Rhythmus festlegen
					</a>
				</div>
			{/if}
		</div>
	{:else}
		<!-- Lange Listen: die nächsten Abholungen offen, der Rest zum Aufklappen -->
		<ul class="divide-y divide-line">
			{#each byDay.slice(0, SHOWN) as [date, list] (date)}
				{@render pickupDay(date, list)}
			{/each}
		</ul>
		{#if byDay.length > SHOWN}
			<details class="group border-t border-line">
				<summary
					class="flex min-h-12 cursor-pointer list-none items-center gap-1.5 px-4 text-sm font-bold text-accent [&::-webkit-details-marker]:hidden"
				>
					<ChevronRight
						class="size-4 transition-transform group-open:rotate-90"
						aria-hidden="true"
					/>
					{byDay.length - SHOWN} weitere Abholtage
				</summary>
				<ul class="divide-y divide-line border-t border-line">
					{#each byDay.slice(SHOWN) as [date, list] (date)}
						{@render pickupDay(date, list)}
					{/each}
				</ul>
			</details>
		{/if}
	{/if}
</section>

{#if data.nextDuties.length}
	<p class="card text-sm" data-testid="waste-duty-next">
		🗑️ Nächste Abholung:
		{#each data.nextDuties as d, i (d.type)}
			{#if i > 0},
			{/if}{WASTE_TYPES[d.type].label} –
			<strong>{d.name ?? `${d.absent} ist nicht da, wer springt ein?`}</strong>
		{/each}
	</p>
{/if}

{#if data.isParent}
	<section class="space-y-3 card" aria-labelledby="duty-h" data-testid="waste-duty">
		<div>
			<h2 id="duty-h" class="text-lg font-bold">Wer bringt raus?</h2>
			<p class="text-sm text-muted">
				Fest eine Person oder im Wechsel über eine Reihe aus
				<a class="font-semibold text-accent" href="/app/turns">Wer ist dran?</a>. Der Name steht in
				der Abend-Mitteilung; nach dem Abholtag ist in der Reihe die/der Nächste dran. Wer verreist
				oder krank ist, wird übersprungen.
			</p>
		</div>
		<ul class="divide-y divide-line">
			{#each WASTE_TYPE_KEYS.filter((t) => t !== 'other') as t (t)}
				<li class="py-2">
					<form
						method="POST"
						action="?/duty"
						class="flex flex-wrap items-center gap-3"
						{@attach enhanced()}
					>
						<input type="hidden" name="type" value={t} />
						<label class="w-40 font-semibold" for="duty-{t}">
							{WASTE_TYPES[t].icon}
							{WASTE_TYPES[t].label}
						</label>
						<select
							class="input max-w-xs"
							id="duty-{t}"
							name="value"
							value={data.dutyChoices.find((c) => c.type === t)?.value ?? ''}
							onchange={(e) => e.currentTarget.form?.requestSubmit()}
						>
							<option value="">Nicht festgelegt</option>
							{#each data.dutyTurns as r (r.id)}
								<option value="t:{r.id}">{r.icon} Im Wechsel: {r.title}</option>
							{/each}
							{#each data.dutyPeople as m (m.id)}
								<option value="m:{m.id}">{m.name}</option>
							{/each}
						</select>
						<noscript><button class="btn-secondary">Speichern</button></noscript>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.isParent && data.feed}
	<section class="space-y-4 card">
		<div>
			<h2 class="text-lg font-bold">Abfuhrkalender der Stadt</h2>
			<p class="hint text-sm text-muted">
				Die meisten Städte und Landkreise bieten ihren Abfuhrkalender als iCal/ICS-Link an (oft
				„Kalender abonnieren“ in der Abfall-App oder auf der Website). Er wird zweimal täglich neu
				geladen.
			</p>
		</div>
		<form method="POST" action="?/feed" class="space-y-3" {@attach enhanced()}>
			<div>
				<label class="label" for="url">iCal-Adresse</label>
				<input
					class="input"
					id="url"
					name="url"
					type="url"
					inputmode="url"
					autocomplete="url"
					enterkeyhint="done"
					placeholder="https://… oder webcal://…"
					value={data.feed.url ?? undefined}
				/>
			</div>
			<div class="flex flex-wrap gap-2">
				<button class="btn-primary">Speichern</button>
				{#if data.feed.url}
					<button class="btn-secondary" formaction="?/refresh">Jetzt aktualisieren</button>
				{/if}
			</div>
		</form>
		{#if data.feed.url && data.feed.syncedAt}
			<p class="text-sm {data.feed.error ? 'text-danger' : 'text-muted'}" data-testid="feed-status">
				{data.feed.error
					? `Letzter Versuch ${stamp.format(data.feed.syncedAt)}: ${data.feed.error}`
					: `Zuletzt geladen ${stamp.format(data.feed.syncedAt)}`}
			</p>
		{/if}
	</section>

	<section class="space-y-4 card">
		<div>
			<h2 class="text-lg font-bold">Fester Rhythmus</h2>
			<p class="hint text-sm text-muted">
				Ohne Kalender-Link: Abholung ab einem Tag regelmäßig, z. B. Restmüll alle 2 Wochen.
			</p>
		</div>
		{#if data.rules.length > 0}
			<ul class="divide-y divide-line">
				{#each data.rules as rule (rule.id)}
					<li class="flex items-center gap-3 py-2" data-testid="waste-rule">
						<span
							class="size-4 shrink-0 rounded-full {WASTE_TYPES[rule.type].dot}"
							aria-hidden="true"
						></span>
						<span class="min-w-0 grow">
							<span class="font-semibold">{rule.label || WASTE_TYPES[rule.type].label}</span>
							<span class="text-sm text-muted">
								· {interval(rule.intervalWeeks)}
								{rule.intervalWeeks === 0 ? 'am' : 'ab'}
								{shortDate.format(new Date(`${rule.startDate}T00:00:00Z`))}
							</span>
						</span>
						<form
							method="POST"
							action="?/deleteRule"
							class="shrink-0"
							{@attach enhanced(({ cancel }) => {
								if (
									!confirm(
										`${WASTE_TYPES[rule.type].label} (${interval(rule.intervalWeeks)}) löschen?`
									)
								)
									cancel();
							})}
						>
							<input type="hidden" name="id" value={rule.id} />
							<button class="btn-secondary" aria-label="{WASTE_TYPES[rule.type].label} löschen">
								Löschen
							</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
		<form
			method="POST"
			action="?/addRule"
			class="flex flex-wrap items-end gap-3"
			{@attach enhanced()}
		>
			<div>
				<label class="label" for="type">Müllart</label>
				<select class="input" id="type" name="type">
					{#each WASTE_TYPE_KEYS as key (key)}
						<option value={key}>{WASTE_TYPES[key].icon} {WASTE_TYPES[key].label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="startDate">Nächster Abholtag</label>
				<input class="input" id="startDate" name="startDate" type="date" required />
			</div>
			<div>
				<label class="label" for="intervalWeeks">Rhythmus</label>
				<select class="input" id="intervalWeeks" name="intervalWeeks">
					{#each WASTE_INTERVALS as weeks (weeks)}
						<option value={weeks} selected={weeks === 2}>{interval(weeks)}</option>
					{/each}
					<option value={0}>einmalig</option>
				</select>
			</div>
			<div>
				<label class="label" for="ruleLabel">Name (optional)</label>
				<input
					class="input"
					id="ruleLabel"
					name="label"
					maxlength="40"
					placeholder="z. B. Weihnachtsbaum"
				/>
			</div>
			<button class="btn-primary w-full sm:w-auto">Hinzufügen</button>
		</form>
		<p class="hint text-sm text-muted">
			Heißt eine Abholung „Weihnachtsbaum“, legt FamHub eine Woche vorher die Aufgabe „Baum
			abschmücken“ an.
		</p>
		{#if data.hasState}
			<form
				method="POST"
				action="?/shift"
				class="flex flex-wrap items-center gap-3"
				{@attach enhanced()}
			>
				<label class="flex items-center gap-2">
					<input
						type="checkbox"
						name="wasteShift"
						checked={data.wasteShift}
						data-testid="waste-shift"
					/>
					Nach Feiertagen einen Tag später abholen (Rhythmen)
				</label>
				<button class="btn-secondary">Speichern</button>
			</form>
		{/if}
	</section>
{/if}
