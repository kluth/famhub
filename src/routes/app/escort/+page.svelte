<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { enhanced } from '#lib/forms.js';
	import { WEEKDAYS } from '#lib/chores/schedule.js';
	import {
		ABSENCE_REASONS,
		ADULT_REASONS,
		ESCORT_ICONS,
		ESCORT_KINDS,
		ESCORT_LABELS,
		shortDay,
		type AbsenceReason,
		type EscortEntry,
		type EscortKind
	} from '#lib/escort.js';
	import { addDays } from '#lib/chores/schedule.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	/** Gäste dürfen übernehmen, aber nicht planen */
	const isGuest = $derived(data.member?.role === 'guest');
	const children = $derived(data.people.filter((p) => p.role === 'child'));
	const adults = $derived(data.people.filter((p) => p.role === 'parent'));
	/** Wer fällt aus? Kinder zuerst; bei Erwachsenen gibt es Notiz und Vertretung (P16) */
	let absentWho = $state('');
	const absentAdult = $derived(adults.some((a) => a.id === absentWho));
	const reasons = $derived(
		Object.entries(ABSENCE_REASONS).filter(
			([value]) => !absentAdult || (ADULT_REASONS as readonly string[]).includes(value)
		)
	);
	const shown = $derived(
		data.days.filter((d) => d.entries.length > 0 || d.off || d.absent.length > 0)
	);
	const gaps = $derived(
		data.days.reduce((n, d) => n + d.entries.filter((e) => e.status === 'open').length, 0)
	);

	/** Die erste Woche sofort, der Rest auf Wunsch (lange Liste am Handy) */
	const FIRST = 7;
	const soon = $derived(shown.slice(0, FIRST));
	const later = $derived(shown.slice(FIRST));
	const laterGaps = $derived(
		later.reduce((n, d) => n + d.entries.filter((e) => e.status === 'open').length, 0)
	);
	const nothingPlanned = $derived(
		data.plan.length === 0 && !data.days.some((d) => d.entries.length)
	);

	/** Rückmeldung erscheint am Eintrag oder Plan, der abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};
	const yesterday = $derived(addDays(data.today, -1));
	const short = (day: string) => shortDay(day);
	const keyOf = (e: EscortEntry) => `${e.day}-${e.memberId}-${e.kind}`;

	type Person = (typeof data.people)[number];

	function sickLine(sick: NonNullable<typeof data.sick>, childId: string, name: string) {
		const row = sick.days.find((d) => d.childId === childId);
		const parts = Object.entries(row?.byCaregiver ?? {}).map(
			([pid, n]) => `${person(pid)?.displayName}: ${n} von ${sick.limit}`
		);
		return `${name}: ${row?.total ?? 0} Tage krank${parts.length ? ` · ${parts.join(' · ')}` : ''}`;
	}

	function person(id: string | null): Person | null {
		return id ? (data.people.find((p) => p.id === id) ?? null) : null;
	}

	/** Wochenplan auch für Erwachsene und Gäste (Oma zum Arzt, P16) */
	let extraPlanId = $state('');
	const planPeople = $derived(
		data.people.filter(
			(p) =>
				p.role === 'child' || p.id === extraPlanId || data.plan.some((r) => r.memberId === p.id)
		)
	);
	const morePlanPeople = $derived(data.people.filter((p) => !planPeople.includes(p)));
	const driversText = $derived(data.drivers.join('\n'));
	const EXT = 'ext:';

	const homeAt = (e: EscortEntry) =>
		data.homes.find((h) => h.memberId === e.memberId && h.kind === e.kind)?.at ?? null;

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

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Bringen & Abholen</h1>
<p class="text-sm text-muted">
	Kannst du einmal nicht, tippe auf „Ich kann nicht“ – die anderen Eltern bekommen eine Mitteilung
	und übernehmen mit einem Tipp. Fehlt am Abend für morgen noch jemand, erinnert FamHub alle Eltern.
	Wer in den Ferien aufpasst, steht im <a class="underline" href="/app/care">
		Ferienbetreuungsplan
	</a>.
</p>

