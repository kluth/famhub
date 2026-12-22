<script lang="ts">
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { enhanced } from '#lib/forms.js';
	import { WEEKDAYS } from '#lib/chores/schedule.js';
	import {
		ESCORT_ICONS,
		ESCORT_KINDS,
		ESCORT_LABELS,
		type EscortEntry,
		type EscortKind
	} from '#lib/escort.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const children = $derived(data.people.filter((p) => p.role === 'child'));
	const shown = $derived(data.days.filter((d) => d.entries.length > 0 || d.off));
	const gaps = $derived(
		data.days.reduce((n, d) => n + d.entries.filter((e) => e.status === 'open').length, 0)
	);

	type Person = (typeof data.people)[number];

	function person(id: string | null): Person | null {
		return id ? (data.people.find((p) => p.id === id) ?? null) : null;
	}

	function planned(childId: string, weekday: number, kind: EscortKind) {
		return data.plan.find(
			(p) => p.memberId === childId && p.weekday === weekday && p.kind === kind
		);
	}

	const dayFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});

	function dayLabel(day: string) {
		if (day === data.today) return 'Heute';
		return dayFmt.format(new Date(`${day}T00:00:00Z`));
	}

	const STATUS = {
		planned: '',
		taken: 'übernimmt',
		open: 'Niemand!',
		off: 'fällt aus'
	} as const;
</script>

