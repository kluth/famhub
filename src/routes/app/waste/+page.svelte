<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { addDays } from '#lib/chores/schedule.js';
	import {
		WASTE_INTERVALS,
		WASTE_TYPES,
		WASTE_TYPE_KEYS,
		pickupLabel,
		pickupsByDay
	} from '#lib/waste.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const byDay = $derived([...pickupsByDay(data.pickups)]);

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
		return weeks === 1 ? 'jede Woche' : `alle ${weeks} Wochen`;
	}
</script>

<svelte:head><title>Müllabfuhr · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Müllabfuhr</h1>
<p class="text-sm text-stone-600">
	Das Tablet zeigt am Vortag, welche Tonne raus muss, und am Abend kommt eine Mitteilung
	(einstellbar unter <a class="font-semibold text-teal-700" href="/app/notifications">
		Mitteilungen
	</a>).
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="card p-0" aria-label="Nächste Abholungen">
	{#if byDay.length === 0}
		<p class="p-4 text-sm text-stone-500">
			Noch keine Abholtermine. {data.isParent
				? 'Verbinde unten den Abfuhrkalender deiner Stadt oder trag einen Rhythmus ein.'
				: ''}
		</p>
	{:else}
		<ul class="divide-y divide-stone-100">
			{#each byDay as [date, list] (date)}
				<li class="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="pickup-day">
					<span class="w-44 shrink-0 text-sm font-semibold text-stone-600">
						{when(date)}
					</span>
					{#each list as p (p.type)}
						<span class="rounded-full px-3 py-1 text-sm font-medium {WASTE_TYPES[p.type].tone}">
							{WASTE_TYPES[p.type].icon}
							{pickupLabel(p)}
						</span>
					{/each}
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#if data.isParent && data.feed}
	<section class="space-y-4 card">
		<div>
			<h2 class="text-lg font-semibold">📅 Abfuhrkalender der Stadt</h2>
			<p class="text-sm text-stone-600">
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
			<p
				class="text-sm {data.feed.error ? 'text-rose-700' : 'text-stone-500'}"
				data-testid="feed-status"
			>
				{data.feed.error
					? `Letzter Versuch ${stamp.format(data.feed.syncedAt)}: ${data.feed.error}`
					: `Zuletzt geladen ${stamp.format(data.feed.syncedAt)}`}
			</p>
		{/if}
	</section>

	<section class="space-y-4 card">
		<div>
			<h2 class="text-lg font-semibold">🔁 Fester Rhythmus</h2>
			<p class="text-sm text-stone-600">
				Ohne Kalender-Link: Abholung ab einem Tag regelmäßig, z. B. Restmüll alle 2 Wochen.
			</p>
		</div>
		{#if data.rules.length > 0}
			<ul class="divide-y divide-stone-100">
				{#each data.rules as rule (rule.id)}
					<li class="flex items-center gap-3 py-2" data-testid="waste-rule">
						<span class="text-xl" aria-hidden="true">{WASTE_TYPES[rule.type].icon}</span>
						<span class="grow">
							<span class="font-medium">{WASTE_TYPES[rule.type].label}</span>
							<span class="text-sm text-stone-500">
								· {interval(rule.intervalWeeks)} ab {shortDate.format(
									new Date(`${rule.startDate}T00:00:00Z`)
								)}
							</span>
						</span>
						<form method="POST" action="?/deleteRule" {@attach enhanced()}>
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
				</select>
			</div>
			<button class="btn-primary">Hinzufügen</button>
		</form>
	</section>
{/if}
