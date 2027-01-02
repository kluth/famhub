<script lang="ts">
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Search from '@lucide/svelte/icons/search';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import Timetable from '#lib/components/Timetable.svelte';
	import { SCHOOL_YEAR_CHECKS, isUnusual, schoolDay, schoolDayText } from '#lib/school.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const children = $derived(data.people.filter((p) => p.role === 'child'));
	const linked = $derived([
		...data.links
			.map((l) => ({ ...l, person: data.people.find((p) => p.id === l.memberId) }))
			.filter((l) => !!l.person),
		// Plan von Hand (ohne WebUntis)
		...children
			.filter(
				(c) =>
					!data.links.some((l) => l.memberId === c.id) &&
					data.timetable.some((e) => e.memberId === c.id)
			)
			.map((c) => ({
				memberId: c.id,
				accountId: '',
				key: 'manual',
				name: c.displayName,
				isClass: false,
				person: c
			}))
	]);
	let shown = $state<string | null>(null);
	const current = $derived(linked.find((l) => l.memberId === shown) ?? linked[0] ?? null);
	const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
	/** Hort je Wochentag für das gezeigte Kind */
	const shortDay = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
	const care = $derived(
		current
			? data.timetable
					.filter(
						(e) =>
							e.kind === 'care' &&
							e.memberId === current.memberId &&
							(!e.validUntil || e.validUntil >= data.days[0]) &&
							(!e.validFrom || e.validFrom <= data.days[4])
					)
					.map((e) => `${WD[e.weekday - 1]} ${e.start}–${e.end}`)
			: []
	);
	let entryKind = $state<'lesson' | 'care'>('lesson');
	const lessons = $derived(
		current ? data.lessons.filter((l) => l.memberId === current.memberId) : []
	);
	const kept = $derived(form && 'values' in form ? form.values : undefined);
	const schools = $derived.by(() => {
		if (form && 'schools' in form) return form.schools;
		const [server, school, name] = (kept?.pick ?? '').split('|');
		return server && school ? [{ server, school, name: name ?? school, address: null }] : null;
	});

	/** Rückmeldung erscheint im Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, opts: { reset?: boolean; ask?: string } = {}): SubmitFunction =>
		({ cancel }) => {
			if (opts.ask && !confirm(opts.ask)) return cancel();
			at = key;
			return async ({ update }) => update({ reset: opts.reset ?? true });
		};

	const timeFmt = new Intl.DateTimeFormat('de-DE', {
		day: 'numeric',
		month: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});

	function linkOf(memberId: string) {
		return data.links.find((l) => l.memberId === memberId);
	}

	function notices(memberId: string) {
		const mine = data.lessons.filter((l) => l.memberId === memberId);
		return data.days
			.filter((d) => d >= data.today)
			.map((d) => schoolDay(mine, d))
			.filter((d) => !!d && isUnusual(d))
			.map((d) => ({ day: d!.day, text: schoolDayText(d!) }));
	}

	const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' });
</script>

<svelte:head><title>Stundenplan · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Stundenplan</h1>
<p class="hint text-sm text-muted">
	Aus WebUntis, mit Ausfällen und Vertretungen. FamHub gleicht tagsüber alle halbe Stunde ab und
	sagt den Eltern Bescheid, wenn sich für heute oder morgen etwas ändert.
</p>

{#if at === null}{@render feedback()}{/if}

{#if linked.length}
	<section class="card" aria-label="Woche">
		<div class="mb-3 flex flex-wrap items-center gap-2">
			{#if linked.length > 1}
				<div class="flex flex-wrap gap-1" role="group" aria-label="Kind">
					{#each linked as l (l.memberId)}
						<button
							type="button"
							class={current?.memberId === l.memberId ? 'btn-primary' : 'btn-secondary'}
							aria-pressed={current?.memberId === l.memberId}
							onclick={() => (shown = l.memberId)}
						>
							{l.person?.avatar}
							{l.person?.displayName}
						</button>
					{/each}
				</div>
			{:else}
				<h2 class="text-lg font-bold">{current?.person?.avatar} {current?.person?.displayName}</h2>
			{/if}
			<span class="grow"></span>
			<a class="btn-ghost" href="?woche={data.week ? 0 : 1}" data-sveltekit-noscroll>
				{data.week ? '← Diese Woche' : 'Nächste Woche →'}
			</a>
			<form method="POST" action="?/refresh" {@attach enhanced(from('week'))}>
				<button class="btn-ghost" aria-label="Stundenplan aktualisieren">
					<RefreshCw class="size-4" aria-hidden="true" />Aktualisieren
				</button>
			</form>
		</div>
		{#if at === 'week'}<div class="mb-3">{@render feedback()}</div>{/if}
		{#if current}
			{#each notices(current.memberId) as n (n.day)}
				<p class="mb-2 rounded-lg bg-warn-soft p-2 text-sm" data-testid="school-notice">
					<strong>
						{n.day === data.today ? 'Heute' : dayFmt.format(new Date(`${n.day}T12:00:00Z`))}:
					</strong>
					{n.text}
				</p>
			{/each}
			{#if current.isClass}
				<p class="mb-2 text-xs text-muted">
					Plan der Klasse {current.name} – Kurse und Wahlfächer können abweichen.
				</p>
			{/if}
		{/if}
		{#each data.emptyPlans as id (id)}
			<p class="mb-2 rounded-lg bg-warn-soft p-2 text-sm" data-testid="untis-empty">
				📭 Für {data.people.find((p) => p.id === id)?.displayName} liefert WebUntis für die nächsten Schultage
				keine Stunden. Nach einem Klassen- oder Schulwechsel bitte unten neu zuordnen.
			</p>
		{/each}
		<Timetable {lessons} days={data.days} today={data.today} />
		{#if care.length}
			<p class="mt-2 text-sm" data-testid="care-times">🏡 Hort: {care.join(' · ')}</p>
		{/if}
	</section>
{:else if !isParent}
	<div class="card">
		<p class="font-semibold">Noch kein Stundenplan verbunden.</p>
		<p class="mt-1 text-sm text-muted">Das richten Mama oder Papa mit dem WebUntis-Zugang ein.</p>
	</div>
{/if}

{#if isParent}
	{#each data.accounts as a (a.id)}
		<section class="card" aria-label="Schulkonto {a.schoolName}" data-testid="untis-account">
			<h2 class="text-lg font-bold">{a.schoolName}</h2>
			<p class="text-sm text-muted">
				Angemeldet als {a.username}{#if a.syncedAt}
					· zuletzt abgeglichen {timeFmt.format(a.syncedAt)}{/if}
			</p>
			{#if a.lastError}<p class="mt-2 alert-error" role="alert">{a.lastError}</p>{/if}
			{#if at === a.id}<div class="mt-3">{@render feedback()}</div>{/if}

			<h3 class="mt-4 mb-2 font-semibold">Wessen Stundenplan?</h3>
			{#if !children.length}
				<p class="text-sm text-muted">
					Legt zuerst die Kinder an:
					<a class="font-semibold text-accent underline" href="/app/members">Mitglieder</a>.
				</p>
			{/if}
			<ul class="flex flex-col gap-2">
				{#each children as c (c.id)}
					<li>
						<form
							method="POST"
							action="?/link"
							class="flex flex-wrap items-end gap-2"
							{@attach enhanced(from(a.id, { reset: false }))}
						>
							<input type="hidden" name="memberId" value={c.id} />
							<label class="grow">
								<span class="label">{c.avatar} {c.displayName}</span>
								<select name="person" class="input">
									<option value="">– keiner –</option>
									{#each a.people as p (`${p.type}:${p.id}`)}
										<option
											value="{a.id}/{p.type}:{p.id}"
											selected={linkOf(c.id)?.accountId === a.id &&
												linkOf(c.id)?.key === `${p.type}:${p.id}`}
										>
											{p.type === 1 ? `Klasse ${p.name}` : p.name}
										</option>
									{/each}
								</select>
							</label>
							<button class="btn-secondary">Übernehmen</button>
						</form>
					</li>
				{/each}
			</ul>
			{#if a.people.every((p) => p.type === 1)}
				<p class="mt-2 text-sm text-muted">
					Dieses Konto sieht nur Klassenpläne. Mit dem Schüler- oder Elternzugang aus der Untis-App
					zeigt FamHub den persönlichen Plan mit Kursen.
				</p>
			{/if}
			<form
				method="POST"
				action="?/disconnect"
				class="mt-4"
				{@attach enhanced(
					from(a.id, { ask: `${a.schoolName} trennen? Der Stundenplan verschwindet aus FamHub.` })
				)}
			>
				<input type="hidden" name="id" value={a.id} />
				<button class="btn-ghost text-danger">Schulkonto entfernen</button>
			</form>
		</section>
	{/each}

	{#if data.schoolYear && children.length}
		<section class="card" id="schuljahr" aria-labelledby="schuljahr-h" data-testid="school-year">
			<h2 id="schuljahr-h" class="text-lg font-bold">🎒 Neues Schuljahr</h2>
			<p class="mb-3 text-sm text-muted">
				Erster Schultag: {new Date(`${data.schoolYear.startsOn}T12:00:00Z`).toLocaleDateString(
					'de-DE',
					{ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }
				)}. Was vorher zu prüfen ist:
			</p>
			{#if at === 'year'}{@render feedback()}{/if}
			{#each children as c (c.id)}
				<h3 class="mt-2 font-semibold">{c.avatar} {c.displayName}</h3>
				<ul class="mt-1 space-y-1">
					{#each SCHOOL_YEAR_CHECKS as item (item.key)}
						<li>
							<form method="POST" action="?/schoolYear" {@attach enhanced(from('year'))}>
								<input type="hidden" name="memberId" value={c.id} />
								<input type="hidden" name="item" value={item.key} />
								<button
									class="flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left hover:bg-raised"
									aria-pressed={data.schoolYear.done.includes(`${c.id}:${item.key}`)}
								>
									<span aria-hidden="true">
										{data.schoolYear.done.includes(`${c.id}:${item.key}`) ? '✅' : '⬜'}
									</span>
									<span>{item.label}</span>
								</button>
							</form>
						</li>
					{/each}
				</ul>
			{/each}
		</section>
	{/if}

	<section class="card" id="von-hand" aria-labelledby="von-hand-h">
		<h2 id="von-hand-h" class="text-lg font-bold">Stundenplan von Hand und Hort</h2>
		<p class="hint mb-3 text-sm text-muted">
			Für Schulen ohne WebUntis, und für Hort- oder Betreuungszeiten. Stunden von Hand zählen wie
			WebUntis-Stunden (Losgehzeit, Mitbringliste) – an Ferien und Feiertagen nicht.
		</p>
		{#if at === 'manual'}{@render feedback()}{/if}
		<form
			method="POST"
			action="?/addEntry"
			class="flex flex-col gap-3"
			{@attach enhanced(from('manual'))}
		>
			<div class="grid gap-3 sm:grid-cols-2">
				<label>
					<span class="label">Kind</span>
					<select class="input" name="memberId" required>
						{#each children as c (c.id)}
							<option value={c.id}>{c.displayName}</option>
						{/each}
					</select>
				</label>
				<fieldset>
					<legend class="label">Art</legend>
					<div class="flex gap-2">
						<label class="chip min-h-10 px-3">
							<input
								type="radio"
								name="kind"
								value="lesson"
								bind:group={entryKind}
								class="sr-only"
							/>Unterricht
						</label>
						<label class="chip min-h-10 px-3">
							<input
								type="radio"
								name="kind"
								value="care"
								bind:group={entryKind}
								class="sr-only"
							/>Hort
						</label>
					</div>
				</fieldset>
			</div>
			<fieldset>
				<legend class="label">Tage</legend>
				<div class="flex flex-wrap gap-2" role="group" aria-label="Schultage">
					{#each WD as d, i (d)}
						<label class="chip min-h-10 px-3">
							<input type="checkbox" name="weekday" value={i + 1} class="sr-only" />{d}
						</label>
					{/each}
				</div>
			</fieldset>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
				<label>
					<span class="label">Beginn</span>
					<input class="input" type="time" name="start" required />
				</label>
				<label>
					<span class="label">Ende</span>
					<input class="input" type="time" name="end" required />
				</label>
				{#if entryKind === 'lesson'}
					<label class="col-span-2 sm:col-span-1">
						<span class="label">Fach</span>
						<input class="input" name="subject" maxlength="40" autocomplete="off" required />
					</label>
				{/if}
			</div>
			<div class="grid grid-cols-2 gap-3">
				<label>
					<span class="label">Gültig ab (optional)</span>
					<input class="input" type="date" name="validFrom" />
				</label>
				<label>
					<span class="label">Gültig bis (optional)</span>
					<input class="input" type="date" name="validUntil" />
				</label>
			</div>
			<p class="hint -mt-1 text-xs text-muted">
				Zum neuen Schuljahr: den neuen Plan „ab“ dem ersten Schultag eintragen, beim alten das „bis“
				– dann wechselt er von selbst.
			</p>
			<button class="btn-primary w-full sm:w-auto sm:self-start">Eintragen</button>
		</form>
		{#each children.filter((c) => data.timetable.some((e) => e.memberId === c.id)) as c (c.id)}
			<h3 class="mt-4 font-semibold">{c.displayName}</h3>
			<ul class="divide-y divide-line" aria-label="Plan von {c.displayName}">
				{#each data.timetable.filter((e) => e.memberId === c.id) as e (e.id)}
					<li class="flex items-center gap-2 py-1 text-sm">
						<span class="w-8 font-semibold">{WD[e.weekday - 1]}</span>
						<span class="tabular-nums">{e.start}–{e.end}</span>
						<span class="grow">
							{e.kind === 'care' ? '🏡 ' : ''}{e.subject}
							{#if e.validFrom || e.validUntil}
								<span class="text-xs text-muted">
									{e.validFrom ? `ab ${shortDay(e.validFrom)}` : ''}
									{e.validUntil ? `bis ${shortDay(e.validUntil)}` : ''}
								</span>
							{/if}
						</span>
						<form method="POST" action="?/removeEntry" {@attach enhanced(from('manual'))}>
							<input type="hidden" name="id" value={e.id} />
							<button
								class="btn-ghost px-3"
								aria-label="{e.subject} am {WD[e.weekday - 1]} löschen"
							>
								Löschen
							</button>
						</form>
					</li>
				{/each}
			</ul>
		{/each}
	</section>

	<section class="card">
		<h2 class="mb-1 text-lg font-bold">
			{data.accounts.length ? 'Weitere Schule verbinden' : 'Mit WebUntis verbinden'}
		</h2>
		<p class="mb-3 text-sm text-muted">
			{#if !data.accounts.length}Noch kein Stundenplan verbunden.{/if}
			Ihr braucht den Zugang, mit dem ihr euch in der Untis-App oder auf webuntis.com anmeldet (Eltern-
			oder Schülerzugang). Das Passwort liegt verschlüsselt in FamHub.
		</p>
		{#if at === 'connect'}{@render feedback()}{/if}
		<h3 class="mb-2 font-semibold">1. Schule finden</h3>
		<form
			method="POST"
			action="?/search"
			class="flex items-end gap-2"
			{@attach enhanced(from('connect', { reset: false }))}
		>
			<label class="min-w-0 grow">
				<span class="label">Schule suchen</span>
				<input
					class="input"
					name="query"
					type="search"
					placeholder="z. B. Goetheschule Mainz"
					value={form && 'query' in form ? form.query : ''}
					autocomplete="off"
					enterkeyhint="search"
				/>
			</label>
			<button class="btn-secondary"><Search class="size-4" aria-hidden="true" />Suchen</button>
		</form>

		<form
			method="POST"
			action="?/connect"
			class="mt-4 flex flex-col gap-3"
			{@attach enhanced(from('connect'))}
		>
			{#if schools?.length}
				<fieldset class="flex flex-col gap-1">
					<legend class="label">Gefundene Schulen</legend>
					{#each schools as s, i (`${s.server}|${s.school}`)}
						<label
							class="flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-line p-3 has-checked:border-accent"
						>
							<input
								type="radio"
								name="pick"
								value="{s.server}|{s.school}|{s.name}"
								checked={i === 0}
								class="mt-1"
							/>
							<span>
								<span class="block font-semibold">{s.name}</span>
								{#if s.address}<span class="block text-xs text-muted">{s.address}</span>{/if}
							</span>
						</label>
					{/each}
				</fieldset>
			{:else}
				<label>
					<span class="label">… oder WebUntis-Adresse einfügen</span>
					<input
						class="input"
						name="url"
						type="url"
						placeholder="https://….webuntis.com/WebUntis/?school=…"
						autocomplete="url"
					/>
				</label>
			{/if}
			<h3 class="font-semibold">2. Anmelden</h3>
			<div class="grid gap-3 sm:grid-cols-2">
				<label>
					<span class="label">Benutzername</span>
					<input
						class="input"
						name="username"
						autocomplete="off"
						autocapitalize="none"
						spellcheck="false"
						enterkeyhint="next"
						required
						value={kept?.username ?? ''}
					/>
				</label>
				<label>
					<span class="label">Passwort</span>
					<input
						class="input"
						name="password"
						type="password"
						autocomplete="off"
						enterkeyhint="go"
						required
					/>
				</label>
			</div>
			<button class="btn-primary w-full sm:w-auto sm:self-start">Verbinden</button>
		</form>
		<p class="hint mt-3 text-sm text-muted">
			FamHub nutzt dieselbe Schnittstelle wie die WebUntis-Webseite. Untis bietet dafür keine
			offizielle Schnittstelle für Familien an – sollte sich etwas ändern, kann der Abgleich
			ausfallen.
		</p>
	</section>
{/if}

{#snippet feedback()}
	<FormError {form} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
