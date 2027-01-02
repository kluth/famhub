<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import { COURSE_BRING_MAX, COURSE_ICONS, COURSE_TITLE_MAX } from '#lib/courses.js';
	import { WEEKDAYS } from '#lib/chores/schedule.js';
	import { euroText } from '#lib/money.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const keep: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: false });
	const clear: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: true });
	const msg = (key: string) => (form && 'at' in form && form.at === key ? form : null);
	const euro = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
</script>

<svelte:head><title>Kurse & Mensa · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Kurse & Mensa</h1>
<p class="hint text-sm text-muted">
	Was ein Kind für den Kurs braucht, steht an dem Tag auf seiner Mitbringliste. Zwei Wochen vor dem
	Block-Ende fragt FamHub, ob es weitergeht; eine Anmeldefrist landet im Fristenwächter. Am Tablet:
	„Welche Kurse hat Ben?“
</p>

{#if !data.kids.length}
	<p class="card">Kurse und Mensa gibt es für Kinder – legt zuerst ein Kind an.</p>
{:else}
	<section class="space-y-3 card" aria-labelledby="courses-heading" data-testid="courses">
		<h2 id="courses-heading" class="text-lg font-bold">Kurse und Vereine</h2>
		{#if msg('list')}<p class="alert-success" role="status">{msg('list')?.saved}</p>{/if}
		{#if data.courses.length}
			<ul class="divide-y divide-line">
				{#each data.courses as c (c.id)}
					<li class="space-y-2 py-3" data-testid="course">
						<p class="font-semibold">
							<span aria-hidden="true">{c.icon}</span>
							{c.title} · {c.child}
						</p>
						<p class="text-sm text-muted">{c.text}</p>
						{#if c.bring}<p class="text-sm">Mitbringen: {c.bring}</p>{/if}
						{#if c.signupBy}<p class="text-sm">Anmeldung bis {c.signupBy}</p>{/if}
						{#if c.endsIn !== null}
							<p class="alert-warn" data-testid="course-ending">
								Der Block endet in {c.endsIn}
								{c.endsIn === 1 ? 'Tag' : 'Tagen'} – weiter anmelden?
							</p>
						{/if}
						<details>
							<summary class="cursor-pointer text-sm font-semibold">Neue Zeiten ab …</summary>
							<form
								method="POST"
								action="?/times"
								class="mt-2 flex flex-wrap items-end gap-2"
								{@attach enhanced(keep)}
							>
								<input type="hidden" name="id" value={c.id} />
								<div>
									<label class="label" for="from-{c.id}">Ab</label>
									<input id="from-{c.id}" name="from" type="date" class="input" required />
								</div>
								<div>
									<label class="label" for="wd-{c.id}">Tag</label>
									<select id="wd-{c.id}" name="weekday" class="input" value={String(c.weekday)}>
										{#each WEEKDAYS as d (d.value)}<option value={String(d.value)}>
												{d.long}
											</option>{/each}
									</select>
								</div>
								<div>
									<label class="label" for="start-{c.id}">Von</label>
									<input id="start-{c.id}" name="start" type="time" class="input" value={c.start} />
								</div>
								<div>
									<label class="label" for="end-{c.id}">Bis</label>
									<input id="end-{c.id}" name="end" type="time" class="input" value={c.end} />
								</div>
								<button class="btn-secondary">Übernehmen</button>
							</form>
							{#if msg(c.id)}
								<p
									class={msg(c.id)?.error ? 'alert-error' : 'alert-success'}
									role={msg(c.id)?.error ? 'alert' : 'status'}
								>
									{msg(c.id)?.error ?? msg(c.id)?.saved}
								</p>
							{/if}
						</details>
						<form method="POST" action="?/remove" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={c.id} />
							<button class="btn-secondary" aria-label="{c.title} von {c.child} entfernen">
								Entfernen
							</button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-muted">Noch keine Kurse.</p>
		{/if}

		<form
			method="POST"
			action="?/course"
			class="grid gap-3 border-t border-line pt-3 sm:grid-cols-2"
			{@attach enhanced(clear)}
			data-testid="course-new"
		>
			<h3 class="font-semibold sm:col-span-2">Neuer Kurs</h3>
			<div>
				<label class="label" for="c-child">Für</label>
				<select id="c-child" name="memberId" class="input">
					{#each data.kids as k (k.id)}<option value={k.id}>{k.displayName}</option>{/each}
				</select>
			</div>
			<div class="grid grid-cols-[auto_1fr] gap-2">
				<div>
					<label class="label" for="c-icon">Bild</label>
					<select id="c-icon" name="icon" class="input text-xl">
						{#each COURSE_ICONS as icon (icon)}<option value={icon}>{icon}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="c-title">Kurs</label>
					<input
						id="c-title"
						name="title"
						class="input"
						maxlength={COURSE_TITLE_MAX}
						placeholder="Schwimmkurs"
						required
					/>
				</div>
			</div>
			<div>
				<label class="label" for="c-weekday">Wochentag</label>
				<select id="c-weekday" name="weekday" class="input">
					{#each WEEKDAYS as d (d.value)}<option value={String(d.value)}>{d.long}</option>{/each}
				</select>
			</div>
			<div class="grid grid-cols-2 gap-2">
				<div>
					<label class="label" for="c-start">Von</label>
					<input id="c-start" name="start" type="time" class="input" required />
				</div>
				<div>
					<label class="label" for="c-end">Bis</label>
					<input id="c-end" name="end" type="time" class="input" required />
				</div>
			</div>
			<div>
				<label class="label" for="c-place">Ort (optional)</label>
				<input id="c-place" name="place" class="input" maxlength="80" placeholder="Hallenbad" />
			</div>
			<div>
				<label class="label" for="c-bring">Mitbringen (mit Komma trennen)</label>
				<input
					id="c-bring"
					name="bring"
					class="input"
					maxlength={COURSE_BRING_MAX}
					placeholder="Badesachen, Handtuch"
				/>
			</div>
			<div>
				<label class="label" for="c-from">Erster Termin</label>
				<input id="c-from" name="fromDay" type="date" class="input" value={data.today} />
			</div>
			<div>
				<label class="label" for="c-until">Block endet am (optional)</label>
				<input id="c-until" name="untilDay" type="date" class="input" />
			</div>
			<div>
				<label class="label" for="c-signup">Anmeldung bis (optional)</label>
				<input id="c-signup" name="signupBy" type="date" class="input" />
			</div>
			<div class="flex items-end">
				<button class="btn-primary">Kurs speichern</button>
			</div>
			{#if msg('new')}
				<p
					class="sm:col-span-2 {msg('new')?.error ? 'alert-error' : 'alert-success'}"
					role={msg('new')?.error ? 'alert' : 'status'}
				>
					{msg('new')?.error ?? msg('new')?.saved}
				</p>
			{/if}
		</form>
	</section>

	<section class="space-y-3 card" aria-labelledby="practice-heading">
		<h2 id="practice-heading" class="text-lg font-bold">Üben fürs Instrument</h2>
		<p class="hint text-sm text-muted">
			Am Tablet: „Ich übe jetzt Klavier“ – der Timer läuft, das Tablet hört bis „fertig mit üben“
			weg und sagt vorher die Notiz der Lehrkraft. Die Minuten zählen fürs Wochenziel.
		</p>
		{#each data.practice as p (p.childId)}
			<form
				method="POST"
				action="?/practice"
				class="grid gap-3 border-t border-line pt-3 sm:grid-cols-2"
				{@attach enhanced(keep)}
				data-testid="practice-{p.displayName}"
			>
				<h3 class="font-semibold sm:col-span-2">
					{p.displayName}
					{#if p.now}<span class="ml-2 text-sm text-accent">übt gerade 🎵</span>{/if}
				</h3>
				<input type="hidden" name="memberId" value={p.childId} />
				<div>
					<label class="label" for="inst-{p.childId}">Instrument</label>
					<input
						id="inst-{p.childId}"
						name="instrument"
						class="input"
						maxlength="40"
						value={p.instrument}
						placeholder="Klavier"
					/>
				</div>
				<div class="grid grid-cols-2 gap-2">
					<div>
						<label class="label" for="pm-{p.childId}">Minuten je Mal</label>
						<input
							id="pm-{p.childId}"
							name="minutes"
							type="number"
							min="0"
							max="120"
							class="input"
							value={p.minutes ?? ''}
						/>
					</div>
					<div>
						<label class="label" for="pg-{p.childId}">Wochenziel (Min.)</label>
						<input
							id="pg-{p.childId}"
							name="weeklyGoal"
							type="number"
							min="0"
							max="1000"
							class="input"
							value={p.weeklyGoal || ''}
						/>
					</div>
				</div>
				<div class="sm:col-span-2">
					<label class="label" for="pn-{p.childId}">Notiz der Lehrkraft</label>
					<textarea
						id="pn-{p.childId}"
						name="note"
						class="input"
						rows="2"
						maxlength="300"
						placeholder="Tonleiter G-Dur langsam, Stück 4 nur rechte Hand"
						value={p.note}></textarea>
				</div>
				<p class="text-sm" data-testid="practice-week">
					Diese Woche: {p.week}{p.weeklyGoal ? ` von ${p.weeklyGoal}` : ''} Minuten
				</p>
				<div class="flex justify-end"><button class="btn-primary">Übe-Plan speichern</button></div>
				{#if msg(`practice-${p.childId}`)}
					<p
						class="sm:col-span-2 {msg(`practice-${p.childId}`)?.error
							? 'alert-error'
							: 'alert-success'}"
						role={msg(`practice-${p.childId}`)?.error ? 'alert' : 'status'}
					>
						{msg(`practice-${p.childId}`)?.error ?? msg(`practice-${p.childId}`)?.saved}
					</p>
				{/if}
			</form>
		{/each}
	</section>

	<section class="space-y-3 card" aria-labelledby="mensa-heading">
		<h2 id="mensa-heading" class="text-lg font-bold">Mensa</h2>
		<p class="hint text-sm text-muted">
			An Mensa-Tagen steht im Essensplan, dass abends etwas Leichtes reicht. Am Bestelltag erinnert
			FamHub morgens, bei knappem Guthaben am Abend.
		</p>
		{#each data.mensa as m (m.childId)}
			<div class="space-y-3 border-t border-line pt-3" data-testid="mensa-{m.displayName}">
				<h3 class="font-semibold">{m.displayName}</h3>
				<form method="POST" action="?/mensa" class="space-y-3" {@attach enhanced(keep)}>
					<input type="hidden" name="memberId" value={m.childId} />
					<fieldset>
						<legend class="label">Isst mittags in der Mensa am</legend>
						<div class="flex flex-wrap gap-3">
							{#each WEEKDAYS.slice(0, 5) as d (d.value)}
								<label class="flex items-center gap-1.5">
									<input
										type="checkbox"
										name="weekday"
										value={d.value}
										checked={m.plan?.weekdays.includes(d.value) ?? false}
									/>
									{d.long}
								</label>
							{/each}
						</div>
					</fieldset>
					<label class="flex items-start gap-2">
						<input type="checkbox" name="fromTimetable" checked={m.plan?.fromTimetable ?? false} />
						<span>
							Aus dem Stundenplan: Unterricht bis in den Nachmittag heißt Mensa
							<span class="block text-sm text-muted">
								Braucht WebUntis oder einen eigenen Stundenplan.
							</span>
						</span>
					</label>
					<div class="flex flex-wrap items-end gap-3">
						<div>
							<label class="label" for="price-{m.childId}">Preis pro Essen (€)</label>
							<input
								id="price-{m.childId}"
								name="price"
								class="input w-28"
								inputmode="decimal"
								value={m.plan ? euro(m.plan.priceCents) : ''}
								placeholder="4,50"
							/>
						</div>
						<div>
							<label class="label" for="low-{m.childId}">Warnen ab … Essen</label>
							<input
								id="low-{m.childId}"
								name="lowMeals"
								type="number"
								min="0"
								max="20"
								class="input w-24"
								value={m.plan?.lowMeals ?? 3}
							/>
						</div>
						<div>
							<label class="label" for="ow-{m.childId}">Bestellen am</label>
							<select
								id="ow-{m.childId}"
								name="orderWeekday"
								class="input"
								value={m.plan?.orderWeekday ? String(m.plan.orderWeekday) : ''}
							>
								<option value="">– nicht nötig –</option>
								{#each WEEKDAYS as d (d.value)}<option value={String(d.value)}>
										{d.long}
									</option>{/each}
							</select>
						</div>
						<div>
							<label class="label" for="ot-{m.childId}">bis</label>
							<input
								id="ot-{m.childId}"
								name="orderTime"
								type="time"
								class="input"
								value={m.plan?.orderTime ?? ''}
							/>
						</div>
					</div>
					<button class="btn-primary">Mensa speichern</button>
				</form>
				{#if m.plan}
					<form
						method="POST"
						action="?/balance"
						class="flex flex-wrap items-end gap-3"
						{@attach enhanced(clear)}
					>
						<input type="hidden" name="memberId" value={m.childId} />
						<div>
							<label class="label" for="bal-{m.childId}">Guthaben jetzt (€)</label>
							<input
								id="bal-{m.childId}"
								name="balance"
								class="input w-28"
								inputmode="decimal"
								placeholder="25,00"
								required
							/>
						</div>
						<button class="btn-secondary">Aufgeladen</button>
					</form>
					{#if m.balance}
						<p
							class={m.balance.low ? 'alert-warn' : 'text-sm text-muted'}
							data-testid="mensa-balance"
						>
							Noch {euroText(m.balance.cents)}{m.balance.meals !== null
								? ` – reicht für ${m.balance.meals} Essen`
								: ''}
						</p>
					{/if}
				{/if}
				{#if msg(`mensa-${m.childId}`)}
					<p
						class={msg(`mensa-${m.childId}`)?.error ? 'alert-error' : 'alert-success'}
						role={msg(`mensa-${m.childId}`)?.error ? 'alert' : 'status'}
					>
						{msg(`mensa-${m.childId}`)?.error ?? msg(`mensa-${m.childId}`)?.saved}
					</p>
				{/if}
			</div>
		{/each}
	</section>
{/if}
