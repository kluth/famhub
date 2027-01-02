<script lang="ts">
	import { PACK_PREP_LABELS } from '#lib/pack-prep.js';
	import { TRANSPORT_MODES } from '#lib/transport.js';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import type { SubmitFunction } from '$app/forms';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import Disclose from '#lib/components/Disclose.svelte';
	import { dropParam } from '#lib/drop-param.js';
	import { page } from '$app/state';
	import { enhanced } from '#lib/forms.js';
	import { addDays, WEEKDAYS } from '#lib/chores/schedule.js';
	import {
		DEFAULT_STEPS,
		KEYWORD_MAX,
		MAX_STEPS,
		MORNING_ICONS,
		PACK_ITEM_MAX,
		STEP_LABEL_MAX,
		newStepId,
		type MorningStep
	} from '#lib/morning.js';
	import { NOTE_ICONS, NOTE_TEXT_MAX } from '#lib/morning-notes.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');

	type Person = (typeof data.people)[number];

	/** Entwürfe der Fahrpläne je Person, bis gespeichert wird */
	let drafts = $state<Record<string, MorningStep[]>>({});
	$effect(() => {
		const next: Record<string, MorningStep[]> = {};
		for (const p of data.people) {
			next[p.id] = (data.plans.find((pl) => pl.memberId === p.id)?.steps ?? []).map((s) => ({
				...s
			}));
		}
		drafts = next;
	});

	let ruleMode = $state<'weekday' | 'keyword' | 'day'>('weekday');
	let noteMode = $state<'once' | 'weekly'>('once');
	const canNote = $derived(data.member?.role === 'parent' || data.member?.role === 'child');

	function noteWhen(note: (typeof data.notes)[number]) {
		if (note.day) return note.day === data.today ? 'Heute' : dateLabel(note.day);
		return note.weekdays.map((d) => WEEKDAYS[d - 1].short).join(', ');
	}

	function mayRemove(note: (typeof data.notes)[number]) {
		return (
			isParent ||
			(!!data.member && (note.createdBy === data.member.id || note.memberId === data.member.id))
		);
	}

	/** Rückmeldung erscheint am Formular, das abgeschickt wurde (lange Seite) */
	let at = $state<string | null>(null);
	/** Welche Fahrpläne aufgeklappt sind (nach dem Speichern bleibt der eigene offen) */
	let planOpen = $state<Record<string, boolean>>({});
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};

	type Note = (typeof data.notes)[number];
	type Rule = (typeof data.rules)[number];
	/** Fenster für neue oder zu ändernde Erinnerung / Mitnehmen-Regel */
	let noteSheet = $state(false);
	let noteEdit = $state<Note | null>(null);
	let ruleSheet = $state(false);
	let ruleEdit = $state<Rule | null>(null);

	function openNote(note: Note | null) {
		noteEdit = note;
		noteMode = note && !note.day ? 'weekly' : 'once';
		noteSheet = true;
	}
	function openRule(rule: Rule | null) {
		ruleEdit = rule;
		ruleMode = rule?.keyword ? 'keyword' : 'weekday';
		ruleSheet = true;
	}
	/** Im Fenster abgeschickt: bei Erfolg zu, die Rückmeldung steht dann an der Karte */
	const inSheet =
		(key: string, close: () => void): SubmitFunction =>
		() => {
			at = key;
			return async ({ result, update }) => {
				await update();
				if (result.type === 'success') close();
			};
		};

	// „＋“ unten rechts: ?neu=erinnerung bzw. ?neu=mitnehmen öffnet das passende Formular
	$effect(() => {
		const neu = page.url.searchParams.get('neu');
		if (neu !== 'erinnerung' && neu !== 'mitnehmen') return;
		if (neu === 'erinnerung' && canNote) openNote(null);
		if (neu === 'mitnehmen' && isParent) openRule(null);
		dropParam('neu');
	});

	/** Montag auf Di–Fr übernehmen: die häufigste Eingabe */
	function copyMonday(e: MouseEvent) {
		const el = (e.currentTarget as HTMLButtonElement).form?.elements;
		const monday = (el?.namedItem('leave1') as HTMLInputElement | null)?.value ?? '';
		for (let d = 2; d <= 5; d++) {
			const input = el?.namedItem(`leave${d}`) as HTMLInputElement | null;
			if (input) input.value = monday;
		}
	}

	const children = $derived(data.people.filter((p) => p.role === 'child'));
	const adults = $derived(data.people.filter((p) => p.role !== 'child'));

	function planOf(id: string) {
		return data.plans.find((p) => p.memberId === id) ?? null;
	}

	function todayOf(id: string) {
		return data.preview.children.find((c) => c.memberId === id) ?? null;
	}

	function nameOf(id: string | null) {
		return id ? (data.people.find((p) => p.id === id)?.displayName ?? '?') : 'Alle';
	}

	function move(id: string, index: number, by: number) {
		const steps = [...drafts[id]];
		const [step] = steps.splice(index, 1);
		steps.splice(index + by, 0, step);
		drafts[id] = steps;
	}

	function addStep(id: string) {
		drafts[id] = [...drafts[id], { id: newStepId(), icon: '⭐', label: '' }];
	}

	function useDefaults(id: string) {
		drafts[id] = DEFAULT_STEPS.map((s) => ({ ...s, id: newStepId() }));
	}

	function dateLabel(day: string) {
		return new Date(`${day}T12:00:00Z`).toLocaleDateString('de-DE', {
			weekday: 'short',
			day: 'numeric',
			month: 'numeric'
		});
	}

	/** Heute von Hand gestartete Morgenroutinen */
	const manual = $derived(data.preview.children.filter((c) => c.manual && c.leaveAt));

	function describeRule(rule: (typeof data.rules)[number]) {
		const days = rule.weekdays.map((d) => WEEKDAYS[d - 1].short).join(', ');
		const base = rule.keyword
			? `Termin oder Fach enthält „${rule.keyword}“${days ? ` (nur ${days})` : ''}`
			: days;
		const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
		const range = [
			rule.validFrom ? `ab ${dm(rule.validFrom)}` : '',
			rule.validUntil ? `bis ${dm(rule.validUntil)}` : ''
		]
			.filter(Boolean)
			.join(' ');
		return range ? `${base} · ${range}` : base;
	}
