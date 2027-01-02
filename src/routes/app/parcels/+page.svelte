<script lang="ts">
	import SecretPicker from '#lib/components/SecretPicker.svelte';
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import {
		CARRIERS,
		PARCEL_LABEL_MAX,
		STATUS_LABELS,
		expectedText,
		isCarrier,
		type ParcelStatus
	} from '#lib/parcels.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const tz = $derived(data.family?.timezone ?? 'Europe/Berlin');
	const open = $derived(data.parcels.filter((p) => p.status !== 'delivered'));
	const arrived = $derived(data.parcels.filter((p) => p.status === 'delivered'));

	type Parcel = (typeof data.parcels)[number];

	function carrierName(c: string) {
		return isCarrier(c) ? CARRIERS[c].name : c;
	}
	function nameOf(id: string | null) {
		return id ? (data.people.find((p) => p.id === id)?.displayName ?? null) : null;
	}
	/** Rückmeldung erscheint am Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string): SubmitFunction =>
		() => {
			at = key;
		};

	const TONE: Record<string, string> = {
		out: 'text-accent',
		failed: 'text-danger',
		delivered: 'text-success'
	};
</script>

<svelte:head><title>Pakete · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Pakete</h1>
<p class="hint text-sm text-muted">
	Sendungsnummer eintragen, FamHub erkennt den Paketdienst. DHL-Pakete verfolgt FamHub selbst und
	sagt Bescheid, wenn eins in Zustellung ist oder ankommt; bei anderen Diensten gibt es den Link zur
	Sendungsverfolgung.
</p>

{#if at === null}{@render feedback()}{/if}

<section class="card p-0" aria-label="Unterwegs">
	{#if at === 'list'}<div class="px-4 pt-4">{@render feedback()}</div>{/if}
	{#if !open.length}
		<div class="p-4">
			<p class="text-sm font-semibold">Gerade ist kein Paket unterwegs.</p>
			<p class="hint text-sm text-muted">
				Bestellt? Die Sendungsnummer aus der Versandmail unten einfügen.
			</p>
		</div>
	{:else}
		<ul class="divide-y divide-line">
			{#each open as p (p.id)}
				{@render row(p)}
			{/each}
		</ul>
	{/if}
</section>

<section class="card">
	<h2 class="mb-3 text-lg font-bold">Paket hinzufügen</h2>
	<form method="POST" action="?/add" class="flex flex-col gap-3" {@attach enhanced(from('add'))}>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="p-number">Sendungsnummer</label>
				<input
					class="input tabular-nums"
					id="p-number"
					name="number"
					required
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					enterkeyhint="next"
					aria-invalid={(at === 'add' && form?.field === 'number') || undefined}
					aria-describedby={at === 'add' && form?.field === 'number' ? 'number-fehler' : undefined}
				/>
				{#if at === 'add'}<FieldError {form} name="number" />{/if}
			</div>
			<div>
				<label class="label" for="p-carrier">Paketdienst</label>
				<select class="input" id="p-carrier" name="carrier">
					<option value="">Automatisch erkennen</option>
					{#each Object.entries(CARRIERS) as [key, c] (key)}
						<option value={key}>{c.name}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="p-label">Was ist drin? (optional)</label>
				<input
					class="input"
					id="p-label"
					name="label"
					maxlength={PARCEL_LABEL_MAX}
					placeholder="z. B. Winterschuhe"
					enterkeyhint="done"
				/>
			</div>
			<div>
				<label class="label" for="p-member">Für wen? (optional)</label>
				<select class="input" id="p-member" name="memberId">
					<option value="">–</option>
					{#each data.people as m (m.id)}
						<option value={m.id}>{m.avatar} {m.displayName}</option>
					{/each}
				</select>
			</div>
			<label class="flex items-center gap-2 sm:col-span-2">
				<input type="checkbox" name="gift" class="size-5" />
				<span>
					🎁 Geschenk – Inhalt geheim halten (nicht am Tablet, nicht für die beschenkte Person)
				</span>
			</label>
		</div>
		{#if at === 'add'}{@render feedback(['number'])}{/if}
		<SecretPicker members={data.people} me={data.me} />
		<button class="btn-primary w-full sm:w-auto sm:self-start">Hinzufügen</button>
	</form>
</section>

{#if arrived.length}
	<section class="card p-0" aria-label="Angekommen">
		<h2 class="px-4 pt-4 text-lg font-bold">Angekommen</h2>
		<ul class="divide-y divide-line">
			{#each arrived as p (p.id)}
				{@render row(p)}
			{/each}
		</ul>
	</section>
{/if}

{#if isParent}
	<details class="card" open={!data.hasDhlKey && data.parcels.some((p) => p.carrier === 'dhl')}>
		<summary class="flex min-h-11 cursor-pointer items-center font-semibold">
			DHL-Verfolgung {data.hasDhlKey ? '· eingerichtet ✓' : 'einrichten'}
		</summary>
		<div class="mt-3 flex flex-col gap-2 text-sm">
			<p>
				DHL gibt den Stand nur mit einem eigenen, kostenlosen Schlüssel heraus (bis 250 Abfragen am
				Tag – mehr als genug):
			</p>
			<ol class="list-decimal pl-5 text-muted">
				<li>
					Auf
					<a class="underline" href="https://developer.dhl.com/" target="_blank" rel="noopener">
						developer.dhl.com
					</a> kostenlos registrieren.
				</li>
				<li>Unter „My Apps“ eine App anlegen und die API „Shipment Tracking – Unified“ wählen.</li>
				<li>Den „API Key“ der App hier einfügen.</li>
			</ol>
			<form
				method="POST"
				action="?/dhlKey"
				class="flex flex-wrap items-end gap-2"
				{@attach enhanced(from('dhl'))}
			>
				<label class="grow">
					<span class="label">API Key</span>
					<input
						class="input"
						name="key"
						type="password"
						autocomplete="off"
						placeholder={data.hasDhlKey ? '•••••••• (gespeichert)' : ''}
					/>
				</label>
				<button class="btn-secondary">Prüfen & speichern</button>
				{#if data.hasDhlKey}
					<button class="btn-ghost text-danger" name="clear" value="1">Entfernen</button>
				{/if}
			</form>
		</div>
	</details>
	{#if at === 'dhl'}{@render feedback()}{/if}
{/if}

{#snippet row(p: Parcel)}
	<li class="p-4" data-testid="parcel">
		<div class="flex items-start gap-3">
			<span class="text-3xl" aria-hidden="true">{p.gift ? '🎁' : '📦'}</span>
			<div class="min-w-0 grow">
				<p class="font-semibold break-words">
					{p.label ?? `Paket von ${carrierName(p.carrier)}`}
					{#if nameOf(p.memberId)}<span class="font-normal text-muted">
							· für {nameOf(p.memberId)}
						</span>{/if}
				</p>
				<p class="text-sm">
					<span class="font-semibold {TONE[p.status] ?? ''}" data-testid="parcel-status">
						{STATUS_LABELS[p.status as ParcelStatus] ?? p.status}
					</span>
					{#if p.status !== 'delivered' && expectedText(p.expectedFrom, p.expectedTo, tz, data.today, data.tomorrow)}
						<span class="text-muted">
							· erwartet {expectedText(p.expectedFrom, p.expectedTo, tz, data.today, data.tomorrow)}
						</span>
					{/if}
				</p>
				{#if p.statusText}
					<p class="text-sm text-muted">
						{p.statusText}{#if p.location}&nbsp;({p.location}){/if}
					</p>
				{/if}
				{#if p.lastError}<p class="text-sm text-warn">⚠ {p.lastError}</p>{/if}
				<p class="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted">
					<span class="tabular-nums">{carrierName(p.carrier)} · {p.number}</span>
					{#if p.url}
						<a
							class="inline-flex min-h-11 items-center gap-1 text-accent underline"
							href={p.url}
							target="_blank"
							rel="noopener"
						>
							Sendungsverfolgung <ExternalLink class="size-3" aria-hidden="true" />
						</a>
					{/if}
				</p>
			</div>
			<div class="flex shrink-0 flex-col items-end gap-1">
				{#if p.status !== 'delivered'}
					<form method="POST" action="?/delivered" {@attach enhanced(from('list'))}>
						<input type="hidden" name="id" value={p.id} />
						<button class="btn-secondary">
							<Check class="size-4" aria-hidden="true" />Ist da
						</button>
					</form>
				{/if}
				<form method="POST" action="?/remove" {@attach enhanced(from('list'))}>
					<input type="hidden" name="id" value={p.id} />
					<button class="btn-ghost text-danger" aria-label="{p.label ?? p.number} entfernen">
						Entfernen
					</button>
				</form>
			</div>
		</div>
	</li>
{/snippet}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
