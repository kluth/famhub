<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { CONTACT_KINDS, EMERGENCY_NUMBERS, telHref, type ContactKind } from '#lib/health.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const children = $derived(data.people.filter((p) => p.role === 'child'));
	const kindLabel = (k: string) => CONTACT_KINDS[k as ContactKind] ?? k;
	const keep =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>Babysitter · FamHub</title></svelte:head>

<BackLink href="/app/health" label="Gesundheit" />
<h1 class="text-2xl font-bold">Babysitter</h1>
<p class="text-sm text-muted">
	Im Babysitter-Modus zeigt das Tablet auf der Startseite alles Wichtige: Notrufnummern, eure
	Nummern, Hinweise zu jedem Kind, Schlafenszeiten und heutige Medikamente zum Abhaken – ohne
	Anmeldung. Nach der eingestellten Uhrzeit endet der Modus von selbst.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-3 card" aria-labelledby="mode-heading" data-testid="babysitter-mode">
	<h2 id="mode-heading" class="text-lg font-bold">🧸 Tablet-Modus</h2>
	{#if data.until}
		<p class="font-semibold text-accent" data-testid="babysitter-on">Läuft bis {data.until} Uhr.</p>
		{#if isParent}
			<form method="POST" action="?/stop" {@attach enhanced()}>
				<button class="btn-secondary">Jetzt beenden</button>
			</form>
		{/if}
	{:else if isParent}
		<form
			method="POST"
			action="?/start"
			class="flex flex-wrap items-end gap-2"
			{@attach enhanced()}
		>
			<div>
				<label class="label" for="bs-until">Bis wann?</label>
				<input class="input w-36" id="bs-until" name="until" type="time" required value="23:00" />
			</div>
			<button class="btn-primary">Babysitter-Modus starten</button>
		</form>
	{:else}
		<p class="text-sm text-muted">Aus.</p>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="numbers-heading">
	<h2 id="numbers-heading" class="text-lg font-bold">Notfallnummern</h2>
	<ul class="space-y-1 text-sm">
		{#each EMERGENCY_NUMBERS as n (n.phone)}
			<li><strong class="tabular-nums">{n.phone}</strong> – {n.label}</li>
		{/each}
	</ul>
	{#if isParent}
		<form method="POST" action="?/info" class="space-y-3" {@attach enhanced(keep)}>
			<div>
				<label class="label" for="bs-poison">Giftnotruf</label>
				<select class="input" id="bs-poison" name="poisonCentre">
					<option value="">
						{data.suggested
							? `Automatisch: ${data.suggested.name} (${data.suggested.phone})`
							: 'Bitte wählen (oder Bundesland in den Einstellungen setzen)'}
					</option>
					{#each data.centres as c (c.key)}
						<option value={c.key} selected={data.poisonCentre === c.key}>
							{c.name} – {c.phone}
						</option>
					{/each}
				</select>
				<p class="mt-1 text-xs text-muted">
					Liste und Zuständigkeiten vom <a
						class="underline"
						href="https://www.bfr.bund.de/deutsches-produktregister-de-pro/giftinformationszentren-in-deutschland/"
						rel="noopener"
						target="_blank"
					>
						Bundesinstitut für Risikobewertung
					</a>. Für Baden-Württemberg, Bayern, Berlin, Brandenburg und Nordrhein-Westfalen nennt das
					BfR keine Zuständigkeit – dort schlägt FamHub das Zentrum im Land vor.
				</p>
			</div>
			<div>
				<label class="label" for="bs-note">Allgemeine Hinweise</label>
				<textarea
					class="input min-h-28"
					id="bs-note"
					name="note"
					maxlength="1000"
					placeholder="z. B. WLAN, wo Pflaster und Fieberthermometer liegen, was es zu essen gibt"
					>{data.note ?? ''}</textarea
				>
			</div>
			<button class="btn-secondary">Speichern</button>
		</form>
	{/if}
</section>

<section class="card p-0" aria-labelledby="contacts-heading" data-testid="contacts">
	<h2 id="contacts-heading" class="px-4 pt-4 text-lg font-bold">Eure Nummern</h2>
	{#if !data.contacts.length}
		<p class="px-4 pt-2 text-sm text-muted">Noch keine – tragt mindestens eure Handynummern ein.</p>
	{:else}
		<ul class="mt-2 divide-y divide-line">
			{#each data.contacts as c (c.id)}
				<li class="flex items-center gap-3 px-4 py-2.5">
					<span class="min-w-0 grow">
						<span class="block font-semibold">{c.name}</span>
						<span class="text-sm text-muted">
							{kindLabel(c.kind)}{c.note ? ` · ${c.note}` : ''}
						</span>
					</span>
					<a class="font-semibold text-accent tabular-nums" href={telHref(c.phone)}>{c.phone}</a>
					{#if isParent}
						<form method="POST" action="?/removeContact" {@attach enhanced()}>
							<input type="hidden" name="id" value={c.id} />
							<button
								class="btn-ghost min-h-10 px-2 text-sm text-danger"
								aria-label="{c.name} löschen"
							>
								Löschen
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if isParent}
		<form
			method="POST"
			action="?/addContact"
			class="grid gap-3 border-t border-line p-4 sm:grid-cols-2"
			{@attach enhanced()}
		>
			<div>
				<label class="label" for="c-kind">Wer?</label>
				<select class="input" id="c-kind" name="kind">
					{#each Object.entries(CONTACT_KINDS) as [key, label] (key)}
						<option value={key}>{label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="c-name">Name</label>
				<input
					class="input"
					id="c-name"
					name="name"
					required
					maxlength="60"
					placeholder="z. B. Mama"
				/>
			</div>
			<div>
				<label class="label" for="c-phone">Telefon</label>
				<input class="input" id="c-phone" name="phone" type="tel" required maxlength="30" />
			</div>
			<div>
				<label class="label" for="c-note">Hinweis (optional)</label>
				<input
					class="input"
					id="c-note"
					name="note"
					maxlength="80"
					placeholder="z. B. Mo–Fr 8–18 Uhr"
				/>
			</div>
			<div class="sm:col-span-2"><button class="btn-primary">Hinzufügen</button></div>
		</form>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="kids-heading">
	<h2 id="kids-heading" class="text-lg font-bold">Hinweise zu den Kindern</h2>
	{#if !children.length}
		<p class="text-sm text-muted">Noch keine Kinder angelegt.</p>
	{/if}
	{#each children as c (c.id)}
		<form
			method="POST"
			action="?/child"
			class="space-y-2 rounded-control border border-line p-3"
			{@attach enhanced(keep)}
		>
			<input type="hidden" name="memberId" value={c.id} />
			<p class="flex items-center gap-2 font-semibold">
				<Avatar member={c} size="sm" />{c.displayName}
			</p>
			<div class="grid gap-2 sm:grid-cols-[1fr_9rem]">
				<div>
					<label class="label" for="notes-{c.id}">Allergien, Unverträglichkeiten, Wichtiges</label>
					<input
						class="input"
						id="notes-{c.id}"
						name="healthNotes"
						maxlength="300"
						value={c.healthNotes ?? ''}
						placeholder="z. B. Erdnussallergie, schläft mit Kuscheltier Hase"
						disabled={!isParent}
					/>
				</div>
				<div>
					<label class="label" for="bed-{c.id}">Schlafenszeit</label>
					<input
						class="input"
						id="bed-{c.id}"
						name="bedtime"
						type="time"
						value={c.bedtime ?? ''}
						disabled={!isParent}
					/>
				</div>
			</div>
			{#if isParent}<button class="btn-ghost min-h-10 px-3 text-sm">Speichern</button>{/if}
		</form>
	{/each}
</section>
