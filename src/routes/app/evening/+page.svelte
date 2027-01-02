<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import Moon from '@lucide/svelte/icons/moon';
	import Sunrise from '@lucide/svelte/icons/sunrise';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Disclose from '#lib/components/Disclose.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
	const LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

	/** Rückmeldung erscheint an dem Kind, dessen Formular abgeschickt wurde */
	let at = $state<string | null>(null);
	/** Welche Routinen aufgeklappt sind – noch nicht eingerichtete sind es von selbst */
	let planOpen = $state<Record<string, boolean>>({});
	const keep =
		(id: string): SubmitFunction =>
		() => {
			at = id;
			return async ({ update }) => update({ reset: false });
		};

	const dayFormat = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'numeric',
		timeZone: 'UTC'
	});
	function dayText(day: string) {
		return dayFormat.format(new Date(`${day}T00:00:00Z`));
	}
	function nameOf(id: string) {
		return data.children.find((c) => c.id === id)?.displayName ?? '';
	}

	/** Montag auf Di–Fr übernehmen (die häufigste Eingabe) */
	function copyMonday(e: MouseEvent) {
		const el = (e.currentTarget as HTMLButtonElement).form?.elements;
		const monday = (el?.namedItem('wake0') as HTMLInputElement | null)?.value ?? '';
		for (let i = 1; i <= 4; i++) {
			const input = el?.namedItem(`wake${i}`) as HTMLInputElement | null;
			if (input) input.value = monday;
		}
	}
</script>

<svelte:head><title>Abendroutine · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Abendroutine & Aufsteh-Ampel</h1>
<p class="hint text-sm text-muted">
	Abends zeigt das Tablet jedem Kind seine Schritte zum Abhaken. Nachts zeigt es die Aufsteh-Ampel:
	<strong>Rot</strong> liegen bleiben, <strong>Gelb</strong> gleich ist es so weit,
	<strong>Grün</strong> aufstehen.
</p>
<details class="hint text-sm text-muted">
	<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
		Ampel im Kinderzimmer
	</summary>
	<p>
		Für ein zweites Gerät im Kinderzimmer gibt es die Vollbild-Ampel unter
		<code>/kiosk/ampel</code>. Dort leuchtet nachts nur die Ampel, ganz dunkel.
	</p>
</details>

