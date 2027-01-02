<script lang="ts">
	import { untrack } from 'svelte';
	import { CHORE_ICONS, CHORE_TEMPLATES, POINT_PRESETS } from '#lib/chores/icons.js';
	import { MAX_ROUNDS, WEEKDAYS, type Assignment, type Recurrence } from '#lib/chores/schedule.js';
	import Avatar from './Avatar.svelte';
	import { MAX_SPOT_CHECK, PROOFS } from '#lib/motivation/fairness.js';
	import {
		expandTemplate,
		listFor,
		placeholders,
		type ChoreList,
		type ChoreTemplate
	} from '#lib/chores/templates.js';

	type Initial = {
		title: string;
		icon: string;
		points: number;
		recurrence: Recurrence;
		weekdays: number[];
		assignment: Assignment;
		assigneeIds: string[];
		habit?: boolean;
		everyDays?: number | null;
		everyWeeks?: number | null;
		anchor?: string | null;
		months?: number[];
		until?: string | null;
		skipRain?: boolean;
		project?: string | null;
		proof?: 'none' | 'photo' | 'parent';
		spotCheck?: number;
		rounds?: number;
		roundsPer?: number | null;
		repeatable?: boolean;
		pointsCap?: number | null;
		urgent?: boolean;
	};

	let {
		members,
		initial,
		today = '',
		templates,
		lists = [],
		manageHref
	}: {
		members: { id: string; displayName: string; avatar: string; color: string; role: string }[];
		initial?: Initial;
		/** Vorschlag für „ab“ */
		today?: string;
		/** Vorlagen der Familie (sonst die festen) */
		templates?: ChoreTemplate[];
		/** Auswahllisten für die Platzhalter („Raum“: Küche, Bad, …) */
		lists?: ChoreList[];
		/** Link zum Bearbeiten der Vorlagen */
		manageHref?: string;
	} = $props();

	// Startwerte bewusst nur einmal übernehmen (Formular)
	const start: Initial = untrack(() => initial) ?? {
		title: '',
		icon: '🛏️',
		points: 5,
		recurrence: 'daily',
		weekdays: [1, 2, 3, 4, 5],
		assignment: 'each',
		assigneeIds: untrack(() => members)
			.filter((m) => m.role === 'child')
			.map((m) => m.id)
	};

	let title = $state(start.title);
	let icon = $state(start.icon);
	let points = $state(start.points);
	let recurrence = $state<Recurrence>(start.recurrence);
	let assignment = $state<Assignment>(start.assignment);
	let habit = $state(start.habit ?? false);
	let proof = $state(start.proof ?? 'none');
	let roundsMode = $state<'fixed' | 'people'>(start.roundsPer ? 'people' : 'fixed');
	let rounds = $state(start.rounds ?? 1);
	let roundsPer = $state(start.roundsPer ?? 2);
	let repeatable = $state(start.repeatable ?? false);
	const single = $derived(roundsMode === 'fixed' && rounds <= 1);
	const habitPossible = $derived(
		['daily', 'weekdays', 'weekly'].includes(recurrence) &&
			assignment === 'each' &&
			single &&
			!repeatable
	);
	const perLabel = $derived(
		{
			once: 'insgesamt',
			daily: 'am Tag',
			weekdays: 'am Tag',
			weekly: 'in der Woche',
			weeks: 'je Mal',
			interval: 'je Mal',
			monthly: 'im Monat',
			yearly: 'im Jahr'
		}[recurrence]
	);
	const needsAnchor = $derived(['interval', 'weeks', 'monthly', 'yearly'].includes(recurrence));
	const MONTHS = [
		'Jan',
		'Feb',
		'Mär',
		'Apr',
		'Mai',
		'Jun',
		'Jul',
		'Aug',
		'Sep',
		'Okt',
		'Nov',
		'Dez'
	];
	let moreOpen = $state(
		untrack(
			() =>
				!!initial &&
				(!!initial.until ||
					!!initial.skipRain ||
					!!initial.project ||
					(initial.months?.length ?? 0) > 0)
		)
	);

	const recurrences: { value: Recurrence; label: string }[] = [
		{ value: 'daily', label: 'Täglich' },
		{ value: 'weekdays', label: 'An Wochentagen' },
		{ value: 'weekly', label: 'Einmal pro Woche' },
		{ value: 'weeks', label: 'Alle N Wochen' },
		{ value: 'interval', label: 'Alle N Tage' },
		{ value: 'monthly', label: 'Monatlich' },
		{ value: 'yearly', label: 'Jährlich' },
		{ value: 'once', label: 'Einmalig' }
	];
	const assignments: { value: Assignment; label: string; hint: string }[] = [
		{ value: 'each', label: 'Jeder für sich', hint: 'Alle Ausgewählten erledigen es selbst' },
		{ value: 'rotating', label: 'Reihum', hint: 'Abwechselnd, immer einer ist dran' },
		{ value: 'anyone', label: 'Wer zuerst kommt', hint: 'Einer erledigt es für alle' },
		{ value: 'pool', label: 'Aufgaben-Pool', hint: 'Wer mag, nimmt sie sich – „Nehm ich“' }
	];

	const chip = 'chip min-h-10 px-3';

	/** Vorlage mit Platzhaltern: Auswahl je Platzhalter, einzeln oder zusammen */
	let active = $state<ChoreTemplate | null>(null);
	let picks = $state<Record<string, string[]>>({});
	let together = $state(false);
	const slots = $derived(active ? placeholders(active.title) : []);
	const expanded = $derived(active ? expandTemplate(active.title, picks, together) : []);
	const several = $derived(slots.some((n) => (picks[n]?.length ?? 0) > 1));
	const quick = $derived(
		templates ??
			CHORE_TEMPLATES.map((t) => ({ id: t.title, title: t.title, icon: t.icon, points: 5 }))
	);

	/** Vorlagen mit Auswahl immer, von den übrigen erst acht – der Rest auf Wunsch */
	const QUICK_SHOWN = 8;
	let showAll = $state(false);
	const simple = $derived(quick.filter((t) => !placeholders(t.title).length));
	const visible = $derived(
		showAll
			? quick
			: quick.filter(
					(t) =>
						placeholders(t.title).length || simple.indexOf(t) < QUICK_SHOWN || active?.id === t.id
				)
	);

	function useTemplate(t: ChoreTemplate) {
		icon = t.icon;
		points = t.points;
		if (placeholders(t.title).length) {
			active = t;
			picks = {};
			together = false;
		} else {
			active = null;
			title = t.title;
		}
	}

	function togglePick(name: string, item: string) {
		const now = picks[name] ?? [];
		picks = {
			...picks,
			[name]: now.includes(item) ? now.filter((x) => x !== item) : [...now, item]
		};
	}