{#if at === null}{@render feedback()}{/if}

{#if children.length === 0}
	<div class="space-y-3 card">
		<p class="font-semibold">Noch keine Kinder in der Familie.</p>
		<p class="hint text-sm text-muted">Wer bringt und abholt, plant ihr für jedes Kind einzeln.</p>
		{#if isParent}<a class="btn-primary" href="/app/members">Kind anlegen</a>{/if}
	</div>
{:else if nothingPlanned}
	<div class="space-y-3 card" data-testid="escort-empty">
		<p class="font-semibold">Noch kein Wochenplan.</p>
		<p class="hint text-sm text-muted">
			Tragt einmal ein, wer an welchem Wochentag bringt und abholt. Danach seht ihr hier die
			nächsten zwei Wochen, mit Ferien und Feiertagen.
		</p>
		{#if isParent}<a class="btn-primary" href="#plan-heading">Wochenplan eintragen</a>{/if}
	</div>
{:else}
	{#if gaps > 0}
		<p class="alert-error" data-testid="escort-gaps">
			{gaps === 1 ? 'Einmal fehlt' : `${gaps}-mal fehlt`} noch jemand in den nächsten zwei Wochen.
		</p>
	{/if}

	<section class="space-y-3" aria-label="Die nächsten zwei Wochen">
		{#each soon as day (day.day)}
			{@render dayCard(day)}
		{/each}
		{#if later.length}
			<details class="space-y-3" open={laterGaps > 0}>
				<summary
					class="flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-line px-4 text-sm font-semibold text-accent"
				>
					Weitere {later.length} Tage{laterGaps ? ` · ${laterGaps}-mal fehlt jemand` : ''}
				</summary>
				<div class="mt-3 space-y-3">
					{#each later as day (day.day)}
						{@render dayCard(day)}
					{/each}
				</div>
			</details>
		{/if}
	</section>
{/if}

{#if children.length}
	{#if isParent}
		<section class="space-y-3 card" aria-labelledby="absence-heading" data-testid="escort-absences">
			<h2 id="absence-heading" class="text-lg font-bold">Fällt aus</h2>
			<p class="text-sm text-muted">
				Krank, Urlaub, Kita oder Schule zu: In der Zeit muss niemand bringen oder abholen, es gibt
				keine Warnung, keine Punkte und keinen Morgenplan. Schon vergebene Punkte für gestern und
				heute werden zurückgebucht. Fällt ein Erwachsener aus, wird sein Bringen und Abholen offen
				oder geht an die Vertretung – die bekommt dann auch seine Mitteilungen mit.
			</p>
			{#if data.absences.length}
				<ul class="divide-y divide-line">
					{#each data.absences as a (a.id)}
						<li class="flex items-center gap-3 py-2" data-testid="absence">
							<span class="min-w-0 grow">
								<span class="font-semibold">{person(a.memberId)?.displayName}</span>
								{ABSENCE_REASONS[a.reason as AbsenceReason]?.icon ?? '🏠'}
								{ABSENCE_REASONS[a.reason as AbsenceReason]?.label ?? 'frei'}{a.note
									? ` (${a.note})`
									: ''} ·
								{a.fromDay === a.toDay
									? short(a.fromDay)
									: `${short(a.fromDay)} – ${short(a.toDay)}`}
							</span>
							<form method="POST" action="?/removeAbsence" {@attach enhanced(from('absence'))}>
								<input type="hidden" name="id" value={a.id} />
								<button
									class="btn-secondary px-3"
									aria-label="{person(a.memberId)?.displayName}: Ausfall löschen"
								>
									Löschen
								</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			<form
				method="POST"
				action="?/absence"
				class="grid gap-3 sm:grid-cols-2"
				{@attach enhanced(from('absence'))}
			>
				<div>
					<label class="label" for="absence-child">Wer fällt aus?</label>
					<select class="input" id="absence-child" name="memberId" bind:value={absentWho}>
						<optgroup label="Kinder">
							{#each children as c (c.id)}<option value={c.id}>{c.displayName}</option>{/each}
						</optgroup>
						<optgroup label="Erwachsene">
							{#each adults as c (c.id)}<option value={c.id}>{c.displayName}</option>{/each}
						</optgroup>
					</select>
				</div>
				<div>
					<label class="label" for="absence-reason">Grund</label>
					<select class="input" id="absence-reason" name="reason">
						{#each reasons as [value, r] (value)}
							<option {value}>{r.icon} {r.label}</option>
						{/each}
					</select>
				</div>
				{#if absentAdult}
					<div>
						<label class="label" for="absence-note">Notiz (optional, z. B. „Dienstreise“)</label>
						<input class="input" id="absence-note" name="note" maxlength="60" />
					</div>
					<div>
						<label class="label" for="absence-standin">Wer übernimmt Bringen und Abholen?</label>
						<select class="input" id="absence-standin" name="standInId">
							<option value="">noch offen – andere fragen</option>
							{#each data.people.filter((p) => p.role !== 'child' && p.id !== absentWho) as p (p.id)}
								<option value={p.id}>{p.displayName}</option>
							{/each}
						</select>
						{#if at === 'absence'}<FieldError {form} name="standInId" />{/if}
					</div>
				{/if}
				<div>
					<label class="label" for="absence-from">Von</label>
					<input
						class="input"
						id="absence-from"
						name="from"
						type="date"
						min={yesterday}
						value={data.today}
						required
					/>
					{#if at === 'absence'}<FieldError {form} name="from" />{/if}
				</div>
				<div>
					<label class="label" for="absence-to">Bis (leer: nur ein Tag)</label>
					<input class="input" id="absence-to" name="to" type="date" min={yesterday} />
					{#if at === 'absence'}<FieldError {form} name="to" />{/if}
				</div>
				<div class="sm:col-span-2">
					<button class="btn-primary w-full sm:w-auto">Eintragen</button>
				</div>
			</form>
			{#if at === 'absence'}{@render feedback(['from', 'to'])}{/if}
		</section>

		{#if data.sick}
			{@render sickHelp(data.sick)}
		{/if}

		<section class="space-y-3 card" aria-labelledby="ride-heading" data-testid="escort-ride">
			<h2 id="ride-heading" class="text-lg font-bold">Fahrdienst</h2>
			<p class="text-sm text-muted">
				Eine einzelne Fahrt für jede Person – Oma zum Arzt, Papa nach der OP abholen. Ohne Fahrer
				fragt FamHub die anderen Eltern.
			</p>
			<form
				method="POST"
				action="?/ride"
				class="grid gap-3 sm:grid-cols-2"
				{@attach enhanced(from('ride'))}
			>
				<div>
					<label class="label" for="ride-who">Wer wird gefahren?</label>
					<select class="input" id="ride-who" name="memberId" required>
						<option value="">Bitte wählen</option>
						{#each data.people as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
					</select>
					{#if at === 'ride'}<FieldError {form} name="memberId" />{/if}
				</div>
				<div>
					<label class="label" for="ride-note">Wohin?</label>
					<input class="input" id="ride-note" name="note" maxlength="60" placeholder="Arzt" />
				</div>
				<div>
					<label class="label" for="ride-day">Tag</label>
					<input class="input" id="ride-day" name="day" type="date" min={data.today} required />
					{#if at === 'ride'}<FieldError {form} name="day" />{/if}
				</div>
				<div class="grid grid-cols-2 gap-2">
					<div>
						<label class="label" for="ride-kind">Fahrt</label>
						<select class="input" id="ride-kind" name="kind">
							<option value="bring">Hinbringen</option>
							<option value="pick">Abholen</option>
						</select>
					</div>
					<div>
						<label class="label" for="ride-time">Uhrzeit</label>
						<input class="input" id="ride-time" name="time" type="time" />
					</div>
				</div>
				<div class="sm:col-span-2">
					<label class="label" for="ride-escort">Wer fährt?</label>
					<select class="input" id="ride-escort" name="escort">
						<option value="">Noch offen – Eltern fragen</option>
						{#each data.people as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
						{#each data.drivers as name (name)}<option value="{EXT}{name}">🚗 {name}</option>{/each}
					</select>
				</div>
				<div class="sm:col-span-2">
					<button class="btn-primary w-full sm:w-auto">Fahrt eintragen</button>
				</div>
			</form>
			{#if at === 'ride'}{@render feedback(['memberId', 'day'])}{/if}
		</section>

		<section class="space-y-3" aria-labelledby="plan-heading">
			<h2 id="plan-heading" class="text-lg font-bold">Wochenplan</h2>
			{#each planPeople as child (child.id)}
				<details
					class="card"
					data-testid="escort-plan-{child.displayName}"
					open={child.id === extraPlanId}
				>
					<summary class="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
						<Avatar member={child} size="sm" />
						<span class="grow">{child.displayName}</span>
						<span class="text-sm font-normal text-muted">
							{data.plan.some((p) => p.memberId === child.id) ? 'Ändern' : 'Noch leer'}
						</span>
					</summary>
					<form
						method="POST"
						action="?/plan"
						class="mt-3 space-y-2"
						{@attach enhanced(from(`plan-${child.id}`, false))}
					>
						<input type="hidden" name="memberId" value={child.id} />
						{#each WEEKDAYS as d (d.value)}
							<fieldset class="rounded-control border border-line p-2">
								<legend class="px-1 text-sm font-semibold">{d.long}</legend>
								<div class="grid gap-2 sm:grid-cols-2">
									{#each ESCORT_KINDS as kind (kind)}
										<div class="flex flex-wrap items-center gap-2">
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
												{#each data.drivers as name (name)}
													<option
														value="{EXT}{name}"
														selected={planned(child.id, d.value, kind)?.driver === name}
													>
														🚗 {name}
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
											<select
												class="input w-full text-sm"
												name="{kind}Alt{d.value}"
												aria-label="{d.long}: {ESCORT_LABELS[kind]} in B-Wochen"
											>
												<option value="">↔ jede Woche gleich</option>
												{#each data.people as p (p.id)}
													<option
														value={p.id}
														selected={planned(child.id, d.value, kind)?.altEscortId === p.id}
													>
														B-Wochen: {p.displayName}
													</option>
												{/each}
												{#each data.drivers as name (name)}
													<option
														value="{EXT}{name}"
														selected={planned(child.id, d.value, kind)?.altDriver === name}
													>
														B-Wochen: 🚗 {name}
													</option>
												{/each}
											</select>
										</div>
									{/each}
								</div>
							</fieldset>
						{/each}
						<p class="text-sm text-muted">
							🚸 Bringen · 🏠 Abholen. „—“ heißt: an dem Tag muss niemand. Fahrgemeinschaft im
							Wechsel: oben fährt in A-Wochen, „B-Wochen“ in jeder zweiten Woche. Diese Woche ist
							eine
							<strong data-testid="week-letter">{data.weekLetter}-Woche</strong>.
						</p>
						<button class="btn-primary w-full sm:w-auto">Speichern</button>
					</form>
				</details>
				{#if at === `plan-${child.id}`}{@render feedback()}{/if}
			{/each}
			{#if morePlanPeople.length}
				<div class="card">
					<label class="label" for="plan-more">Wochenplan für weitere Person</label>
					<select class="input" id="plan-more" bind:value={extraPlanId}>
						<option value="">Person wählen …</option>
						{#each morePlanPeople as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
					</select>
					<p class="hint mt-1 text-sm text-muted">
						Zum Beispiel Oma jeden Dienstag zur Physiotherapie.
					</p>
				</div>
			{/if}
			<form
				method="POST"
				action="?/drivers"
				class="space-y-2 card"
				data-testid="escort-drivers"
				{@attach enhanced(from('drivers', false))}
			>
				<label class="label" for="escort-drivers">Fahrer ohne Konto (eine Zeile je Fahrer)</label>
				<textarea
					class="input min-h-24"
					id="escort-drivers"
					name="drivers"
					placeholder="Familie Kaya (Fahrgemeinschaft)"
					value={driversText}></textarea>
				<p class="text-sm text-muted">
					Fahrgemeinschaft, Nachbarn, Opa ohne Handy: Sie stehen dann im Wochenplan und bei „Jemand
					anderes“ zur Auswahl – mit 🚗 davor. Punkte gibt es nur für Familienmitglieder.
				</p>
				<button class="btn-secondary">Speichern</button>
			</form>
			{#if at === 'drivers'}{@render feedback()}{/if}
			<form
				method="POST"
				action="?/points"
				class="flex flex-wrap items-end gap-3 card"
				data-testid="escort-points"
				{@attach enhanced(from('points', false))}
			>
				<div>
					<label class="label" for="escort-points">Punkte fürs Bringen und Abholen</label>
					<input
						class="input w-32"
						id="escort-points"
						name="escortPoints"
						type="number"
						inputmode="numeric"
						min="0"
						max="100"
						value={data.escortPoints}
					/>
				</div>
				<button class="btn-secondary">Speichern</button>
				<p class="hint w-full text-sm text-muted">
					Wer bringt oder abholt, bekommt die Punkte, sobald die Uhrzeit vorbei ist (ohne Uhrzeit:
					Bringen ab 12 Uhr, Abholen ab 18 Uhr). Wer übernimmt, bekommt sie statt der geplanten
					Person. 0 = keine Punkte.
				</p>
			</form>
			{#if at === 'points'}{@render feedback()}{/if}
		</section>
	{/if}
{/if}

{#snippet entryRow(entry: EscortEntry)}
	{@render entryContent(entry, person(entry.memberId), person(entry.escortId))}
{/snippet}

{#snippet entryContent(entry: EscortEntry, child: Person | null, escort: Person | null)}
	<li
		class="grid grid-cols-[1.75rem_1fr_auto] items-center gap-x-3 py-2"
		data-testid="escort-entry"
	>
		<span class="text-xl" aria-hidden="true">{ESCORT_ICONS[entry.kind]}</span>
		<span class="min-w-0">
			<span class="block font-semibold">
				{child?.displayName}
				{entry.kind === 'bring' ? 'bringen' : 'abholen'}{entry.time
					? ` · ${entry.time}`
					: ''}{entry.note ? ` · ${entry.note}` : ''}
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
					{escort?.displayName ?? (entry.driver ? `🚗 ${entry.driver}` : '?')}{entry.status ===
					'taken'
						? ` ${STATUS.taken}`
						: ''}
				{/if}
			</span>
		</span>
		{#if isParent || isGuest}
			<form
				method="POST"
				action="?/change"
				class="flex flex-col items-end gap-2"
				{@attach enhanced(from(keyOf(entry)))}
			>
				<input type="hidden" name="memberId" value={entry.memberId} />
				<input type="hidden" name="day" value={entry.day} />
				<input type="hidden" name="kind" value={entry.kind} />
				{#if entry.status === 'open' || entry.status === 'off' || (entry.escortId && entry.escortId !== data.me) || entry.driver}
					<button
						class="{entry.status === 'open' ? 'btn-primary' : 'btn-secondary'} px-3"
						name="action"
						value="take"
					>
						🙋 Ich übernehme
					</button>
				{/if}
				{#if entry.escortId === data.me && isParent}
					<button class="btn-secondary px-3" name="action" value="cant">Ich kann nicht</button>
				{/if}
			</form>
		{/if}
		{#if (isParent || isGuest) && entry.day === data.today && entry.status !== 'open' && entry.status !== 'off' && (entry.kind === 'pick' || person(entry.memberId)?.role !== 'child')}
			<div class="col-span-2 col-start-2" data-testid="escort-home">
				{#if homeAt(entry)}
					<p class="text-sm font-semibold text-success">✓ Wieder zu Hause · {homeAt(entry)}</p>
				{:else}
					<form method="POST" action="?/home" {@attach enhanced(from(keyOf(entry)))}>
						<input type="hidden" name="memberId" value={entry.memberId} />
						<input type="hidden" name="kind" value={entry.kind} />
						<button class="btn-ghost px-3 text-sm">🏠 Wieder zu Hause</button>
					</form>
				{/if}
			</div>
		{/if}
		{#if isParent}
			<details class="col-span-2 col-start-2">
				<summary
					class="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent"
				>
					Mehr
				</summary>
				<form
					method="POST"
					action="?/change"
					class="mt-1 mb-2 flex flex-wrap items-end gap-2"
					{@attach enhanced(from(keyOf(entry)))}
				>
					<input type="hidden" name="memberId" value={entry.memberId} />
					<input type="hidden" name="day" value={entry.day} />
					<input type="hidden" name="kind" value={entry.kind} />
					<label class="min-w-0 grow text-sm">
						<span class="mb-0.5 block text-muted">Jemand anderes</span>
						<select class="input" name="escortId">
							{#each data.people as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
							{#each data.drivers as name (name)}<option value="{EXT}{name}">
									🚗 {name}
								</option>{/each}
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
		{#if isParent || isGuest}
			{#if at === keyOf(entry)}<div class="col-span-2 col-start-2 pb-1">
					{@render feedback()}
				</div>{/if}
		{/if}
	</li>
{/snippet}

{#snippet dayCard(day: (typeof data.days)[number])}
	<section
		class="card {day.day === data.today ? 'border-accent/50' : ''}"
		aria-label={dayLabel(day.day)}
		data-testid="escort-day"
	>
		<h2 class="mb-1 eyebrow {day.day === data.today ? 'text-accent' : ''}">
			{dayLabel(day.day)}
			{#if day.off}<span class="ml-1 normal-case">· 🏖️ {day.off}</span>{/if}
		</h2>
		{#if day.absent.length}
			<p class="text-sm text-muted" data-testid="escort-absent">
				{day.absent.map((a) => `${person(a.memberId)?.displayName ?? '?'}: ${a.label}`).join(' · ')}
			</p>
		{/if}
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
{/snippet}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}

{#snippet sickHelp(sick: NonNullable<typeof data.sick>)}
	<section id="krank" class="space-y-4 card" aria-labelledby="sick-heading" data-testid="sick-help">
		<h2 id="sick-heading" class="text-lg font-bold">🤒 Krank</h2>
		{#each sick.current as s (s.absenceId)}
			<div class="space-y-3 rounded-control p-3 ring-1 ring-line" data-testid="sick-current">
				<p class="font-semibold">
					{person(s.memberId)?.displayName} ·
					{s.fromDay === s.toDay ? short(s.fromDay) : `${short(s.fromDay)} – ${short(s.toDay)}`}
				</p>
				{#each s.vulnerable as line (line)}
					<p class="alert-warn text-sm" data-testid="vulnerable">⚠️ {line}</p>
				{/each}
				{#if s.stayHome}
					<p class="text-sm" data-testid="stay-home">
						<strong>Wer bleibt zu Hause?</strong> Vorschlag: {s.stayHome.pick.name}. {s.stayHome
							.why}
					</p>
				{/if}
				<form
					method="POST"
					action="?/caregiver"
					class="flex flex-wrap items-end gap-2"
					{@attach enhanced(from('caregiver-' + s.absenceId, false))}
				>
					<input type="hidden" name="id" value={s.absenceId} />
					<div>
						<label class="label" for="care-{s.absenceId}">Zu Hause bleibt</label>
						<select class="input" id="care-{s.absenceId}" name="caregiverId">
							<option value="" selected={!s.caregiverId}>– noch offen –</option>
							{#each data.people.filter((p) => p.role === 'parent') as p (p.id)}
								<option value={p.id} selected={s.caregiverId === p.id}>{p.displayName}</option>
							{/each}
						</select>
					</div>
					<button class="btn-secondary">Vermerken</button>
				</form>
				{#if at === 'caregiver-' + s.absenceId}{@render feedback()}{/if}
				<div class="space-y-2">
					<p class="text-sm font-semibold">Krankmeldung</p>
					{#if s.contacts.length}
						<ul class="space-y-1 text-sm">
							{#each s.contacts as c (c.id)}
								<li class="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="sick-contact">
									<span class="font-semibold">{c.name}</span>
									<span class="text-muted">{c.label}</span>
									{#if c.phone}<a class="text-accent underline" href="tel:{c.phone}">
											{c.phone}
										</a>{/if}
									{#if c.email}
										<a
											class="text-accent underline"
											href="mailto:{c.email}?subject={encodeURIComponent(
												s.today.subject
											)}&body={encodeURIComponent(s.today.body)}"
											data-testid="sick-mail"
										>
											E-Mail schreiben
										</a>
									{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<p class="text-sm text-muted">
							Noch keine Kontakte für {person(s.memberId)?.displayName} – unten eintragen (Schule, Kita,
							Hort, Verein), dann gibt es hier Anrufen und E-Mail mit fertigem Text.
						</p>
					{/if}
					<details>
						<summary class="cursor-pointer text-sm font-semibold text-accent">Text ansehen</summary>
						<textarea class="mt-2 input h-32 text-sm" readonly aria-label="Krankmeldung"
							>{s.today.body}</textarea
						>
					</details>
					<details>
						<summary class="cursor-pointer text-sm font-semibold text-accent">
							Entschuldigung für danach
						</summary>
						<textarea
							class="mt-2 input h-36 text-sm"
							readonly
							aria-label="Entschuldigung"
							data-testid="sick-excuse">{s.excuse.body}</textarea
						>
					</details>
				</div>
			</div>
		{:else}
			<p class="text-sm text-muted">
				Wird ein Kind krank eingetragen, sagt FamHub automatisch Bringen und Abholen ab, markiert
				seine Termine als „fällt aus“ und hilft hier mit Krankmeldung und „Wer bleibt zu Hause?“.
			</p>
		{/each}

		<div class="space-y-1" data-testid="sick-days">
			<p class="text-sm font-semibold">Kinderkrankentage {sick.year}</p>
			<ul class="text-sm">
				{#each children as c (c.id)}
					<li>{sickLine(sick, c.id, c.displayName)}</li>
				{/each}
			</ul>
			<p class="hint text-xs text-muted">
				Gezählt werden Werktage, an denen jemand zu Hause blieb. Wie viele Tage euch zustehen, sagt
				eure Krankenkasse – unten einstellbar.
			</p>
		</div>

		<details class="space-y-2" data-testid="child-contacts">
			<summary class="cursor-pointer font-semibold">
				Kontakte je Kind ({sick.contacts.length})
			</summary>
			{#if sick.contacts.length}
				<ul class="divide-y divide-line">
					{#each sick.contacts as c (c.id)}
						<li class="flex items-center gap-3 py-2">
							<span class="min-w-0 grow text-sm">
								<span class="font-semibold">{c.name}</span>
								<span class="text-muted">· {c.label} · {person(c.memberId)?.displayName}</span>
								<span class="block text-muted">
									{[c.phone, c.email].filter(Boolean).join(' · ')}
								</span>
							</span>
							<form method="POST" action="?/removeContact" {@attach enhanced(from('contact'))}>
								<input type="hidden" name="id" value={c.id} />
								<button class="btn-secondary px-3" aria-label="{c.name} löschen">Löschen</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			<form
				method="POST"
				action="?/contact"
				class="grid gap-3 sm:grid-cols-2"
				{@attach enhanced(from('contact'))}
			>
				<div>
					<label class="label" for="contact-child">Kind</label>
					<select class="input" id="contact-child" name="memberId">
						{#each children as c (c.id)}<option value={c.id}>{c.displayName}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="contact-kind">Art</label>
					<select class="input" id="contact-kind" name="kind">
						{#each sick.kinds as k (k.value)}<option value={k.value}>{k.label}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="contact-name">Name</label>
					<input class="input" id="contact-name" name="name" placeholder="Grundschule am Park" />
					{#if at === 'contact'}<FieldError {form} name="name" />{/if}
				</div>
				<div>
					<label class="label" for="contact-phone">Telefon</label>
					<input class="input" id="contact-phone" name="phone" type="tel" />
					{#if at === 'contact'}<FieldError {form} name="phone" />{/if}
				</div>
				<div class="sm:col-span-2">
					<label class="label" for="contact-email">E-Mail (für die Krankmeldung)</label>
					<input class="input" id="contact-email" name="email" type="email" />
					{#if at === 'contact'}<FieldError {form} name="email" />{/if}
				</div>
				<div class="sm:col-span-2">
					<button class="btn-primary w-full sm:w-auto">Kontakt speichern</button>
				</div>
			</form>
			{#if at === 'contact'}{@render feedback(['name', 'phone', 'email'])}{/if}
		</details>

		<form
			method="POST"
			action="?/sickSettings"
			class="grid gap-3 sm:grid-cols-2"
			{@attach enhanced(from('sickSettings', false))}
			data-testid="sick-settings"
		>
			<div>
				<label class="label" for="stand-in-bonus">Bonus fürs Einspringen (Punkte)</label>
				<input
					class="input"
					id="stand-in-bonus"
					name="standInBonus"
					type="number"
					min="0"
					max="50"
					value={sick.standInBonus}
				/>
				<p class="hint mt-1 text-xs text-muted">
					Fehlt jemand bei einer Aufgabe mit Reihum, ist die/der Nächste dran und bekommt diese
					Extrapunkte.
				</p>
			</div>
			<div>
				<label class="label" for="sick-limit">Kinderkrankentage je Kind und Elternteil</label>
				<input
					class="input"
					id="sick-limit"
					name="sickDayLimit"
					type="number"
					min="0"
					max="100"
					value={sick.limit}
				/>
			</div>
			<div class="sm:col-span-2">
				<button class="btn-secondary">Speichern</button>
			</div>
		</form>
		{#if at === 'sickSettings'}{@render feedback(['standInBonus', 'sickDayLimit'])}{/if}
	</section>
{/snippet}