</script>

<svelte:head><title>Morgen · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Morgen</h1>
<p class="hint text-sm text-muted">
	Vor dem Losgehen zeigt das Tablet jedem Kind seinen Fahrplan in Bildern, was heute mit muss und
	wie viel Zeit noch bleibt.
</p>
<details class="hint text-sm text-muted">
	<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
		Ferien, Feiertage und frühe Termine
	</summary>
	<p>
		An Feiertagen und bei ganztägigen Terminen wie „Herbstferien“ oder „Kita zu“ ist frei. Steht ein
		Termin im Kalender, der früher losgehen verlangt (z. B. „Zahnarzt 7:30“), gilt dessen Zeit minus
		Wegzeit.
	</p>
</details>

{#if at === null}{@render feedback()}{/if}

{#if isParent && data.plans.length}
	<section class="card" aria-labelledby="morning-now" data-testid="morning-now">
		<h2 id="morning-now" class="text-lg font-bold">Jetzt starten</h2>
		<p class="hint mb-3 text-sm text-muted">
			Auch am Wochenende, in den Ferien oder nachmittags vor Sport und Ausflug: das Tablet zeigt
			Fahrplan, Mitbringliste und die verbleibende Zeit wie morgens. Die Häkchen fangen neu an.
		</p>
		{#if manual.length}
			<p class="mb-3 alert-success" role="status">
				Läuft: {manual.map((c) => `${nameOf(c.memberId)} los um ${c.leaveAt}`).join(' · ')}
			</p>
		{/if}
		<form
			method="POST"
			action="?/start"
			class="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
			{@attach enhanced(from('start'))}
		>
			<div>
				<label class="label" for="start-who">Für</label>
				<select class="input" id="start-who" name="memberId">
					<option value="">alle Kinder mit Fahrplan</option>
					{#each data.plans as plan (plan.memberId)}
						<option value={plan.memberId}>{nameOf(plan.memberId)}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="start-at">Los um (leer: in {data.settings.lead} Min.)</label>
				<input class="input" id="start-at" name="leaveAt" type="time" />
			</div>
			<button class="btn-primary">Morgenroutine starten</button>
		</form>
		{#if manual.length}
			<form method="POST" action="?/stop" class="mt-2" {@attach enhanced(from('stop'))}>
				<button class="btn-secondary">Morgenroutine beenden</button>
			</form>
		{/if}
		{#if at === 'start' || at === 'stop'}{@render feedback()}{/if}
	</section>
{/if}

<section class="card" aria-labelledby="notes-heading" data-testid="morning-notes-card">
	<div class="flex items-center justify-between gap-3">
		<h2 id="notes-heading" class="text-lg font-bold">Erinnerungen am Morgen</h2>
		{#if canNote}
			<button type="button" class="btn-primary shrink-0" onclick={() => openNote(null)}>
				<Plus class="size-4" aria-hidden="true" />Neue Erinnerung
			</button>
		{/if}
	</div>
	<p class="mb-3 text-sm text-muted">
		Erscheinen morgens groß am Tablet unter „Nicht vergessen“, in der Morgen-Ansage und
		{data.settings.notePushAt
			? `um ${data.settings.notePushAt} Uhr als Mitteilung aufs Handy`
			: 'auf Wunsch als Mitteilung aufs Handy (Uhrzeit unten)'} – für eine Person oder alle, auch ohne
		eigenen Fahrplan. Am Tablet antippen hakt sie für heute ab.
	</p>
	{#if at === 'note' && !noteSheet}{@render feedback()}{/if}
	{#if data.notes.length}
		<ul class="mb-4 divide-y divide-line">
			{#each data.notes as note (note.id)}
				<li class="flex items-center gap-3 py-2" data-testid="morning-note-row">
					<span class="text-2xl" aria-hidden="true">{note.icon}</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold break-words">{note.text}</span>
						<span class="block text-sm text-muted">
							{nameOf(note.memberId)} · {noteWhen(note)}{note.doneDay === data.today
								? ' · heute erledigt ✓'
								: ''}
						</span>
					</span>
					{#if mayRemove(note)}
						<button
							type="button"
							class="btn-ghost px-3"
							aria-label="{note.text} bearbeiten"
							onclick={() => openNote(note)}
						>
							<Pencil class="size-4" aria-hidden="true" />
						</button>
						<form method="POST" action="?/removeNote" {@attach enhanced(from('note'))}>
							<input type="hidden" name="id" value={note.id} />
							<button class="btn-secondary" aria-label="{note.text} löschen">
								<X class="size-4" aria-hidden="true" />
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mb-3 text-sm text-muted" data-testid="notes-empty">
			Noch keine. Zum Beispiel: „Arzt anrufen“ für Mama morgen, „Bio-Tonne raus“ jeden Dienstag.
			Oder am Tablet sagen: „Erinnere mich morgen früh an den Zahnarzttermin“.
		</p>
	{/if}

	<Sheet
		bind:open={noteSheet}
		title={noteEdit ? 'Erinnerung ändern' : 'Neue Erinnerung'}
		testid="note-sheet"
	>
		<form
			method="POST"
			action={noteEdit ? '?/updateNote' : '?/addNote'}
			class="space-y-3"
			{@attach enhanced(inSheet('note', () => (noteSheet = false)))}
		>
			{#if noteEdit}<input type="hidden" name="id" value={noteEdit.id} />{/if}
			<div class="grid grid-cols-[auto_1fr] gap-2">
				<div>
					<label class="label" for="note-icon">Symbol</label>
					<select class="input text-xl" id="note-icon" name="icon">
						{#each NOTE_ICONS as icon (icon)}<option
								value={icon}
								selected={icon === noteEdit?.icon}
							>
								{icon}
							</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="note-text">Woran erinnern?</label>
					<input
						class="input"
						id="note-text"
						name="text"
						maxlength={NOTE_TEXT_MAX}
						placeholder="Arzt anrufen"
						value={noteEdit?.text ?? ''}
						enterkeyhint="done"
						required
					/>
				</div>
			</div>
			{#if isParent}
				<div>
					<label class="label" for="note-member">Erinnerung für</label>
					<select class="input" id="note-member" name="memberId">
						<option value="">Alle</option>
						{#each data.people as p (p.id)}<option
								value={p.id}
								selected={p.id === noteEdit?.memberId}
							>
								{p.displayName}
							</option>{/each}
					</select>
				</div>
			{/if}
			<div>
				<p class="label" id="note-when">Wann?</p>
				<div class="flex flex-wrap gap-2" role="group" aria-labelledby="note-when">
					<button
						type="button"
						class="chip px-3"
						aria-pressed={noteMode === 'once'}
						onclick={() => (noteMode = 'once')}
					>
						An einem Tag
					</button>
					<button
						type="button"
						class="chip px-3"
						aria-pressed={noteMode === 'weekly'}
						onclick={() => (noteMode = 'weekly')}
					>
						Jede Woche
					</button>
				</div>
			</div>
			<input type="hidden" name="mode" value={noteMode} />
			{#if noteMode === 'once'}
				<div>
					<label class="label" for="note-day">Am Morgen vom</label>
					<input
						class="input w-48"
						id="note-day"
						name="day"
						type="date"
						min={data.today}
						value={noteEdit?.day ?? addDays(data.today, 1)}
						required
					/>
				</div>
			{:else}
				<div class="flex flex-wrap gap-2" role="group" aria-label="Wochentage der Erinnerung">
					{#each WEEKDAYS as d (d.value)}
						<label class="chip px-3" title={d.long}>
							<input
								type="checkbox"
								name="weekday"
								value={d.value}
								class="sr-only"
								checked={noteEdit?.weekdays.includes(d.value)}
							/>
							{d.short}
						</label>
					{/each}
				</div>
			{/if}
			{#if at === 'note'}{@render feedback()}{/if}
			<button class="btn-primary">
				{#if !noteEdit}<Plus class="size-4" aria-hidden="true" />{/if}Erinnerung speichern
			</button>
		</form>
	</Sheet>
</section>

{#if !children.length}
	<div class="space-y-3 card">
		<p class="font-semibold">Noch keine Kinder in der Familie.</p>
		<p class="hint text-sm text-muted">
			Den Morgen-Fahrplan gibt es für jedes Kind einzeln. Legt zuerst die Kinder an.
		</p>
		{#if isParent}<a class="btn-primary" href="/app/members">Kind anlegen</a>{/if}
	</div>
{/if}

{#each children as person (person.id)}
	{@render planCard(person)}
{/each}

<section class="card" aria-labelledby="pack-heading">
	<div class="flex items-center justify-between gap-3">
		<h2 id="pack-heading" class="text-lg font-bold">Mitnehmen</h2>
		{#if isParent}
			<button type="button" class="btn-primary shrink-0" onclick={() => openRule(null)}>
				<Plus class="size-4" aria-hidden="true" />Neuer Eintrag
			</button>
		{/if}
	</div>
	<p class="hint mb-3 text-sm text-muted">
		Was an bestimmten Tagen mit muss – oder immer dann, wenn ein Termin des Kindes ein Stichwort
		enthält („Schwimmen“ → Badesachen).
	</p>
	{#if at === 'pack' && !ruleSheet}{@render feedback()}{/if}
	{#if data.items.length}
		<h3 class="mb-1 eyebrow">Nur an einem Tag</h3>
		<ul class="mb-4 divide-y divide-line">
			{#each data.items as item (item.id)}
				<li class="flex items-center gap-3 py-2" data-testid="pack-item">
					<span class="text-2xl" aria-hidden="true">{item.icon}</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold break-words">{item.item}</span>
						<span class="block text-sm text-muted">
							{nameOf(item.memberId)} · {dateLabel(item.day)}
						</span>
						{#if item.prep === 'buy' || item.prep === 'bake'}
							<span class="block text-sm text-accent" data-testid="pack-prep">
								{PACK_PREP_LABELS[item.prep]}
							</span>
						{/if}
					</span>
					{#if isParent}
						<form method="POST" action="?/removeItem" {@attach enhanced(from('pack'))}>
							<input type="hidden" name="id" value={item.id} />
							<button class="btn-secondary" aria-label="{item.item} löschen">
								<X class="size-4" aria-hidden="true" />
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if data.rules.length === 0}
		<p class="mb-3 text-sm text-muted" data-testid="pack-empty">
			Noch nichts eingetragen. Zum Beispiel: Turnbeutel jeden Dienstag, Badesachen bei „Schwimmen“.
		</p>
	{:else}
		<ul class="mb-4 divide-y divide-line">
			{#each data.rules as rule (rule.id)}
				<li class="flex items-center gap-3 py-2" data-testid="pack-rule">
					<span class="text-2xl" aria-hidden="true">{rule.icon}</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold break-words">{rule.item}</span>
						<span class="block text-sm text-muted">
							{nameOf(rule.memberId)} · {describeRule(rule)}
						</span>
					</span>
					{#if isParent}
						<button
							type="button"
							class="btn-ghost px-3"
							aria-label="{rule.item} bearbeiten"
							onclick={() => openRule(rule)}
						>
							<Pencil class="size-4" aria-hidden="true" />
						</button>
						<form method="POST" action="?/removeRule" {@attach enhanced(from('pack'))}>
							<input type="hidden" name="id" value={rule.id} />
							<button class="btn-secondary" aria-label="{rule.item} löschen">
								<X class="size-4" aria-hidden="true" />
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<Sheet
		bind:open={ruleSheet}
		title={ruleEdit ? 'Mitnehmen ändern' : 'Neu: Mitnehmen'}
		testid="rule-sheet"
	>
		<form
			method="POST"
			action={ruleEdit ? '?/updateRule' : '?/addRule'}
			class="space-y-3"
			{@attach enhanced(inSheet('pack', () => (ruleSheet = false)))}
		>
			{#if ruleEdit}<input type="hidden" name="id" value={ruleEdit.id} />{/if}
			<div class="grid grid-cols-[auto_1fr] gap-2">
				<div>
					<label class="label" for="rule-icon">Bild</label>
					<select class="input text-xl" id="rule-icon" name="icon">
						{#each MORNING_ICONS as icon (icon)}
							<option value={icon} selected={icon === (ruleEdit?.icon ?? '🎒')}>{icon}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="label" for="rule-item">Was mitnehmen?</label>
					<input
						class="input"
						id="rule-item"
						name="item"
						maxlength={PACK_ITEM_MAX}
						placeholder="Turnbeutel"
						value={ruleEdit?.item ?? ''}
						enterkeyhint="done"
						required
					/>
				</div>
			</div>
			<div>
				<label class="label" for="rule-member">Für wen?</label>
				<select class="input" id="rule-member" name="memberId">
					<option value="">Alle mit Morgen-Fahrplan</option>
					{#each data.people as p (p.id)}<option
							value={p.id}
							selected={p.id === ruleEdit?.memberId}
						>
							{p.displayName}
						</option>{/each}
				</select>
			</div>
			<div>
				<p class="label" id="rule-when">Wann?</p>
				<div class="flex flex-wrap gap-2" role="group" aria-labelledby="rule-when">
					<button
						type="button"
						class="chip px-3"
						aria-pressed={ruleMode === 'weekday'}
						onclick={() => (ruleMode = 'weekday')}
					>
						An festen Tagen
					</button>
					<button
						type="button"
						class="chip px-3"
						aria-pressed={ruleMode === 'keyword'}
						onclick={() => (ruleMode = 'keyword')}
					>
						Bei Termin oder Fach
					</button>
					{#if !ruleEdit}
						<button
							type="button"
							class="chip px-3"
							aria-pressed={ruleMode === 'day'}
							onclick={() => (ruleMode = 'day')}
						>
							Nur an einem Tag
						</button>
					{/if}
				</div>
			</div>
			{#if ruleMode === 'keyword'}
				<div>
					<label class="label" for="rule-keyword">Termin oder Schulfach enthält</label>
					<input
						class="input"
						id="rule-keyword"
						name="keyword"
						maxlength={KEYWORD_MAX}
						placeholder="Schwimmen"
						value={ruleEdit?.keyword ?? ''}
						required
					/>
					<p class="mt-1 text-sm text-muted">
						Mit WebUntis zählen auch die Fächer: Stichwort „Sport“ – fällt Sport aus, bleibt der
						Turnbeutel zu Hause.
					</p>
				</div>
			{/if}
			<input type="hidden" name="mode" value={ruleMode} />
			{#if ruleMode === 'day'}
				<div>
					<label class="label" for="rule-day">Am</label>
					<input
						class="input w-48"
						id="rule-day"
						name="day"
						type="date"
						min={data.today}
						required
					/>
					{#if at === 'pack'}<FieldError {form} name="day" />{/if}
				</div>
			{:else}
				<div class="flex flex-wrap gap-2" role="group" aria-label="Wochentage">
					{#each WEEKDAYS as d (d.value)}
						<label class="chip px-3" title={d.long}>
							<input
								type="checkbox"
								name="weekday"
								value={d.value}
								class="sr-only"
								checked={ruleEdit?.weekdays.includes(d.value)}
							/>
							{d.short}
						</label>
					{/each}
				</div>
			{/if}
			{#if ruleMode === 'keyword'}
				<p class="text-sm text-muted">Ohne Wochentag gilt das Stichwort an jedem Tag.</p>
			{/if}
			{#if ruleMode !== 'day'}
				<div class="grid grid-cols-2 gap-3">
					<div>
						<label class="label" for="rule-from">Gültig ab (optional)</label>
						<input
							class="input"
							id="rule-from"
							name="validFrom"
							type="date"
							value={ruleEdit?.validFrom ?? ''}
						/>
					</div>
					<div>
						<label class="label" for="rule-until">Gültig bis (optional)</label>
						<input
							class="input"
							id="rule-until"
							name="validUntil"
							type="date"
							value={ruleEdit?.validUntil ?? ''}
						/>
					</div>
				</div>
			{/if}
			{#if at === 'pack'}{@render feedback(['day', 'validFrom'])}{/if}
			<button class="btn-primary">
				{#if ruleEdit}Speichern{:else}<Plus class="size-4" aria-hidden="true" />Hinzufügen{/if}
			</button>
		</form>
	</Sheet>
</section>

{#if adults.length}
	<details class="card">
		<summary class="cursor-pointer font-semibold">Auch für Erwachsene</summary>
		<div class="mt-3 space-y-4">
			{#each adults as person (person.id)}
				{@render planCard(person)}
			{/each}
		</div>
	</details>
{/if}

{#if isParent}
	<Fold title="Am Tablet und auf dem Handy" testid="morning-settings">
		<form
			method="POST"
			action="?/settings"
			class="space-y-3"
			{@attach enhanced(from('settings', false))}
		>
			<div>
				<label class="label" for="lead">Morgenansicht beginnt</label>
				<select class="input" id="lead" name="lead" value={String(data.settings.lead)}>
					{#each [30, 45, 60, 90, 120, 150] as m (m)}
						<option value={String(m)}>{m} Minuten vor dem ersten Losgehen</option>
					{/each}
				</select>
			</div>
			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="weather"
					class="mt-1 size-5"
					checked={data.settings.weather}
					data-testid="morning-weather"
				/>
				<span>Wetter-Tipps auf die Mitbringliste (Regenjacke, Mütze, Sonnencreme)</span>
			</label>
			<div>
				<label class="label" for="buffer">Bei Regen, Schnee oder Glätte früher los</label>
				<select
					class="input"
					id="buffer"
					name="buffer"
					value={String(data.settings.buffer)}
					data-testid="morning-buffer-setting"
				>
					{#each [0, 5, 10, 15, 20, 30] as m (m)}
						<option value={String(m)}>{m ? `${m} Minuten früher` : 'nicht früher'}</option>
					{/each}
				</select>
			</div>
			<label class="flex items-start gap-3">
				<input
					type="checkbox"
					name="announce"
					class="mt-1 size-5"
					checked={data.settings.announce}
					data-testid="morning-announce"
				/>
				<span>
					Bei der ersten Bewegung am Morgen den Tag ansagen
					<span class="block text-sm text-muted">
						Braucht die Sprachsteuerung und in Fully Kiosk die Bewegungserkennung (Plus). Ohne sie
						sagt das Tablet den Tag beim ersten Antippen an.
					</span>
				</span>
			</label>
			<fieldset class="space-y-3 rounded-control border border-line p-3" data-testid="push-times">
				<legend class="px-1 font-semibold">📱 Aufs Handy</legend>
				<div>
					<label class="label" for="note-push-at">Erinnerungen und dringende Aufgaben um</label>
					<input
						class="input w-36"
						type="time"
						id="note-push-at"
						name="notePushAt"
						value={data.settings.notePushAt}
					/>
					<p class="hint mt-1 text-sm text-muted">
						Jede Erinnerung des Tages und jede dringende Aufgabe kommt dann als Mitteilung – an die
						Person selbst, bei Kindern auch an die Eltern. Leer lassen: keine Mitteilung.
					</p>
				</div>
				<div>
					<label class="label" for="urgent-again-at">
						Dringendes, das noch offen ist, nochmal um
					</label>
					<input
						class="input w-36"
						type="time"
						id="urgent-again-at"
						name="urgentAgainAt"
						value={data.settings.urgentAgainAt}
					/>
				</div>
			</fieldset>
			{#if at === 'settings'}{@render feedback()}{/if}
			<button class="btn-primary">Speichern</button>
		</form>
	</Fold>
{/if}

{#snippet planCard(person: Person)}
	<section
		class="card"
		aria-label="Morgen von {person.displayName}"
		data-testid="plan-{person.displayName}"
	>
		<div class="mb-3 flex items-center gap-3">
			<Avatar member={person} size="md" />
			<div class="min-w-0">
				<h2 class="text-lg font-bold break-words">{person.displayName}</h2>
				{@render todayLine(todayOf(person.id))}
			</div>
		</div>
		{#if isParent}
			<Disclose
				label="Fahrplan einstellen"
				bind:open={
					() => planOpen[person.id] ?? (!planOf(person.id) || at === person.id),
					(v) => (planOpen[person.id] = v)
				}
			>
				<form
					method="POST"
					action="?/plan"
					class="space-y-4"
					{@attach enhanced(from(person.id, false))}
				>
					<input type="hidden" name="memberId" value={person.id} />
					<fieldset>
						<legend class="label">Losgehen um</legend>
						<div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
							{#each WEEKDAYS as d, i (d.value)}
								<label class="text-sm">
									<span class="mb-0.5 block text-muted">{d.short}</span>
									<input
										class="input px-2"
										type="time"
										name="leave{d.value}"
										value={planOf(person.id)?.leaveTimes[i] ?? ''}
										aria-label="{d.long} losgehen um"
									/>
								</label>
							{/each}
						</div>
						<div class="mt-2 flex flex-wrap items-center justify-between gap-2">
							<p class="hint text-sm text-muted">Leer lassen, wenn an dem Tag niemand losmuss.</p>
							<button type="button" class="btn-secondary" onclick={copyMonday}>Mo für Di–Fr</button>
						</div>
					</fieldset>
					<fieldset>
						<legend class="label">Unterwegs mit</legend>
						<div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
							{#each WEEKDAYS as d, i (d.value)}
								<label class="text-sm">
									<span class="mb-0.5 block text-muted">{d.short}</span>
									<select
										class="input px-2"
										name="mode{d.value}"
										value={planOf(person.id)?.modes[i] ?? ''}
										aria-label="{d.long} unterwegs mit"
									>
										<option value="">–</option>
										{#each Object.entries(TRANSPORT_MODES) as [value, m] (value)}
											<option {value}>{m.icon} {m.label}</option>
										{/each}
									</select>
								</label>
							{/each}
						</div>
						<p class="mt-1 text-sm text-muted">
							Mit Rad oder Roller kommt der Helm auf die Liste, mit dem Bus die Fahrkarte – und bei
							Regen oder Glätte schlägt FamHub vor, das Rad stehen zu lassen.
						</p>
					</fieldset>
					<div>
						<label class="label" for="travel-{person.id}">Wegzeit zu Terminen (Minuten)</label>
						<input
							class="input w-28"
							id="travel-{person.id}"
							name="travel"
							type="number"
							inputmode="numeric"
							min="0"
							max="120"
							value={planOf(person.id)?.travelMinutes ?? 15}
						/>
						{#if at === person.id}<FieldError {form} name="travel" />{/if}
					</div>
					<input type="hidden" name="holidayFreeShown" value="1" />
					<label class="flex items-start gap-3">
						<input
							type="checkbox"
							name="holidayFree"
							class="mt-1 size-5 accent-accent"
							checked={planOf(person.id)?.holidayFree ?? true}
						/>
						<span>
							In den Schulferien frei
							<span class="block text-sm text-muted">
								Für Schulkinder. Bei Kita-Kindern ausschalten – Schließtage als ganztägigen Termin
								eintragen.
							</span>
						</span>
					</label>
					<fieldset>
						<legend class="label">Fahrplan</legend>
						{#if (drafts[person.id] ?? []).length === 0}
							<p class="mb-2 text-sm text-muted">
								Noch keine Schritte. Der Vorschlag bringt sieben übliche, vom Anziehen bis zu
								Schuhen und Jacke – danach anpassen.
							</p>
							<button type="button" class="btn-secondary" onclick={() => useDefaults(person.id)}>
								Vorschlag einfügen
							</button>
						{/if}
						<ol class="space-y-2">
							{#each drafts[person.id] ?? [] as step, i (step.id)}
								<li class="flex items-center gap-1.5" data-testid="plan-step">
									<input type="hidden" name="stepId" value={step.id} />
									<select
										class="input w-14 shrink-0 px-1 text-xl"
										name="stepIcon"
										bind:value={step.icon}
										aria-label="Bild für Schritt {i + 1}"
									>
										{#each MORNING_ICONS as icon (icon)}<option value={icon}>{icon}</option>{/each}
									</select>
									<input
										class="input min-w-0 grow"
										name="stepLabel"
										bind:value={step.label}
										maxlength={STEP_LABEL_MAX}
										aria-label="Schritt {i + 1}"
									/>
									<button
										type="button"
										class="btn-secondary min-w-11 shrink-0 px-0"
										disabled={i === 0}
										onclick={() => move(person.id, i, -1)}
										aria-label="Schritt {i + 1} nach oben"
									>
										<ArrowUp class="size-4" aria-hidden="true" />
									</button>
									<button
										type="button"
										class="btn-secondary min-w-11 shrink-0 px-0"
										onclick={() =>
											(drafts[person.id] = drafts[person.id].filter((s) => s !== step))}
										aria-label="Schritt {i + 1} entfernen"
									>
										<X class="size-4" aria-hidden="true" />
									</button>
								</li>
							{/each}
						</ol>
						{#if (drafts[person.id] ?? []).length < MAX_STEPS}
							<button type="button" class="mt-2 btn-secondary" onclick={() => addStep(person.id)}>
								<Plus class="size-4" aria-hidden="true" />Schritt
							</button>
						{/if}
					</fieldset>
					{#if at === person.id}{@render feedback(['travel'])}{/if}
					<button class="btn-primary w-full sm:w-auto">Speichern</button>
				</form>
			</Disclose>
		{/if}
	</section>
{/snippet}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}

{#snippet todayLine(today: ReturnType<typeof todayOf>)}
	<p class="text-sm text-muted" data-testid="plan-today">
		{#if !today}
			Heute kein Morgen-Fahrplan.
		{:else if today.free}
			Heute frei ({today.free}).
		{:else}
			Heute los um {today.leaveAt}{today.eventTitle ? ` wegen ${today.eventTitle}` : ''}{today.pack
				.length
				? ` · mitnehmen: ${today.pack.map((p) => p.item).join(', ')}`
				: ''}
		{/if}
	</p>
{/snippet}
