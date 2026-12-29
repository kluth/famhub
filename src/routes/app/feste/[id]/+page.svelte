<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { RSVP } from '#lib/party.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const party = $derived(data.party);
	const keep =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
	let copied = $state('');
	async function share(name: string, link: string) {
		const text = `Einladung zu „${party.title}“ (${party.label}): Bitte hier zu- oder absagen – ${link}`;
		if (navigator.share) {
			try {
				await navigator.share({ title: party.title, text });
				return;
			} catch {
				/* abgebrochen: dann kopieren */
			}
		}
		await navigator.clipboard?.writeText(text).catch(() => {});
		copied = name;
	}
</script>

<svelte:head><title>{party.title} · Feste · FamHub</title></svelte:head>

<BackLink href="/app/feste" label="Feste" />
<h1 class="text-2xl font-bold">🎉 {party.title}</h1>
<p class="text-muted" data-testid="party-when">
	{party.label}{party.startTime ? ` · ${party.startTime}` : ''}{party.endTime
		? `–${party.endTime}`
		: ''}{party.place ? ` · ${party.place}` : ''}
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#if party.cleanedAt}
	<p class="card text-muted" data-testid="party-cleaned">
		Gastdaten gelöscht – {party.guestCount ?? 0} Kinder waren da.
	</p>
{:else}
	<section class="space-y-2 card" aria-labelledby="sum-h" data-testid="party-summary">
		<h2 id="sum-h" class="text-lg font-bold">Überblick</h2>
		<p data-testid="party-yes">✅ Kommen: {data.summary.yes.join(', ') || '–'}</p>
		{#if data.summary.open.length}<p>⏳ Offen: {data.summary.open.join(', ')}</p>{/if}
		{#if data.summary.no.length}<p>❌ Abgesagt: {data.summary.no.join(', ')}</p>{/if}
		{#if data.summary.allergies.length}
			<p class="alert-warn" data-testid="party-allergies">
				⚠️ Allergien: {data.summary.allergies.join(', ')}
			</p>
		{/if}
		{#if data.summary.noPickup.length}
			<p class="text-warn" data-testid="party-nopickup">
				🚗 Noch ohne Abholer: {data.summary.noPickup.join(', ')}
			</p>
		{/if}
		{#if data.favors}<p data-testid="party-favors">🎁 Mitgebsel: {data.favors}</p>{/if}
		<form method="POST" action="?/list" {@attach enhanced()}>
			<button class="btn-secondary" data-testid="party-list">
				{party.listId ? 'Einkaufsliste öffnen' : 'Einkaufsliste fürs Fest anlegen'}
			</button>
		</form>
	</section>

	<section class="space-y-3 card" aria-labelledby="guests-h">
		<h2 id="guests-h" class="text-lg font-bold">Gäste</h2>
		<ul class="space-y-2">
			{#each data.guests as g (g.id)}
				<li class="rounded-control border border-line bg-raised p-3" data-testid="guest-{g.name}">
					<details>
						<summary class="flex cursor-pointer list-none flex-wrap items-center gap-2">
							<span class="font-semibold">{g.name}</span>
							<span class="text-sm" data-testid="guest-status">
								{g.status.icon}
								{g.status.label}
							</span>
							{#if g.allergies}<span class="text-sm text-warn">⚠️ {g.allergies}</span>{/if}
							{#if g.pickupBy}<span class="text-sm text-muted">
									🚗 {g.pickupBy}{g.pickupAt ? ` ${g.pickupAt}` : ''}
								</span>{/if}
						</summary>
						<div class="mt-3 space-y-3">
							<div class="flex flex-wrap items-center gap-2">
								<button
									type="button"
									class="btn-secondary"
									onclick={() => share(g.name, g.link)}
									aria-label="Einladung für {g.name} teilen"
								>
									Einladung teilen
								</button>
								{#if copied === g.name}<span class="text-sm text-success" role="status">
										Kopiert.
									</span>{/if}
								<input
									class="input grow text-xs"
									readonly
									value={g.link}
									aria-label="Zusage-Link für {g.name}"
									data-testid="guest-link"
								/>
							</div>
							<form
								method="POST"
								action="?/guest"
								class="grid gap-2 sm:grid-cols-2"
								{@attach enhanced(keep)}
							>
								<input type="hidden" name="guestId" value={g.id} />
								<label class="text-sm">
									Zusage
									<select class="input" name="rsvp" value={g.rsvp}>
										{#each Object.entries(RSVP) as [k, v] (k)}<option value={k}>
												{v.icon}
												{v.label}
											</option>{/each}
									</select>
								</label>
								<label class="text-sm">
									Allergien<input
										class="input"
										name="allergies"
										value={g.allergies ?? ''}
										maxlength="120"
									/>
								</label>
								<label class="text-sm">
									Abholer<input
										class="input"
										name="pickupBy"
										value={g.pickupBy ?? ''}
										maxlength="120"
									/>
								</label>
								<label class="text-sm">
									Abholzeit<input
										class="input"
										name="pickupAt"
										type="time"
										value={g.pickupAt ?? ''}
									/>
								</label>
								<label class="text-sm">
									Fahrdienst<input
										class="input"
										name="ride"
										value={g.ride ?? ''}
										maxlength="120"
										placeholder="bringt Paul mit"
									/>
								</label>
								<label class="text-sm">
									Telefon<input
										class="input"
										name="contact"
										value={g.contact ?? ''}
										maxlength="120"
									/>
								</label>
								<label class="text-sm sm:col-span-2">
									Notiz<input class="input" name="note" value={g.note ?? ''} maxlength="120" />
								</label>
								<div class="flex gap-2 sm:col-span-2">
									<button class="btn-primary">Speichern</button>
									<button class="btn-danger" formaction="?/removeGuest" formnovalidate>
										Entfernen
									</button>
								</div>
							</form>
						</div>
					</details>
				</li>
			{:else}
				<li class="text-muted">Noch keine Gäste.</li>
			{/each}
		</ul>
		<form method="POST" action="?/guests" class="space-y-2" {@attach enhanced()}>
			<label class="label" for="guest-names">Gäste hinzufügen (Komma oder je Zeile)</label>
			<textarea class="input" id="guest-names" name="names" rows="2" placeholder="Emma, Paul, Lea"
			></textarea>
			<button class="btn-secondary">Hinzufügen</button>
		</form>
	</section>
{/if}

<section class="space-y-3 card" aria-labelledby="plan-h">
	<h2 id="plan-h" class="text-lg font-bold">Ablauf & Details</h2>
	{#if data.steps.length}
		<ol class="space-y-1" data-testid="party-steps">
			{#each data.steps as s, i (i)}
				<li><span class="font-mono text-muted">{s.time ?? '·'}</span> {s.what}</li>
			{/each}
		</ol>
	{/if}
	<details>
		<summary class="cursor-pointer font-semibold text-accent">Bearbeiten</summary>
		<form method="POST" action="?/save" class="mt-3 space-y-3" {@attach enhanced(keep)}>
			<div>
				<label class="label" for="p-title">Titel</label>
				<input
					class="input"
					id="p-title"
					name="title"
					required
					maxlength="80"
					value={party.title}
				/>
			</div>
			<div class="grid gap-3 sm:grid-cols-3">
				<div>
					<label class="label" for="p-day">Datum</label>
					<input class="input" id="p-day" name="day" type="date" required value={party.day} />
				</div>
				<div>
					<label class="label" for="p-start">Von</label>
					<input
						class="input"
						id="p-start"
						name="startTime"
						type="time"
						value={party.startTime ?? ''}
					/>
				</div>
				<div>
					<label class="label" for="p-end">Bis</label>
					<input class="input" id="p-end" name="endTime" type="time" value={party.endTime ?? ''} />
				</div>
			</div>
			{#if data.children.length}
				<div>
					<label class="label" for="p-for">Für</label>
					<select class="input" id="p-for" name="forMemberId" value={party.forMemberId ?? ''}>
						<option value="">–</option>
						{#each data.children as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
					</select>
				</div>
			{/if}
			<div>
				<label class="label" for="p-place">Ort</label>
				<input class="input" id="p-place" name="place" maxlength="120" value={party.place ?? ''} />
			</div>
			<div>
				<label class="label" for="p-schedule">
					Ablauf (eine Zeile je Punkt, z. B. „15:00 Ankommen“)
				</label>
				<textarea
					class="input"
					id="p-schedule"
					name="schedule"
					rows="5"
					maxlength="2000"
					value={party.schedule}></textarea>
			</div>
			<div>
				<label class="label" for="p-favors">Mitgebsel</label>
				<input
					class="input"
					id="p-favors"
					name="favors"
					maxlength="300"
					value={party.favors ?? ''}
					placeholder="Tütchen mit Seifenblasen"
				/>
			</div>
			<div>
				<label class="label" for="p-note">Notiz</label>
				<textarea
					class="input"
					id="p-note"
					name="note"
					rows="2"
					maxlength="1000"
					value={party.note ?? ''}></textarea>
			</div>
			<button class="btn-primary">Speichern</button>
		</form>
	</details>
</section>

<a
	class="btn-secondary w-full justify-center"
	href="/app/feste/{party.id}/menue"
	data-testid="party-menu"
>
	🍽️ Festmenü, Garplan &amp; Vorbestellungen
</a>

<section class="flex flex-wrap gap-2">
	{#if !party.cleanedAt}
		<p class="w-full text-sm text-muted">
			Gastdaten (Namen, Allergien, Abholer, Telefon) löscht FamHub {party.cleanupOn} von selbst.
		</p>
		<form method="POST" action="?/purge" {@attach enhanced()}>
			<button class="btn-secondary">Gastdaten jetzt löschen</button>
		</form>
	{/if}
	<form method="POST" action="?/delete" {@attach enhanced()}>
		<button class="btn-danger">Fest löschen</button>
	</form>
</section>
