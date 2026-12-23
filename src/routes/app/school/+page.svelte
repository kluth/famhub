<script lang="ts">
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Search from '@lucide/svelte/icons/search';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import Timetable from '#lib/components/Timetable.svelte';
	import { isUnusual, schoolDay, schoolDayText } from '#lib/school.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const children = $derived(data.people.filter((p) => p.role === 'child'));
	const linked = $derived(
		data.links
			.map((l) => ({ ...l, person: data.people.find((p) => p.id === l.memberId) }))
			.filter((l) => !!l.person)
	);
	let shown = $state<string | null>(null);
	const current = $derived(linked.find((l) => l.memberId === shown) ?? linked[0] ?? null);
	const lessons = $derived(
		current ? data.lessons.filter((l) => l.memberId === current.memberId) : []
	);
	const kept = $derived(form && 'values' in form ? form.values : undefined);
	const schools = $derived.by(() => {
		if (form && 'schools' in form) return form.schools;
		const [server, school, name] = (kept?.pick ?? '').split('|');
		return server && school ? [{ server, school, name: name ?? school, address: null }] : null;
	});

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

<h1 class="text-2xl font-bold">Stundenplan</h1>
<p class="text-sm text-muted">
	Aus WebUntis, mit Ausfällen und Vertretungen. FamHub gleicht tagsüber alle halbe Stunde ab und
	sagt den Eltern Bescheid, wenn sich für heute oder morgen etwas ändert.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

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
			<form method="POST" action="?/refresh" {@attach enhanced()}>
				<button class="btn-ghost" aria-label="Stundenplan aktualisieren">
					<RefreshCw class="size-4" aria-hidden="true" />Aktualisieren
				</button>
			</form>
		</div>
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
		<Timetable {lessons} days={data.days} today={data.today} />
	</section>
{:else if !isParent}
	<p class="card text-muted">Noch kein Stundenplan verbunden. Das richten die Eltern ein.</p>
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

			<h3 class="mt-4 mb-2 font-semibold">Wessen Stundenplan?</h3>
			{#if !children.length}
				<p class="text-sm text-muted">Legt zuerst die Kinder unter „Familie“ an.</p>
			{/if}
			<ul class="flex flex-col gap-2">
				{#each children as c (c.id)}
					<li>
						<form
							method="POST"
							action="?/link"
							class="flex flex-wrap items-end gap-2"
							{@attach enhanced()}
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
				<p class="mt-2 text-xs text-muted">
					Dieses Konto sieht nur Klassenpläne. Mit dem Schüler- oder Elternzugang aus der Untis-App
					zeigt FamHub den persönlichen Plan mit Kursen.
				</p>
			{/if}
			<form method="POST" action="?/disconnect" class="mt-4" {@attach enhanced()}>
				<input type="hidden" name="id" value={a.id} />
				<button class="btn-ghost text-danger">Schulkonto entfernen</button>
			</form>
		</section>
	{/each}

	<section class="card">
		<h2 class="mb-1 text-lg font-bold">
			{data.accounts.length ? 'Weitere Schule verbinden' : 'Mit WebUntis verbinden'}
		</h2>
		<p class="mb-3 text-sm text-muted">
			Ihr braucht den Zugang, mit dem ihr euch in der Untis-App oder auf webuntis.com anmeldet
			(Eltern- oder Schülerzugang). Das Passwort liegt verschlüsselt in FamHub.
		</p>
		<form method="POST" action="?/search" class="flex items-end gap-2" {@attach enhanced()}>
			<label class="grow">
				<span class="label">Schule suchen</span>
				<input
					class="input"
					name="query"
					placeholder="Name der Schule und Ort"
					value={form && 'query' in form ? form.query : ''}
					autocomplete="off"
				/>
			</label>
			<button class="btn-secondary"><Search class="size-4" aria-hidden="true" />Suchen</button>
		</form>

		<form method="POST" action="?/connect" class="mt-4 flex flex-col gap-3" {@attach enhanced()}>
			{#if schools?.length}
				<fieldset class="flex flex-col gap-1">
					<legend class="label">Gefundene Schulen</legend>
					{#each schools as s, i (`${s.server}|${s.school}`)}
						<label class="flex items-start gap-2 rounded-lg border border-line p-2">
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
					/>
				</label>
			{/if}
			<div class="grid gap-3 sm:grid-cols-2">
				<label>
					<span class="label">Benutzername</span>
					<input
						class="input"
						name="username"
						autocomplete="off"
						required
						value={kept?.username ?? ''}
					/>
				</label>
				<label>
					<span class="label">Passwort</span>
					<input class="input" name="password" type="password" autocomplete="off" required />
				</label>
			</div>
			<button class="btn-primary self-start">Verbinden</button>
		</form>
		<p class="mt-3 text-xs text-muted">
			FamHub nutzt dieselbe Schnittstelle wie die WebUntis-Webseite. Untis bietet dafür keine
			offizielle Schnittstelle für Familien an – sollte sich etwas ändern, kann der Abgleich
			ausfallen.
		</p>
	</section>
{/if}