</script>

{#if !initial}
	<div>
		<div class="flex items-baseline justify-between gap-2">
			<p class="label">Vorlagen</p>
			{#if manageHref}
				<a class="text-sm text-accent underline" href={manageHref}>Vorlagen & Listen bearbeiten</a>
			{/if}
		</div>
		<div class="flex flex-wrap gap-2" data-testid="chore-templates">
			{#each visible as t (t.id)}
				<button
					type="button"
					class="min-h-11 rounded-full border px-3 text-sm {active?.id === t.id
						? 'border-accent bg-accent-soft'
						: 'border-line bg-raised hover:border-line-strong'}"
					aria-pressed={active?.id === t.id}
					onclick={() => useTemplate(t)}
				>
					{t.icon}
					{t.title}
				</button>
			{/each}
			{#if simple.length > QUICK_SHOWN}
				<button
					type="button"
					class="min-h-11 rounded-full px-3 text-sm text-accent underline"
					aria-expanded={showAll}
					onclick={() => (showAll = !showAll)}
				>
					{showAll ? 'Weniger Vorlagen' : `Weitere Vorlagen (${simple.length - QUICK_SHOWN})`}
				</button>
			{/if}
		</div>
	</div>
{/if}

{#if active}
	<div
		class="space-y-3 rounded-control border border-accent/60 bg-accent-soft/40 p-3"
		data-testid="template-picker"
	>
		<div class="flex items-center justify-between gap-2">
			<p class="font-semibold">{active.icon} {active.title}</p>
			<button type="button" class="btn-ghost px-2 text-sm" onclick={() => (active = null)}>
				Ohne Vorlage
			</button>
		</div>
		<input type="hidden" name="fromTemplate" value={active.title} />
		{#each slots as name (name)}
			<fieldset>
				<legend class="label">{name} – eins oder mehrere</legend>
				{#if listFor(name, lists)?.items.length}
					<div class="flex flex-wrap gap-2">
						{#each listFor(name, lists)?.items ?? [] as item (item)}
							<label class={chip}>
								<input
									type="checkbox"
									class="sr-only"
									checked={picks[name]?.includes(item) ?? false}
									onchange={() => togglePick(name, item)}
								/>
								{item}
							</label>
						{/each}
					</div>
				{:else}
					<p class="text-sm text-muted">
						Die Liste „{name}“ ist leer – unter „Vorlagen & Listen bearbeiten“ Einträge ergänzen.
					</p>
				{/if}
			</fieldset>
		{/each}
		{#if several}
			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" bind:checked={together} />
				Als eine Aufgabe zusammen (sonst je Auswahl eine eigene)
			</label>
		{/if}
		<p class="text-sm" role="status" data-testid="template-preview">
			{#if expanded.length}
				{expanded.length === 1
					? 'Wird angelegt:'
					: `Es werden ${expanded.length} Aufgaben angelegt:`}
				<strong>{expanded.join(' · ')}</strong>
			{:else}
				Bitte oben etwas auswählen.
			{/if}
		</p>
		{#each expanded as t (t)}<input type="hidden" name="titles" value={t} />{/each}
		<input type="hidden" name="title" value={expanded[0] ?? ''} />
	</div>
{:else}
	<label class="block">
		<span class="label">Aufgabe</span>
		<input
			class="input"
			name="title"
			bind:value={title}
			maxlength="60"
			required
			autocomplete="off"
			autocapitalize="sentences"
			enterkeyhint="next"
			placeholder="z. B. Tisch decken"
		/>
	</label>
{/if}

<fieldset>
	<legend class="label">Bild (für Kinder, die noch nicht lesen)</legend>
	<div class="flex flex-wrap gap-1.5">
		{#each CHORE_ICONS as i (i)}
			<label
				class="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line text-2xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
			>
				<input type="radio" name="icon" value={i} bind:group={icon} class="sr-only" />
				{i}
			</label>
		{/each}
	</div>
</fieldset>

<fieldset>
	<legend class="label">Punkte</legend>
	<div class="flex flex-wrap items-center gap-2">
		{#each POINT_PRESETS as p (p)}
			<button
				type="button"
				class="min-h-11 rounded-full border px-3 text-sm font-semibold {points === p
					? 'border-star bg-warn-soft text-star'
					: 'border-line text-fg'}"
				aria-pressed={points === p}
				onclick={() => (points = p)}
			>
				⭐ {p}
			</button>
		{/each}
		<input
			class="input w-24"
			type="number"
			inputmode="numeric"
			name="points"
			min="0"
			max="1000"
			bind:value={points}
			aria-label="Punkte"
		/>
	</div>
</fieldset>

<fieldset>
	<legend class="label">Wie oft?</legend>
	<div class="flex flex-wrap gap-2">
		{#each recurrences as r (r.value)}
			<label class={chip}>
				<input
					type="radio"
					name="recurrence"
					value={r.value}
					bind:group={recurrence}
					class="sr-only"
				/>
				{r.label}
			</label>
		{/each}
	</div>
	{#if recurrence === 'interval' || needsAnchor}
		<div class="mt-3 flex flex-wrap items-end gap-3">
			{#if recurrence === 'weeks'}
				<label class="block">
					<span class="label">Alle … Wochen</span>
					<input
						class="input w-28"
						type="number"
						inputmode="numeric"
						name="everyWeeks"
						min="2"
						max="52"
						value={start.everyWeeks ?? 2}
						required
					/>
				</label>
			{/if}
			{#if recurrence === 'interval'}
				<label class="block">
					<span class="label">Alle … Tage</span>
					<input
						class="input w-28"
						type="number"
						inputmode="numeric"
						name="everyDays"
						min="2"
						max="365"
						value={start.everyDays ?? 14}
						required
					/>
				</label>
			{/if}
			<label class="block">
				<span class="label">
					{recurrence === 'monthly'
						? 'Ab (Tag im Monat)'
						: recurrence === 'yearly'
							? 'Jedes Jahr ab'
							: recurrence === 'weeks'
								? 'Erste Woche (ein Tag darin)'
								: 'Erstes Mal am'}
				</span>
				<input class="input" type="date" name="anchor" value={start.anchor ?? today} required />
			</label>
		</div>
		{#if recurrence === 'weeks'}
			<p class="mt-1 text-xs text-muted" data-testid="weeks-hint">
				Irgendwann in der Woche – welcher Tag, ist egal (z. B. Kaninchenstall, wenn das Wetter
				passt). Klappt es nicht, bleibt sie danach als „überfällig“ stehen, bis sie erledigt ist.
			</p>
		{:else}
			<p class="mt-1 text-xs text-muted">
				Die Aufgabe bleibt stehen, bis sie erledigt ist{recurrence === 'yearly'
					? ' (höchstens 30 Tage)'
					: recurrence === 'monthly'
						? ' – längstens bis Monatsende'
						: ''}.
			</p>
		{/if}
	{/if}
	{#if recurrence === 'weekdays'}
		<div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Wochentage">
			{#each WEEKDAYS as d (d.value)}
				<label class={chip} title={d.long}>
					<input
						type="checkbox"
						name="weekdays"
						value={d.value}
						checked={start.weekdays.includes(d.value)}
						class="sr-only"
					/>
					{d.short}
				</label>
			{/each}
		</div>
	{/if}
</fieldset>

<fieldset class="space-y-2" data-testid="chore-rounds">
	<legend class="label">Wie viele Runden {perLabel}?</legend>
	<div class="flex flex-wrap gap-2">
		<label class={chip}>
			<input type="radio" name="roundsMode" value="fixed" bind:group={roundsMode} class="sr-only" />
			Feste Anzahl
		</label>
		<label class={chip}>
			<input
				type="radio"
				name="roundsMode"
				value="people"
				bind:group={roundsMode}
				class="sr-only"
			/>
			Je nach Personenzahl
		</label>
	</div>
	{#if roundsMode === 'fixed'}
		<label class="flex items-center gap-2">
			<input
				class="input w-24"
				type="number"
				inputmode="numeric"
				name="rounds"
				min="1"
				max={MAX_ROUNDS}
				bind:value={rounds}
			/>
			<span>× {perLabel}</span>
		</label>
		<p class="text-sm text-muted">
			Zum Beispiel Spülmaschine 2× am Tag oder „Wäsche nach dem Urlaub“ mit 6 Runden auf einmal –
			jede Runde wird für sich abgehakt und gibt Punkte.
		</p>
	{:else}
		<label class="flex flex-wrap items-center gap-2">
			<span>1 Runde je</span>
			<input
				class="input w-20"
				type="number"
				inputmode="numeric"
				name="roundsPer"
				min="1"
				max="20"
				bind:value={roundsPer}
				aria-label="Personen je Runde"
			/>
			<span>Personen {perLabel}</span>
		</label>
		<p class="text-sm text-muted">
			Gezählt werden alle Mitglieder und Gäste, ohne wer an dem Tag als abwesend eingetragen ist:
			bei 5 Personen und „je 2“ sind es 3 Runden.
		</p>
	{/if}
	<label class="flex items-start gap-2">
		<input
			type="checkbox"
			name="urgent"
			checked={start.urgent ?? false}
			class="mt-1 size-5 accent-accent"
		/>
		<span>
			<span class="font-semibold">❗ Dringend</span>
			<span class="block text-sm text-muted">
				Steht ganz oben und hervorgehoben. Morgens kommt sie als Erinnerung aufs Handy, und
				nachmittags nochmal, falls sie dann noch offen ist (Uhrzeiten unter Morgen).
			</span>
		</span>
	</label>
	<label class="flex items-start gap-2">
		<input
			type="checkbox"
			name="repeatable"
			bind:checked={repeatable}
			class="mt-1 size-5 accent-accent"
		/>
		<span>
			<span class="font-semibold">Auch öfter abhaken</span>
			<span class="block text-sm text-muted">
				Nach dem Ziel zählt jedes weitere Abhaken mit – etwa 5 Waschmaschinen an einem Tag. Die
				Aufgabe steht dann bei „Erledigt“, lässt sich dort aber jederzeit noch einmal abhaken.
			</span>
		</span>
	</label>
	{#if repeatable}
		<label class="flex flex-wrap items-center gap-2">
			<span>Punkte höchstens für</span>
			<input
				class="input w-20"
				type="number"
				inputmode="numeric"
				name="pointsCap"
				min="0"
				max="50"
				value={start.pointsCap ?? ''}
				placeholder="∞"
				aria-label="Punkte höchstens für so viele Male"
			/>
			<span>Mal {perLabel} (leer = jedes Mal)</span>
		</label>
	{/if}
</fieldset>

<fieldset class="space-y-2">
	<legend class="label">Nachweis</legend>
	<div class="flex flex-wrap gap-2">
		{#each PROOFS as p (p.key)}
			<label class={chip} title={p.hint}>
				<input type="radio" name="proof" value={p.key} bind:group={proof} class="sr-only" />
				{p.label}
			</label>
		{/each}
	</div>
	<p class="text-sm text-muted">{PROOFS.find((p) => p.key === proof)?.hint}</p>
	{#if proof !== 'parent'}
		<label class="block w-56">
			<span class="label">Stichprobe: so oft nachsehen (%)</span>
			<input
				class="input"
				type="number"
				name="spotCheck"
				min="0"
				max={MAX_SPOT_CHECK}
				value={start.spotCheck || ''}
				placeholder="0 = nie"
			/>
		</label>
	{/if}
</fieldset>

<details class="rounded-control border border-line p-3" bind:open={moreOpen}>
	<summary class="cursor-pointer font-semibold">Saison, Zeitraum, Wetter, Projekt</summary>
	<div class="mt-3 space-y-3">
		<fieldset>
			<legend class="label">Nur in diesen Monaten (keiner = immer)</legend>
			<div class="flex flex-wrap gap-2">
				{#each MONTHS as m, i (m)}
					<label class={chip}>
						<input
							type="checkbox"
							name="months"
							value={i + 1}
							checked={start.months?.includes(i + 1)}
							class="sr-only"
						/>
						{m}
					</label>
				{/each}
			</div>
		</fieldset>
		<label class="block">
			<span class="label">Bis (optional, z. B. „Baum gießen bis 6.1.“)</span>
			<input class="input w-auto" type="date" name="until" value={start.until ?? ''} />
		</label>
		<label class="flex items-start gap-3">
			<input
				type="checkbox"
				name="skipRain"
				class="mt-1 size-5 accent-accent"
				checked={start.skipRain ?? false}
			/>
			<span>
				<span class="block font-semibold">🌧️ Nicht bei Regen oder Sturm</span>
				<span class="block text-sm text-muted">
					Tägliche Aufgaben fallen an Regen- oder Sturmtagen aus (z. B. Blumen gießen). Mit
					Spielraum („diese Woche“, „alle N Wochen“) zeigt FamHub stattdessen, an welchem Tag das
					Wetter besser wird.
				</span>
			</span>
		</label>
		<label class="block">
			<span class="label">Projekt (optional, z. B. „Frühjahrsputz“)</span>
			<input
				class="input"
				name="project"
				maxlength="40"
				value={start.project ?? ''}
				autocomplete="off"
			/>
		</label>
	</div>
</details>

<fieldset>
	<legend class="label">Wer?</legend>
	<div class="flex flex-wrap gap-2">
		{#each members as m (m.id)}
			<label
				class="flex cursor-pointer items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
			>
				<input
					type="checkbox"
					name="assigneeIds"
					value={m.id}
					checked={start.assigneeIds.includes(m.id)}
					class="sr-only"
				/>
				<Avatar member={m} size="sm" />
				<span class="text-sm">{m.displayName}</span>
			</label>
		{/each}
	</div>
	<div class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
		{#each assignments as a (a.value)}
			<label
				class="cursor-pointer rounded-control border border-line p-3 focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
			>
				<input
					type="radio"
					name="assignment"
					value={a.value}
					bind:group={assignment}
					class="sr-only"
				/>
				<span class="block text-sm font-semibold">{a.label}</span>
				<span class="block text-xs text-muted">{a.hint}</span>
			</label>
		{/each}
	</div>
	{#if assignment === 'anyone'}
		<p class="mt-2 text-xs text-muted">
			Gemeint sind die Ausgewählten (niemand ausgewählt = alle) – abhaken darf aber jeder.
		</p>
	{:else if assignment === 'pool'}
		<p class="mt-2 text-xs text-muted">
			Im Pool ist niemand eingeteilt: Wer Zeit hat, tippt „Nehm ich“ – dann wissen alle, wer es
			macht. Die Auswahl oben zählt hier nicht.
		</p>
	{/if}
</fieldset>

{#if habitPossible}
	<label class="flex items-start gap-3 rounded-control border border-line p-3 focus-within-ring">
		<input
			type="checkbox"
			name="habit"
			class="mt-1 size-5 accent-accent"
			bind:checked={habit}
			data-testid="chore-habit"
		/>
		<span>
			<span class="block font-semibold">🌱 Gewohnheit – wächst im Garten</span>
			<span class="block text-sm text-muted">
				Jeder geschaffte Tag lässt eine Pflanze wachsen. Klappt es etwa sechs Wochen, blüht sie:
				Dann ist es Gewohnheit und gibt keine Punkte mehr.
			</span>
		</span>
	</label>
{/if}