{#if at === null}
	{@render feedback()}
{/if}

{#if isParent && data.children.length}
	<form
		method="POST"
		action="?/quiet"
		class="space-y-2 card"
		aria-labelledby="quiet-heading"
		{@attach enhanced()}
	>
		<h2 id="quiet-heading" class="font-semibold">🌙 Sprachruhe ab der Schlafenszeit</h2>
		<label class="flex items-start gap-3">
			<input type="checkbox" name="kidsQuiet" class="mt-1 size-5" checked={data.kidsQuiet} />
			<span>
				Nach der Schlafenszeit gibt das Tablet Kindern nur noch eine Gute-Nacht-Geschichte. Alles
				andere: „Psst – jetzt ist Schlafenszeit.“ Ihr bekommt einmal am Abend Bescheid, wenn noch
				jemand wach ist.
			</span>
		</label>
		<button class="btn-secondary">Sprachruhe speichern</button>
	</form>
{/if}

{#if isParent && data.tonight.length}
	<section class="space-y-3 card" aria-labelledby="tonight-heading" data-testid="evening-tonight">
		<h2 id="tonight-heading" class="font-semibold">😴 Heute früher anfangen?</h2>
		<p class="hint text-sm text-muted">
			Sind die Kinder schon müde, startet die Abendroutine auf dem Tablet sofort – nur für heute.
			Die Schlafenszeit bleibt, Punkte gibt es wie immer.
		</p>
		<ul class="space-y-2">
			{#each data.tonight as kid (kid.memberId)}
				<li class="flex flex-wrap items-center gap-2">
					<span class="grow">
						{kid.name}:
						{kid.running
							? kid.early
								? `läuft seit ${kid.from} (früher gestartet)`
								: `läuft seit ${kid.from}`
							: `beginnt um ${kid.from}`}
					</span>
					{#if !kid.running}
						<form method="POST" action="?/early" {@attach enhanced()}>
							<input type="hidden" name="memberId" value={kid.memberId} />
							<button class="btn-secondary">{kid.name} jetzt starten</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if !data.children.length}
	<div class="space-y-3 card">
		<p class="font-semibold">Noch keine Kinder in der Familie.</p>
		<p class="hint text-sm text-muted">
			Die Abendroutine und die Ampel gibt es für jedes Kind einzeln. Legt zuerst die Kinder an.
		</p>
		{#if isParent}<a class="btn-primary" href="/app/members">Kind anlegen</a>{/if}
	</div>
{/if}

{#each data.children as child (child.id)}
	<form
		method="POST"
		action="?/save"
		class="space-y-5 card"
		aria-label="Abendroutine von {child.displayName}"
		data-testid="evening-plan"
		{@attach enhanced(keep(child.id))}
	>
		<input type="hidden" name="memberId" value={child.id} />
		<h2 class="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-bold">
			<Avatar member={child} size="sm" />
			{child.displayName}
			{#if !child.configured}<span
					class="rounded-full bg-warn-soft px-2.5 py-0.5 text-sm font-semibold text-warn"
				>
					(noch nicht eingerichtet)
				</span>{/if}
		</h2>
		<Disclose
			label="Routine einstellen"
			bind:open={
				() => planOpen[child.id] ?? (!child.configured || at === child.id),
				(v) => (planOpen[child.id] = v)
			}
		>
			<div class="space-y-5">
				{#if !child.configured}
					<p class="-mt-2 text-sm text-muted">
						Vorschlag ist schon eingetragen. Schlafenszeit setzen und speichern, dann erscheint die
						Routine am Tablet.
					</p>
				{/if}

				<fieldset class="space-y-3">
					<legend class="mb-2 flex items-center gap-2 font-semibold">
						<Moon class="size-4 text-accent" aria-hidden="true" />Abends
					</legend>
					<div class="grid grid-cols-2 items-end gap-3">
						<div>
							<label class="label" for="bed-{child.id}">Schlafenszeit</label>
							<input
								class="input"
								id="bed-{child.id}"
								name="bedtime"
								type="time"
								value={child.bedtime}
								disabled={!isParent}
							/>
							{#if at === child.id}<FieldError {form} name="bedtime" />{/if}
						</div>
						<div>
							<label class="label" for="lead-{child.id}">Routine beginnt (Min. vorher)</label>
							<input
								class="input"
								id="lead-{child.id}"
								name="leadMinutes"
								type="number"
								inputmode="numeric"
								min="10"
								max="180"
								value={child.leadMinutes}
								disabled={!isParent}
							/>
							{#if at === child.id}<FieldError {form} name="leadMinutes" />{/if}
						</div>
						<div class="col-span-2">
							<label class="label" for="points-{child.id}">Punkte, wenn alles geschafft ist</label>
							<input
								class="input w-32"
								id="points-{child.id}"
								name="points"
								type="number"
								inputmode="numeric"
								min="0"
								max="100"
								value={child.points}
								disabled={!isParent}
								aria-describedby="points-hint-{child.id}"
							/>
							<p class="mt-1 text-xs text-muted" id="points-hint-{child.id}">
								Einmal je Abend, 0 = keine Punkte.
							</p>
							{#if at === child.id}<FieldError {form} name="points" />{/if}
						</div>
					</div>
					<div>
						<label class="label" for="steps-{child.id}">
							Abend-Schritte (ein Schritt je Zeile, Symbol vorne)
						</label>
						<textarea
							class="input min-h-40"
							id="steps-{child.id}"
							name="steps"
							disabled={!isParent}
							aria-describedby="steps-hint-{child.id}">{child.steps}</textarea
						>
						<p class="mt-1 text-sm text-muted" id="steps-hint-{child.id}">
							Ohne Symbol setzt FamHub einen ⭐ davor.
						</p>
					</div>
				</fieldset>

				<fieldset class="space-y-3 border-t border-line pt-4">
					<legend class="mb-2 flex items-center gap-2 font-semibold">
						<Sunrise class="size-4 text-accent" aria-hidden="true" />Aufsteh-Ampel
					</legend>
					<div>
						<p class="label" id="wake-label-{child.id}">Aufstehen erlaubt ab</p>
						<div
							class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
							role="group"
							aria-labelledby="wake-label-{child.id}"
						>
							{#each WEEKDAYS as day, i (day)}
								<div>
									<label class="block text-sm text-muted" for="wake-{child.id}-{i}" title={LONG[i]}>
										{day}
									</label>
									<input
										class="input px-2"
										id="wake-{child.id}-{i}"
										name="wake{i}"
										type="time"
										value={child.wakeTimes[i] ?? ''}
										disabled={!isParent}
									/>
								</div>
							{/each}
							{#if isParent}
								<button
									type="button"
									class="btn-secondary self-end"
									onclick={copyMonday}
									data-testid="wake-copy"
								>
									Mo für Di–Fr
								</button>
							{/if}
						</div>
						<p class="hint mt-1 text-sm text-muted">Leer lassen heißt: an dem Tag keine Ampel.</p>
					</div>
					<div class="w-1/2 pr-1.5">
						<label class="label" for="yellow-{child.id}">Gelb (Min. vor Grün)</label>
						<input
							class="input"
							id="yellow-{child.id}"
							name="yellowMinutes"
							type="number"
							inputmode="numeric"
							min="0"
							max="60"
							value={child.yellowMinutes}
							disabled={!isParent}
						/>
						{#if at === child.id}<FieldError {form} name="yellowMinutes" />{/if}
					</div>
					<div>
						<label class="label" for="wait-{child.id}">Sterne fürs Warten bis Grün</label>
						<input
							class="input w-32"
							id="wait-{child.id}"
							name="waitPoints"
							type="number"
							inputmode="numeric"
							min="0"
							max="50"
							value={child.waitPoints}
							disabled={!isParent}
							aria-describedby="wait-hint-{child.id}"
						/>
						<p class="mt-1 text-xs text-muted" id="wait-hint-{child.id}">
							Wird die Ampel grün, kann {child.displayName} „Ich hab gewartet!“ antippen – einmal am Morgen,
							leise gelobt. 0 = aus.
						</p>
						{#if at === child.id}<FieldError {form} name="waitPoints" />{/if}
					</div>
				</fieldset>

				<fieldset class="space-y-3 border-t border-line pt-4">
					<legend class="mb-2 font-semibold">🏖️ Ferien & freie Tage</legend>
					<p class="hint text-sm text-muted">
						Gilt in den Schulferien, an Feiertagen und an Kita-Schließtagen. Am Wochenende bleibt
						die Ampel oben. Wer krank ist, hat keine Ampel.
					</p>
					<div class="grid grid-cols-2 gap-3">
						<div>
							<label class="label" for="holiday-wake-{child.id}">Aufstehen in den Ferien</label>
							<input
								class="input"
								id="holiday-wake-{child.id}"
								name="holidayWake"
								type="time"
								value={child.holidayWake}
								disabled={!isParent}
							/>
							{#if at === child.id}<FieldError {form} name="holidayWake" />{/if}
						</div>
						<div>
							<label class="label" for="holiday-bed-{child.id}">
								Schlafenszeit vor freien Tagen
							</label>
							<input
								class="input"
								id="holiday-bed-{child.id}"
								name="holidayBedtime"
								type="time"
								value={child.holidayBedtime}
								disabled={!isParent}
							/>
							{#if at === child.id}<FieldError {form} name="holidayBedtime" />{/if}
						</div>
					</div>
					<div class="w-1/2 pr-1.5">
						<label class="label" for="ease-{child.id}">Eingewöhnung vor Schulstart (Tage)</label>
						<input
							class="input"
							id="ease-{child.id}"
							name="easeDays"
							type="number"
							inputmode="numeric"
							min="0"
							max="7"
							value={child.easeDays}
							disabled={!isParent}
						/>
						{#if at === child.id}<FieldError {form} name="easeDays" />{/if}
					</div>
					<p class="hint text-sm text-muted">
						Die letzten Ferientage rücken Aufstehen und Schlafenszeit schrittweise an die
						Schulzeiten heran. 0 heißt: am letzten Ferientag direkt umstellen.
					</p>
					<label class="flex items-start gap-3">
						<input
							type="checkbox"
							name="dstEase"
							class="mt-1 size-5 accent-accent"
							checked={child.dstEase}
							disabled={!isParent}
						/>
						<span>
							<span class="block font-semibold">🕰️ Zeitumstellung vorbereiten</span>
							<span class="block text-sm text-muted">
								Drei Tage vorher rücken Ampel und Schlafenszeit in 15-Minuten-Schritten in Richtung
								der neuen Uhrzeit – im Frühjahr früher, im Herbst später.
							</span>
						</span>
					</label>
				</fieldset>

				{#if at === child.id}{@render feedback([
						'bedtime',
						'leadMinutes',
						'yellowMinutes',
						'points',
						'holidayWake',
						'holidayBedtime',
						'easeDays'
					])}{/if}
				{#if isParent}
					<button class="btn-primary w-full sm:w-auto">Speichern</button>
				{:else}
					<p class="text-sm text-muted">Nur Eltern können das ändern.</p>
				{/if}
			</div>
		</Disclose>
	</form>
{/each}

{#if data.children.length}
	<section class="space-y-3 card" aria-labelledby="exceptions-title" data-testid="time-exceptions">
		<h2 id="exceptions-title" class="flex items-center gap-2 text-lg font-bold">
			<Moon class="size-5 text-accent" aria-hidden="true" />Ausnahmen
		</h2>
		<p class="text-sm text-muted">
			Einmal länger schlafen oder später ins Bett – auch per Sprache am Tablet: „Ben darf morgen bis
			9 schlafen“. Fragt ein Kind selbst, gilt es erst mit eurem 👍.
		</p>
		{#if data.exceptions.length}
			<ul class="divide-y divide-line">
				{#each data.exceptions as ex (ex.id)}
					<li class="flex flex-wrap items-center gap-3 py-2" data-testid="time-exception">
						<span class="min-w-0 grow">
							<span class="font-semibold">{nameOf(ex.memberId)}</span>
							· {dayText(ex.day)} ·
							{ex.which === 'wake' ? `aufstehen ab ${ex.time}` : `ins Bett um ${ex.time}`}
							{#if !ex.approved}<span
									class="ml-1 rounded-full bg-warn/20 px-2 text-sm font-semibold"
								>
									wartet auf 👍
								</span>{/if}
						</span>
						{#if isParent}
							{#if !ex.approved}
								<form method="POST" action="?/approveException" {@attach enhanced(keep('x'))}>
									<input type="hidden" name="id" value={ex.id} />
									<button class="btn-primary">👍 Passt</button>
								</form>
							{/if}
							<form method="POST" action="?/deleteException" {@attach enhanced(keep('x'))}>
								<input type="hidden" name="id" value={ex.id} />
								<button
									class="btn-secondary"
									aria-label="Ausnahme für {nameOf(ex.memberId)} löschen"
								>
									Löschen
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-sm text-muted">Gerade keine Ausnahmen.</p>
		{/if}
		{#if isParent}
			<form
				method="POST"
				action="?/addException"
				class="flex flex-wrap items-end gap-3"
				{@attach enhanced(keep('x'))}
			>
				<div>
					<label class="label" for="ex-member">Kind</label>
					<select class="input" id="ex-member" name="memberId">
						{#each data.children as child (child.id)}
							<option value={child.id}>{child.displayName}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="label" for="ex-day">Tag</label>
					<input
						class="input"
						id="ex-day"
						name="day"
						type="date"
						min={data.today}
						value={data.today}
						required
					/>
				</div>
				<div>
					<label class="label" for="ex-which">Was</label>
					<select class="input" id="ex-which" name="which">
						<option value="wake">Aufstehen ab</option>
						<option value="bed">Ins Bett um</option>
					</select>
				</div>
				<div>
					<label class="label" for="ex-time">Uhrzeit</label>
					<input class="input" id="ex-time" name="time" type="time" required />
				</div>
				<button class="btn-primary w-full sm:w-auto">Ausnahme eintragen</button>
			</form>
		{/if}
		{#if at === 'x'}{@render feedback(['day', 'time'])}{/if}
	</section>
{/if}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
