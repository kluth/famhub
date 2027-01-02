<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import {
		CONTRACT_KINDS,
		NOTICE_PRESETS,
		PAY_EVERY,
		RENEW_PRESETS,
		monthlyCents
	} from '#lib/contracts.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const money = (cents: number) =>
		(cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
	const day = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
	const kindOf = (k: string) => CONTRACT_KINDS.find((x) => x.value === k) ?? CONTRACT_KINDS[5];
	const everyLabel = (m: number) => PAY_EVERY.find((p) => p.months === m)?.label ?? '';
	const nameOf = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? null;
	const stand = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
	const soon = (d: string | null) =>
		!!d && d <= data.today.replace(/-(\d\d)$/, '-31') && d >= data.today;
</script>

<svelte:head><title>Verträge · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">📑 Verträge & Mitgliedschaften</h1>
<p class="hint text-muted">
	Vereine, Abos, Versicherungen: was es kostet, wann es abgebucht wird und bis wann ihr kündigen
	müsst. „Kündigen bis“ steht im Fristenwächter – abgehakt heißt „läuft weiter“, dann erinnert
	FamHub zur nächsten Laufzeit wieder. Nur für Eltern.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<div class="flex flex-wrap items-center justify-between gap-3 card">
	<p class="text-lg" data-testid="contracts-total">
		Zusammen <strong>{money(data.totals.monthCents)}</strong> im Monat ·
		{money(data.totals.yearCents)} im Jahr
	</p>
	{#if data.canResearch && data.contracts.length}
		<form method="POST" action="?/research" {@attach enhanced()}>
			<button class="btn-secondary" disabled={data.researching} data-testid="contracts-research">
				{data.researching ? '🔎 KI recherchiert …' : '🔎 Aktuelle Preise recherchieren'}
			</button>
		</form>
	{/if}
</div>
<p class="hint text-sm text-muted">
	Mit eigenem Anthropic-Schlüssel sucht die KI etwa einmal im Monat die aktuellen Preise eurer Abos,
	Handy- und Stromverträge im Netz und meldet Preiserhöhungen. Euren Beitrag ändert sie nur, wenn
	ihr „Übernehmen“ tippt – alte Verträge laufen oft zum alten Preis weiter.
</p>

<section class="space-y-3 card" aria-labelledby="list-h">
	<h2 id="list-h" class="text-lg font-bold">Laufende Verträge</h2>
	{#if data.contracts.length}
		<ul class="divide-y divide-line">
			{#each data.contracts as c (c.id)}
				<li class="space-y-1 py-3" data-testid="contract">
					<p>
						<strong>{kindOf(c.kind).icon} {c.name}</strong>
						<span class="text-sm text-muted">
							· {money(c.amountCents)}
							{everyLabel(c.everyMonths)}{c.everyMonths > 1
								? ` (${money(monthlyCents(c))} im Monat)`
								: ''}{nameOf(c.memberId) ? ` · für ${nameOf(c.memberId)}` : ''}
						</span>
					</p>
					<p class="text-sm">
						{#if c.cancelledAt}
							<span class="font-semibold">Gekündigt</span>{c.end ? ` – endet am ${day(c.end)}` : ''}
						{:else if c.cancelBy}
							<span class={soon(c.cancelBy) ? 'font-semibold text-warn' : ''}>
								Kündigen bis {day(c.cancelBy)}
							</span>
							· Laufzeit bis {c.end ? day(c.end) : '–'}
						{:else}
							Jederzeit kündbar
						{/if}
						{#if c.note}· {c.note}{/if}
					</p>
					{#if c.researchedAt && (c.researchCents !== null || c.researchNote)}
						<p class="text-sm" data-testid="contract-research">
							🔎 Laut Recherche
							{#if c.researchCents !== null}
								<strong
									class={c.researchCents > c.amountCents
										? 'text-warn'
										: c.researchCents < c.amountCents
											? 'text-success'
											: ''}
								>
									{money(c.researchCents)}
								</strong>{c.researchCents === c.amountCents ? ' – wie gezahlt' : ''}
							{/if}
							<span class="text-muted">
								(Stand {stand.format(c.researchedAt)}){#if c.researchNote}
									· {c.researchNote}{/if}
							</span>
							{#if c.researchUrl}
								· <a
									class="underline"
									href={c.researchUrl}
									target="_blank"
									rel="noopener noreferrer"
								>
									Quelle
								</a>
							{/if}
						</p>
					{/if}
					<div class="flex flex-wrap gap-2">
						{#if c.researchCents !== null && c.researchCents !== c.amountCents && !c.cancelledAt}
							<form method="POST" action="?/applyResearch" {@attach enhanced()}>
								<input type="hidden" name="id" value={c.id} />
								<button
									class="btn-secondary"
									aria-label="Übernehmen: {money(c.researchCents)} für {c.name}"
								>
									Übernehmen: {money(c.researchCents)}
								</button>
							</form>
						{/if}
						{#if !c.cancelledAt}
							<form method="POST" action="?/cancel" {@attach enhanced()}>
								<input type="hidden" name="id" value={c.id} />
								<button class="btn-secondary" aria-label="Gekündigt: {c.name}">Gekündigt</button>
							</form>
						{/if}
						<form method="POST" action="?/remove" {@attach enhanced()}>
							<input type="hidden" name="id" value={c.id} />
							<button class="btn-secondary" aria-label="Entfernen: {c.name}">Entfernen</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Noch keine Verträge eingetragen.</p>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="new-h">
	<h2 id="new-h" class="text-lg font-bold">Neuer Vertrag</h2>
	<form
		method="POST"
		action="?/add"
		class="space-y-3"
		{@attach enhanced()}
		data-testid="contract-new"
	>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="c-name">Name</label>
				<input
					class="input"
					id="c-name"
					name="name"
					required
					maxlength="60"
					placeholder="Turnverein"
				/>
			</div>
			<div>
				<label class="label" for="c-kind">Art</label>
				<select class="input" id="c-kind" name="kind">
					{#each CONTRACT_KINDS as k (k.value)}
						<option value={k.value}>{k.icon} {k.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="c-amount">Beitrag (€)</label>
				<input
					class="input"
					id="c-amount"
					name="amount"
					inputmode="decimal"
					required
					placeholder="12,99"
				/>
			</div>
			<div>
				<label class="label" for="c-every">Abbuchung</label>
				<select class="input" id="c-every" name="everyMonths">
					{#each PAY_EVERY as p (p.months)}
						<option value={p.months}>{p.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="c-ends">Laufzeit bis</label>
				<input class="input" id="c-ends" name="endsOn" type="date" />
			</div>
			<div>
				<label class="label" for="c-notice">Kündigungsfrist</label>
				<select class="input" id="c-notice" name="noticeDays">
					{#each NOTICE_PRESETS as p (p.days)}
						<option value={p.days}>{p.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="c-renew">Ohne Kündigung verlängert er sich</label>
				<select class="input" id="c-renew" name="renewMonths">
					{#each RENEW_PRESETS as p (p.months)}
						<option value={p.months}>{p.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="c-member">Für wen</label>
				<select class="input" id="c-member" name="memberId">
					<option value="">Familie</option>
					{#each data.people as p (p.id)}
						<option value={p.id}>{p.name}</option>
					{/each}
				</select>
			</div>
		</div>
		<div>
			<label class="label" for="c-note">Notiz (Kundennummer, Ansprechpartner …)</label>
			<input class="input" id="c-note" name="note" maxlength="200" />
		</div>
		<button class="btn-primary" data-testid="contract-add">Eintragen</button>
	</form>
</section>
