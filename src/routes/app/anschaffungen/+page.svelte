<script lang="ts">
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { enhanced } from '#lib/forms.js';
	import { dropParam } from '#lib/drop-param.js';
	import FormError from '#lib/components/FormError.svelte';
	import Fold from '#lib/components/Fold.svelte';
	import Disclose from '#lib/components/Disclose.svelte';
	import Sheet from '#lib/components/Sheet.svelte';
	import {
		MAX_MODELS,
		amortization,
		bestModel,
		bundleTotal,
		monthsText,
		savingsTotal
	} from '#lib/acquisitions.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const money = (cents: number) =>
		(cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	const input = (cents: number | null) =>
		cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
	const dayFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
	const day = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
	const SOURCE: Record<string, string> = {
		page: 'Shopseite',
		offer: 'Prospekt',
		manual: 'von Hand',
		ai: 'KI-Suche'
	};

	const planning = $derived(data.acquisitions.filter((a) => a.status === 'planning'));
	const bought = $derived(data.acquisitions.filter((a) => a.status === 'bought'));

	type Acq = (typeof data.acquisitions)[number];
	const totalOf = (a: Acq) => bundleTotal(a.parts);
	const amortOf = (a: Acq) =>
		amortization(totalOf(a).cents, savingsTotal(a.savings), a.runningMonthlyCents);
	function summaryOf(a: Acq) {
		const t = totalOf(a);
		const price = t.cents ? `${t.complete ? '' : 'ab '}${money(t.cents)}` : 'noch kein Preis';
		const m = amortOf(a).months;
		return m ? `${price} · rechnet sich ${monthsText(m)}` : price;
	}

	let creating = $state(false);
	let openMap = $state<Record<string, boolean>>({});
	// „＋“ unten rechts: ?neu=anschaffung öffnet das Fenster – nur beim Hinkommen, nicht nach dem Speichern
	afterNavigate(() => {
		if (page.url.searchParams.get('neu') !== 'anschaffung') return;
		creating = true;
		dropParam('neu');
	});
</script>

<svelte:head><title>Anschaffungen · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold">🛍️ Anschaffungen</h1>
	<button class="btn-secondary" onclick={() => (creating = true)} data-testid="acq-new">
		＋ Neue Anschaffung
	</button>
</div>
<p class="hint text-muted">
	Größere Käufe planen: je Komponente bis zu {MAX_MODELS} Modelle, deren Preise FamHub alle paar Stunden
	prüft – von der Produktseite (Link eintragen) und aus den Prospekten. Pakete wie ein NAS mit Festplatten
	bekommen mehrere Komponenten. Aus Zweck, wegfallenden Abos und laufenden Kosten rechnet FamHub grob,
	wann sich der Kauf bezahlt macht. Nur für Eltern.
</p>

{#if !creating}<FormError {form} />{/if}
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<Sheet bind:open={creating} title="Neue Anschaffung" testid="acq-create-sheet">
	<FormError {form} />
	<form
		method="POST"
		action="?/add"
		class="space-y-3"
		{@attach enhanced(() => async ({ result, update }) => {
			await update();
			if (result.type === 'success') creating = false;
		})}
	>
		<div>
			<label class="label" for="acq-name">Was wollt ihr anschaffen?</label>
			<input
				class="input"
				id="acq-name"
				name="name"
				required
				maxlength="60"
				placeholder="Waschmaschine, NAS …"
			/>
		</div>
		<div>
			<label class="label" for="acq-purpose">Wofür? (optional)</label>
			<input
				class="input"
				id="acq-purpose"
				name="purpose"
				maxlength="300"
				placeholder="Fotos nicht mehr in der Cloud, alte Maschine ist kaputt …"
			/>
		</div>
		<button class="btn-primary" data-testid="acq-add">Anlegen</button>
	</form>
</Sheet>

{#if !planning.length}
	<p class="card text-muted" data-testid="acq-empty">
		Noch nichts geplant. Tippt auf „＋ Neue Anschaffung“ – zum Beispiel eine Waschmaschine oder ein
		NAS mit Festplatten.
	</p>
{/if}

{#each planning as a (a.id)}
	<Fold
		title={a.name}
		summary={summaryOf(a)}
		id="a-{a.id}"
		testid="acquisition"
		bind:open={
			() => openMap[a.id] ?? (planning.length === 1 || form?.id === a.id),
			(v) => (openMap[a.id] = v)
		}
	>
		{#if a.purpose || a.purposes.length}
			<div class="space-y-1">
				{#if a.purpose}<p><span class="text-muted">Zweck:</span> {a.purpose}</p>{/if}
				{#if a.purposes.length}
					<ul class="flex flex-wrap gap-2" aria-label="Erkannte Zwecke">
						{#each a.purposes as p (p)}
							<li class="rounded-full bg-accent-soft px-3 py-1 text-sm">{p}</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}

		{#each a.parts as part (part.id)}
			<section class="space-y-2" data-testid="acq-part">
				{#if a.parts.length > 1}
					<h3 class="font-semibold">
						{part.quantity > 1 ? `${part.quantity}× ` : ''}{part.name}
					</h3>
				{/if}
				{#if part.models.length}
					<ul class="divide-y divide-line">
						{#each part.models as m (m.id)}
							<li class="space-y-1 py-2" data-testid="acq-model">
								<p class="flex flex-wrap items-baseline gap-x-2">
									<strong>{m.name}</strong>
									{#if m.priceCents !== null}
										<span class="text-lg font-bold" data-testid="acq-price">
											{money(m.priceCents)}
										</span>
										<span class="text-sm text-muted">
											{SOURCE[m.priceSource ?? ''] ?? ''}{m.shop ? ` · ${m.shop}` : ''}
										</span>
									{:else}
										<span class="text-sm text-muted">noch kein Preis</span>
									{/if}
									{#if m.chosen}
										<span class="rounded-full bg-accent-soft px-2 text-sm">✓ gewählt</span>
									{:else if part.models.length > 1 && bestModel(part.models)?.id === m.id}
										<span class="rounded-full bg-success-soft px-2 text-sm text-success">
											günstigstes
										</span>
									{/if}
								</p>
								{#if m.lowestCents !== null && m.lowestOn && m.lowestCents !== m.priceCents}
									<p class="text-sm text-muted">
										Tiefstpreis {money(m.lowestCents)} am {day(m.lowestOn)}
									</p>
								{/if}
								{#if m.alertBelowCents !== null}
									<p class="text-sm text-muted">🔔 Meldung unter {money(m.alertBelowCents)}</p>
								{/if}
								{#if m.checkError}
									<p class="text-sm text-warn">{m.checkError}</p>
								{/if}
								{#if m.offers.length}
									<ul class="text-sm" aria-label="Prospekt-Angebote für {m.name}">
										{#each m.offers as o (o.retailer + o.priceCents)}
											<li>
												🏷️ {o.retailer}: <strong>{money(o.priceCents)}</strong>{o.oldPriceCents
													? ` statt ${money(o.oldPriceCents)}`
													: ''}{o.until ? ` · bis ${day(o.until.slice(0, 10))}` : ''}
											</li>
										{/each}
									</ul>
								{/if}
								<div class="flex flex-wrap items-center gap-2">
									{#if m.url}
										<a class="underline" href={m.url} target="_blank" rel="noopener noreferrer">
											Zum Shop ↗
										</a>
									{/if}
									{#if part.models.length > 1}
										<form method="POST" action="?/choose" {@attach enhanced()}>
											<input type="hidden" name="id" value={m.id} />
											<button
												class="btn-ghost text-sm"
												aria-label="{m.chosen ? 'Doch offen' : 'Dieses nehmen'}: {m.name}"
											>
												{m.chosen ? 'Doch offen' : 'Dieses nehmen'}
											</button>
										</form>
									{/if}
									<Disclose label="Bearbeiten" testid="acq-model-edit">
										<form
											method="POST"
											action="?/updateModel"
											class="grid gap-2 sm:grid-cols-2"
											{@attach enhanced()}
										>
											<input type="hidden" name="id" value={m.id} />
											<div>
												<label class="label" for="mn-{m.id}">Modell</label>
												<input
													class="input"
													id="mn-{m.id}"
													name="name"
													value={m.name}
													required
													maxlength="80"
												/>
											</div>
											<div>
												<label class="label" for="mu-{m.id}">Link zur Produktseite</label>
												<input
													class="input"
													id="mu-{m.id}"
													name="url"
													type="url"
													value={m.url ?? ''}
												/>
											</div>
											<div>
												<label class="label" for="mp-{m.id}">Preis von Hand (€)</label>
												<input
													class="input"
													id="mp-{m.id}"
													name="price"
													inputmode="decimal"
													value={input(m.priceCents)}
												/>
											</div>
											<div>
												<label class="label" for="ma-{m.id}">Melden unter (€)</label>
												<input
													class="input"
													id="ma-{m.id}"
													name="alertBelow"
													inputmode="decimal"
													value={input(m.alertBelowCents)}
												/>
											</div>
											<button class="btn-primary sm:col-span-2 sm:justify-self-start">
												Speichern
											</button>
										</form>
										<form method="POST" action="?/removeModel" class="mt-2" {@attach enhanced()}>
											<input type="hidden" name="id" value={m.id} />
											<button
												class="btn-ghost text-sm text-danger"
												aria-label="Modell entfernen: {m.name}"
											>
												Modell entfernen
											</button>
										</form>
									</Disclose>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
				{#if part.offers.length}
					<p class="text-sm" data-testid="acq-part-offers">
						In Prospekten zu „{part.name}“:
						{part.offers
							.map((o) => `${o.title} bei ${o.retailer} für ${money(o.priceCents)}`)
							.join(' · ')}
					</p>
				{/if}
				{#if part.models.length < MAX_MODELS}
					<Disclose
						label="Modell hinzufügen"
						testid="acq-model-add"
						bind:open={
							() => openMap[`m-${part.id}`] ?? part.models.length === 0,
							(v) => (openMap[`m-${part.id}`] = v)
						}
					>
						<form
							method="POST"
							action="?/addModel"
							class="grid gap-2 sm:grid-cols-3"
							{@attach enhanced()}
						>
							<input type="hidden" name="partId" value={part.id} />
							<input type="hidden" name="id" value={a.id} />
							<div>
								<label class="label" for="nm-{part.id}">Modell</label>
								<input
									class="input"
									id="nm-{part.id}"
									name="name"
									required
									maxlength="80"
									placeholder="Bosch WGG14400"
								/>
							</div>
							<div>
								<label class="label" for="nu-{part.id}">Link zur Produktseite (optional)</label>
								<input
									class="input"
									id="nu-{part.id}"
									name="url"
									type="url"
									placeholder="https://…"
								/>
							</div>
							<div>
								<label class="label" for="np-{part.id}">Preis (€, optional)</label>
								<input
									class="input"
									id="np-{part.id}"
									name="price"
									inputmode="decimal"
									placeholder="499,00"
								/>
							</div>
							<button class="btn-primary sm:col-span-3 sm:justify-self-start">
								Modell speichern
							</button>
						</form>
					</Disclose>
				{/if}
				{#if a.parts.length > 1}
					<Disclose label="Komponente bearbeiten">
						<form
							method="POST"
							action="?/updatePart"
							class="flex flex-wrap items-end gap-2"
							{@attach enhanced()}
						>
							<input type="hidden" name="id" value={part.id} />
							<div>
								<label class="label" for="pn-{part.id}">Komponente</label>
								<input
									class="input"
									id="pn-{part.id}"
									name="name"
									value={part.name}
									required
									maxlength="60"
								/>
							</div>
							<div class="w-24">
								<label class="label" for="pq-{part.id}">Stück</label>
								<input
									class="input"
									id="pq-{part.id}"
									name="quantity"
									type="number"
									min="1"
									max="99"
									value={part.quantity}
								/>
							</div>
							<button class="btn-primary">Speichern</button>
						</form>
						<form method="POST" action="?/removePart" class="mt-2" {@attach enhanced()}>
							<input type="hidden" name="id" value={part.id} />
							<button
								class="btn-ghost text-sm text-danger"
								aria-label="Komponente entfernen: {part.name}"
							>
								Komponente entfernen
							</button>
						</form>
					</Disclose>
				{/if}
			</section>
		{/each}

		<Disclose
			label={a.parts.length > 1
				? 'Komponente hinzufügen'
				: 'Zum Paket machen (Komponente hinzufügen)'}
			testid="acq-part-add"
		>
			<form
				method="POST"
				action="?/addPart"
				class="flex flex-wrap items-end gap-2"
				{@attach enhanced()}
			>
				<input type="hidden" name="acquisitionId" value={a.id} />
				<input type="hidden" name="id" value={a.id} />
				<div>
					<label class="label" for="pn-new-{a.id}">Komponente</label>
					<input
						class="input"
						id="pn-new-{a.id}"
						name="name"
						required
						maxlength="60"
						placeholder="Festplatte"
					/>
				</div>
				<div class="w-24">
					<label class="label" for="pq-new-{a.id}">Stück</label>
					<input
						class="input"
						id="pq-new-{a.id}"
						name="quantity"
						type="number"
						min="1"
						max="99"
						value="1"
					/>
				</div>
				<button class="btn-primary">Hinzufügen</button>
			</form>
		</Disclose>

		<section class="space-y-2 rounded-xl bg-raised p-3" data-testid="acq-amortization">
			<h3 class="font-semibold">Rechnet sich das?</h3>
			{#if a.savings.length}
				<ul class="space-y-1 text-sm">
					{#each a.savings as s, i (i)}
						<li class="flex flex-wrap items-center gap-2" data-testid="acq-saving">
							<span>{s.label}</span>
							<strong>{money(s.monthlyCents)}/Monat</strong>
							<span class="text-muted">
								{s.source === 'ai'
									? 'KI'
									: s.source === 'rule'
										? 'Faustregel'
										: 'von Hand'}{s.contract ? ' · aus den Verträgen' : ''}
							</span>
							<form method="POST" action="?/removeSaving" {@attach enhanced()}>
								<input type="hidden" name="id" value={a.id} />
								<input type="hidden" name="index" value={i} />
								<button class="btn-ghost px-2 text-sm" aria-label="Einsparung entfernen: {s.label}">
									✕
								</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			{#if a.runningMonthlyCents}
				<p class="text-sm">Laufende Kosten: {money(a.runningMonthlyCents)}/Monat</p>
			{/if}
			<p data-testid="acq-amort-text">
				{#if amortOf(a).months}
					Spart netto <strong>{money(amortOf(a).netMonthlyCents)}</strong> im Monat – bei
					{money(totalOf(a).cents)} bezahlt sich der Kauf
					<strong>{monthsText(amortOf(a).months ?? 0)}</strong>.
				{:else if a.savings.length || a.runningMonthlyCents}
					Über Einsparungen rechnet sich der Kauf so nicht.
				{:else}
					Noch keine Einsparungen eingetragen.
				{/if}
			</p>
			{#if a.aiNote}<p class="text-sm text-muted" data-testid="acq-ai-note">{a.aiNote}</p>{/if}
			<div class="flex flex-wrap items-center gap-2">
				<form method="POST" action="?/purpose" {@attach enhanced()}>
					<input type="hidden" name="id" value={a.id} />
					<button class="btn-secondary" data-testid="acq-purpose">
						{data.ai ? '✨ Zweck und Einsparung erkennen' : 'Zweck einschätzen'}
					</button>
				</form>
				<Disclose label="Einsparung eintragen">
					<form
						method="POST"
						action="?/addSaving"
						class="flex flex-wrap items-end gap-2"
						{@attach enhanced()}
					>
						<input type="hidden" name="id" value={a.id} />
						<div>
							<label class="label" for="sl-{a.id}">Was fällt weg?</label>
							<input
								class="input"
								id="sl-{a.id}"
								name="label"
								required
								maxlength="80"
								placeholder="Cloud-Speicher"
							/>
						</div>
						<div class="w-32">
							<label class="label" for="sm-{a.id}">€ im Monat</label>
							<input
								class="input"
								id="sm-{a.id}"
								name="monthly"
								inputmode="decimal"
								required
								placeholder="9,99"
							/>
						</div>
						<button class="btn-primary">Eintragen</button>
					</form>
				</Disclose>
			</div>
		</section>

		<div class="flex flex-wrap items-center gap-2 border-t border-line pt-3">
			<form method="POST" action="?/check" {@attach enhanced()}>
				<input type="hidden" name="id" value={a.id} />
				<button class="btn-secondary" data-testid="acq-check">Preise jetzt prüfen</button>
			</form>
			{#if data.webSearch}
				<form method="POST" action="?/search" {@attach enhanced()}>
					<input type="hidden" name="id" value={a.id} />
					<button class="btn-secondary" disabled={!!a.searchingAt} data-testid="acq-search">
						{a.searchingAt ? '🔎 KI sucht …' : '🔎 Preise mit KI suchen'}
					</button>
				</form>
			{/if}
			<Disclose label="Gekauft" testid="acq-bought">
				<form
					method="POST"
					action="?/bought"
					class="flex flex-wrap items-end gap-2"
					{@attach enhanced()}
				>
					<input type="hidden" name="id" value={a.id} />
					<div>
						<label class="label" for="bd-{a.id}">Am</label>
						<input class="input" id="bd-{a.id}" name="boughtOn" type="date" />
					</div>
					<div class="w-36">
						<label class="label" for="bp-{a.id}">Bezahlt (€)</label>
						<input
							class="input"
							id="bp-{a.id}"
							name="price"
							inputmode="decimal"
							placeholder={input(totalOf(a).cents || null)}
						/>
					</div>
					<label class="flex min-h-11 items-center gap-2">
						<input type="checkbox" name="toAppliances" checked /> In die Geräte-Akte
					</label>
					<button class="btn-primary">Als gekauft vermerken</button>
				</form>
			</Disclose>
			<Disclose label="Bearbeiten">
				<form
					method="POST"
					action="?/update"
					class="grid gap-2 sm:grid-cols-3"
					{@attach enhanced()}
				>
					<input type="hidden" name="id" value={a.id} />
					<div>
						<label class="label" for="en-{a.id}">Name</label>
						<input
							class="input"
							id="en-{a.id}"
							name="name"
							value={a.name}
							required
							maxlength="60"
						/>
					</div>
					<div>
						<label class="label" for="ep-{a.id}">Zweck</label>
						<input
							class="input"
							id="ep-{a.id}"
							name="purpose"
							value={a.purpose ?? ''}
							maxlength="300"
						/>
					</div>
					<div>
						<label class="label" for="er-{a.id}">Laufende Kosten (€/Monat)</label>
						<input
							class="input"
							id="er-{a.id}"
							name="running"
							inputmode="decimal"
							value={input(a.runningMonthlyCents || null)}
						/>
					</div>
					<button class="btn-primary sm:justify-self-start">Speichern</button>
				</form>
				<form method="POST" action="?/remove" class="mt-2" {@attach enhanced()}>
					<input type="hidden" name="id" value={a.id} />
					<button
						class="btn-ghost text-sm text-danger"
						aria-label="Anschaffung entfernen: {a.name}"
					>
						Anschaffung entfernen
					</button>
				</form>
			</Disclose>
		</div>
	</Fold>
{/each}

{#if bought.length}
	<Fold
		title="Gekauft"
		summary="{bought.length} {bought.length === 1 ? 'Anschaffung' : 'Anschaffungen'}"
		testid="acq-bought-list"
	>
		<ul class="divide-y divide-line">
			{#each bought as a (a.id)}
				<li class="flex flex-wrap items-center justify-between gap-2 py-2">
					<span>
						<strong>{a.name}</strong>
						<span class="text-sm text-muted">
							{a.boughtOn ? `am ${day(a.boughtOn)}` : ''}{a.boughtCents
								? ` · ${money(a.boughtCents)}`
								: ''}
						</span>
					</span>
					<form method="POST" action="?/reopen" {@attach enhanced()}>
						<input type="hidden" name="id" value={a.id} />
						<button class="btn-ghost text-sm" aria-label="Wieder öffnen: {a.name}">
							Wieder öffnen
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</Fold>
{/if}