<svelte:head><title>Bringen & Abholen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Bringen & Abholen</h1>
<p class="text-sm text-muted">
	Wer bringt die Kinder, wer holt sie ab? Kannst du einmal nicht, tippe auf „Ich kann nicht“ – die
	anderen Eltern bekommen eine Mitteilung und können mit einem Tipp übernehmen. Fehlt am Abend für
	morgen noch jemand, erinnert FamHub alle Eltern.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if children.length === 0}
	<p class="card text-sm text-muted">
		Noch keine Kinder eingetragen. Unter <a class="font-semibold text-accent" href="/app/members">
			Mitglieder
		</a> anlegen.
	</p>
{:else}
	{#if gaps > 0}
		<p class="alert-error" data-testid="escort-gaps">
			{gaps === 1 ? 'Einmal fehlt' : `${gaps}-mal fehlt`} noch jemand in den nächsten zwei Wochen.
		</p>
	{/if}

	<section class="space-y-3" aria-label="Die nächsten zwei Wochen">
		{#if shown.length === 0}
			<p class="card text-sm text-muted">
				Noch nichts geplant. Unten den Wochenplan für jedes Kind eintragen.
			</p>
		{/if}
		{#each shown as day (day.day)}
			<section class="card" aria-label={dayLabel(day.day)} data-testid="escort-day">
				<h2 class="mb-2 eyebrow {day.day === data.today ? 'text-accent' : ''}">
					{dayLabel(day.day)}
					{#if day.off}<span class="ml-1 normal-case">· 🏖️ {day.off}</span>{/if}
				</h2>
				{#if day.entries.length === 0}
					<p class="text-sm text-muted">Frei – niemand muss los.</p>
				{:else}
					<ul class="divide-y divide-line">
						{#each day.entries as entry (`${entry.memberId}-${entry.kind}`)}
							{@render entryRow(entry)}
						{/each}
					</ul>
				{/if}
			</section>
		{/each}
	</section>

	{#if isParent}
		<section class="space-y-3" aria-labelledby="plan-heading">
			<h2 id="plan-heading" class="text-lg font-bold">Wochenplan</h2>
			{#each children as child (child.id)}
				<details class="card" data-testid="escort-plan-{child.displayName}">
					<summary class="flex cursor-pointer items-center gap-3 font-semibold">
						<Avatar member={child} size="sm" />
						{child.displayName}
					</summary>
					<form
						method="POST"
						action="?/plan"
						class="mt-3 space-y-2"
						{@attach enhanced(
							() =>
								({ update }) =>
									update({ reset: false })
						)}
					>
						<input type="hidden" name="memberId" value={child.id} />
						{#each WEEKDAYS as d (d.value)}
							<fieldset class="rounded-control border border-line p-2">
								<legend class="px-1 text-sm font-semibold">{d.long}</legend>
								<div class="grid gap-2 sm:grid-cols-2">
									{#each ESCORT_KINDS as kind (kind)}
										<div class="flex items-center gap-2">
											<span class="w-6 text-lg" aria-hidden="true">{ESCORT_ICONS[kind]}</span>
											<select
												class="input min-w-0 grow"
												name="{kind}{d.value}"
												aria-label="{d.long}: {ESCORT_LABELS[kind]}"
											>
												<option value="">—</option>
												{#each data.people as p (p.id)}
													<option
														value={p.id}
														selected={planned(child.id, d.value, kind)?.escortId === p.id}
													>
														{p.displayName}
													</option>
												{/each}
											</select>
											<input
												class="input w-28"
												type="time"
												name="{kind}Time{d.value}"
												aria-label="{d.long}: {ESCORT_LABELS[kind]} um"
												value={planned(child.id, d.value, kind)?.time ?? ''}
											/>
										</div>
									{/each}
								</div>
							</fieldset>
						{/each}
						<p class="text-sm text-muted">
							🚸 Bringen · 🏠 Abholen. „—“ heißt: an dem Tag muss niemand.
						</p>
						<button class="btn-primary">Speichern</button>
					</form>
				</details>
			{/each}
		</section>
	{/if}
{/if}

{#snippet entryRow(entry: EscortEntry)}
	{@render entryContent(entry, person(entry.memberId), person(entry.escortId))}
{/snippet}

{#snippet entryContent(entry: EscortEntry, child: Person | null, escort: Person | null)}
	<li class="py-2" data-testid="escort-entry">
		<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
			<span class="text-xl" aria-hidden="true">{ESCORT_ICONS[entry.kind]}</span>
			<span class="min-w-0 grow">
				<span class="block font-semibold">
					{child?.displayName}
					{entry.kind === 'bring' ? 'bringen' : 'abholen'}{entry.time ? ` · ${entry.time}` : ''}
				</span>
				<span
					class="block text-sm {entry.status === 'open'
						? 'font-semibold text-danger'
						: entry.status === 'off'
							? 'text-muted line-through'
							: 'text-muted'}"
					data-testid="escort-who"
				>
					{#if entry.status === 'open'}
						{STATUS.open}
					{:else if entry.status === 'off'}
						{STATUS.off}
					{:else}
						{escort?.displayName ?? '?'}{entry.status === 'taken' ? ` ${STATUS.taken}` : ''}
					{/if}
				</span>
			</span>
			{#if isParent}
				<form method="POST" action="?/change" class="flex flex-wrap gap-2" {@attach enhanced()}>
					<input type="hidden" name="memberId" value={entry.memberId} />
					<input type="hidden" name="day" value={entry.day} />
					<input type="hidden" name="kind" value={entry.kind} />
					{#if entry.status === 'open' || entry.status === 'off' || (entry.escortId && entry.escortId !== data.me)}
						<button class="btn-secondary" name="action" value="take">🙋 Ich übernehme</button>
					{/if}
					{#if entry.escortId === data.me}
						<button class="btn-secondary" name="action" value="cant">Ich kann nicht</button>
					{/if}
				</form>
			{/if}
		</div>
		{#if isParent}
			<details class="mt-1">
				<summary class="inline-flex min-h-11 cursor-pointer items-center text-sm text-accent">
					Mehr
				</summary>
				<form
					method="POST"
					action="?/change"
					class="mt-2 flex flex-wrap items-end gap-2"
					{@attach enhanced()}
				>
					<input type="hidden" name="memberId" value={entry.memberId} />
					<input type="hidden" name="day" value={entry.day} />
					<input type="hidden" name="kind" value={entry.kind} />
					<label class="text-sm">
						<span class="mb-0.5 block text-muted">Jemand anderes</span>
						<select class="input" name="escortId">
							{#each data.people as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
						</select>
					</label>
					<button class="btn-secondary" name="action" value="assign">Eintragen</button>
					<button class="btn-ghost" name="action" value="off">Fällt aus</button>
					{#if entry.status !== 'planned'}
						<button class="btn-ghost" name="action" value="reset">Wie geplant</button>
					{/if}
				</form>
			</details>
		{/if}
	</li>
{/snippet}
