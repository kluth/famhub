<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import CloudUpload from '@lucide/svelte/icons/cloud-upload';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Tag from '@lucide/svelte/icons/tag';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import { CATEGORIES, categoryInfo } from '#lib/shopping/categories.js';
	import { groupItems } from '#lib/shopping/group.js';
	import { pwa } from '#lib/pwa/client.svelte.js';
	import { applyPending, PENDING_PREFIX, type ShopItem } from '#lib/pwa/outbox.js';
	import SecretPicker from './SecretPicker.svelte';
	import { formatCents, validUntil } from '#lib/shopping/offers.js';
	import { rhythmText } from '#lib/shopping/restock.js';
	import { itemKey } from '#lib/shopping/parse.js';
	import { ruleTerms } from '#lib/shopping/aliases.js';
	import type { ItemPrice, priceTotal } from '#lib/shopping/prices.js';

	type Item = ShopItem;
	type Hint = {
		id: string;
		retailer: string;
		name: string;
		brand: string | null;
		price: number;
		oldPrice: number | null;
		size: string | null;
		validTo: string | null;
		url: string;
	};
	type Price = ItemPrice & {
		offer: Hint | null;
		/** Das Picnic-Produkt hinter dem Preis */
		picnic?: { name: string; pack: string | null } | null;
	};

	let {
		list,
		items,
		suggestions,
		restock = [],
		large = false,
		prices = {},
		total = null,
		offers = null,
		picnicPrices = null,
		aliases = null,
		secret = null,
		submit: makeSubmit
	}: {
		list: { id: string; categoryOrder: string[] };
		items: Item[];
		suggestions: { key: string; name: string; category: string }[];
		/** Laut Kaufrhythmus wieder fällig */
		restock?: {
			key: string;
			name: string;
			everyDays: number;
			sinceDays: number;
			season?: string;
		}[];
		/** Große Bedienelemente fürs Tablet */
		large?: boolean;
		/** Preise und Angebote je offenem Artikel */
		prices?: Record<string, Price>;
		total?: ReturnType<typeof priceTotal> | null;
		offers?: { enabled: boolean; loading: boolean; today: string } | null;
		/** In der App: „Geheim vor …“ im Bearbeiten-Dialog */
		secret?: {
			me: string;
			members: { id: string; displayName: string; avatar: string; color: string }[];
		} | null;
		/** Picnic verbunden: Preise kommen von dort (Standard), Angebote stehen extra */
		picnicPrices?: { enabled: boolean; loading: boolean } | null;
		/** Andere Namen je Artikel (Schlüssel: itemKey) – nur mit Picnic oder Angeboten, sonst null */
		aliases?: Record<string, { terms: string[]; source: 'ai' | 'manual' }> | null;
		/** Liefert den Submit-Handler; `onSuccess` erhält die Antwortdaten. */
		submit: (onSuccess?: (data: Record<string, unknown> | undefined) => void) => SubmitFunction;
	} = $props();

	let input = $state('');
	let inputEl: HTMLInputElement | undefined = $state();
	let editId = $state<string | null>(null);
	let feedback = $state<string | null>(null);
	let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
	let showAllSuggestions = $state(false);

	// Offline gemachte Änderungen sofort zeigen, bis der Server sie hat
	const shown = $derived(applyPending(items, pwa.pending, list.id));
	const grouped = $derived(groupItems(shown, list.categoryOrder));
	const editItem = $derived(shown.find((i) => i.id === editId) ?? null);
	const editPrice = $derived(editItem ? (prices[editItem.id] ?? null) : null);
	const editAliases = $derived(
		editItem && aliases ? (aliases[itemKey(editItem.name)] ?? null) : null
	);
	const today = $derived(offers?.today ?? new Date().toISOString().slice(0, 10));

	/** Angebotszeile bündig unter dem Artikelnamen (Kästchen + Abstand) */
	const indent = $derived(large ? 'pl-14' : 'pl-10');

	/** „Lidl · 1,49 € · bis Sa“ */
	function takenText(item: Item) {
		return [
			item.offerStore,
			item.offerPriceCents != null ? formatCents(item.offerPriceCents) : null,
			validUntil(item.offerValidTo ?? null, today)
		]
			.filter(Boolean)
			.join(' · ');
	}

	function euros(cents: number | null) {
		return cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
	}

	/**
	 * Wurde die Änderung offline gepuffert, nichts neu laden (ginge ohne Netz
	 * schief): Die Liste zeigt sie schon über die Warteschlange.
	 */
	function submit(onSuccess?: (data: Record<string, unknown> | undefined) => void): SubmitFunction {
		const inner = makeSubmit(onSuccess);
		return async (input) => {
			const after = await inner(input);
			return async (opts) => {
				const queued =
					opts.result.type === 'success' &&
					(opts.result.data as { queued?: unknown } | undefined)?.queued;
				if (!queued) return after ? after(opts) : opts.update();
				const skip = () => Promise.resolve();
				if (after) await after({ ...opts, update: skip });
			};
		};
	}
	const visibleSuggestions = $derived(
		showAllSuggestions ? suggestions : suggestions.slice(0, large ? 10 : 8)
	);

	function flash(text: string) {
		feedback = text;
		clearTimeout(feedbackTimer);
		feedbackTimer = setTimeout(() => (feedback = null), 3000);
	}

	function afterAdd(data: Record<string, unknown> | undefined) {
		input = '';
		if (data?.merged) flash(`„${String(data.added)}“ steht schon auf der Liste.`);
		inputEl?.focus();
	}

	const sizes = $derived(
		large
			? {
					text: 'text-2xl',
					row: 'min-h-16 gap-4 px-4 py-3',
					box: 'size-10 text-2xl',
					chip: 'px-5 py-3 text-xl',
					heading: 'text-lg'
				}
			: {
					text: 'text-base',
					row: 'min-h-12 gap-3 px-3 py-2',
					box: 'size-7 text-base',
					chip: 'px-3 py-1.5 text-sm',
					heading: 'text-xs'
				}
	);
</script>

{#snippet priceTag(p: Price)}
	<span
		class="shrink-0 tabular-nums {large ? 'text-xl' : 'text-sm'} {p.source === 'typical'
			? 'text-subtle'
			: 'text-muted'}"
		title={p.source === 'typical'
			? 'Geschätzt'
			: p.source === 'own'
				? 'Euer letzter Preis'
				: p.source === 'picnic'
					? `Bei Picnic: ${[p.picnic?.name, p.picnic?.pack].filter(Boolean).join(', ')}`
					: 'Angebotspreis'}
		data-testid="item-price"
		data-source={p.source}
	>
		{p.source === 'typical' ? 'ca. ' : ''}{formatCents(p.cents)}
	</span>
{/snippet}

{#snippet offerLine(item: Item)}
	{#if item.offerStore}
		<span
			class="-mt-2 flex basis-full items-center gap-1 font-semibold text-accent {indent} {large
				? 'text-lg'
				: 'text-sm'}"
			data-testid="item-offer"
		>
			<Tag class="size-3.5 shrink-0" aria-hidden="true" />
			<span>{takenText(item)}</span>
		</span>
	{:else if prices[item.id]?.offer}
		{@render hintLine(prices[item.id].offer!, prices[item.id])}
	{/if}
{/snippet}

{#snippet offerBox(o: Hint)}
	<div
		class="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warn/30 bg-warn-soft px-3 py-2"
	>
		<span>
			<span class="font-semibold">{o.retailer}: {formatCents(o.price)}</span>
			<span class="text-sm text-muted">
				{[o.brand, o.name, o.size].filter(Boolean).join(' ')}
				{validUntil(o.validTo, today) ?? ''}
			</span>
		</span>
		<input type="hidden" name="offerId" value={o.id} />
		<input type="hidden" name="listId" value={list.id} />
		<button class="btn-secondary" formaction="?/takeOffer" formnovalidate>
			Angebot übernehmen
		</button>
	</div>
{/snippet}

{#snippet hintLine(o: Hint, p: Price)}
	<span
		class="-mt-2 flex basis-full items-center gap-1 text-warn {indent} {large
			? 'text-lg'
			: 'text-sm'}"
		data-testid="item-offer-hint"
	>
		<Tag class="size-3.5 shrink-0" aria-hidden="true" />
		<span>
			Angebot: {o.retailer}
			{formatCents(o.price)}
			{#if o.oldPrice}<span class="text-subtle line-through">{formatCents(o.oldPrice)}</span>{/if}
			{#if validUntil(o.validTo, today)}· {validUntil(o.validTo, today)}{/if}
			{#if p.source === 'picnic' && p.offerCents !== null && p.offerCents < p.cents}
				<span data-testid="item-offer-saving">
					· {formatCents(p.cents - p.offerCents)} günstiger als Picnic
				</span>
			{/if}
		</span>
	</span>
{/snippet}

{#snippet row(item: Item)}
	{#if item.id.startsWith(PENDING_PREFIX)}
		<li class="flex items-center {sizes.row}" data-testid="item-pending">
			<span class="flex grow items-center gap-3 {sizes.text}">
				<span
					class="flex shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-line-strong {sizes.box}"
					aria-hidden="true"
				></span>
				<span>
					{item.name}
					{#if item.quantity}
						<span class="text-muted">· {item.quantity}</span>
					{/if}
				</span>
			</span>
			<span class="text-info" title="Wird gesendet, sobald Netz da ist">
				<CloudUpload class="size-4" aria-hidden="true" /><span class="sr-only">
					Wird gesendet, sobald Netz da ist
				</span>
			</span>
		</li>
	{:else}
		<li class="flex flex-wrap items-center {sizes.row} {item.checked ? 'opacity-60' : ''}">
			<form method="POST" action="?/toggle" class="flex grow" {@attach enhanced(submit())}>
				<input type="hidden" name="id" value={item.id} />
				<input type="hidden" name="checked" value={String(!item.checked)} />
				<button
					class="flex min-h-11 grow items-center gap-3 text-left {sizes.text}"
					aria-pressed={item.checked}
					aria-label="{item.name}{item.quantity ? ` ${item.quantity}` : ''} {item.checked
						? 'wieder auf die Liste'
						: 'abhaken'}"
					data-testid="item"
				>
					<span
						class="flex shrink-0 items-center justify-center rounded-md border-2 {sizes.box} {item.checked
							? 'border-accent bg-accent text-on-accent'
							: 'border-line-strong bg-raised'}"
						aria-hidden="true"
					>
						{#if item.checked}<Check class="size-4/5" strokeWidth={3} />{/if}
					</span>
					<span class={item.checked ? 'line-through' : ''}>
						{item.name}
						{#if item.quantity}
							<span class="text-muted">· {item.quantity}</span>
						{/if}
						{#if item.hiddenFrom?.length}
							<span class="text-sm text-warn" data-testid="item-secret">· geheim</span>
						{/if}
						{#if item.wishBy}
							<span class="text-sm text-accent" data-testid="item-wish">
								· Wunsch von {item.wishBy}
							</span>
						{/if}
					</span>
				</button>
			</form>
			{#if !item.checked && prices[item.id]}
				{@render priceTag(prices[item.id])}
			{/if}
			<button
				type="button"
				class="flex shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-overlay hover:text-fg {large
					? 'size-14'
					: 'size-11'}"
				onclick={() => (editId = item.id)}
				aria-label="{item.name} bearbeiten"
			>
				<Pencil class={large ? 'size-6' : 'size-4'} aria-hidden="true" />
			</button>
			{#if item.pending}
				<span class="text-info" title="Wird gesendet, sobald Netz da ist">
					<CloudUpload class="size-4" aria-hidden="true" /><span class="sr-only">
						Wird gesendet, sobald Netz da ist
					</span>
				</span>
			{/if}
			{#if !item.checked}
				{@render offerLine(item)}
			{/if}
		</li>
	{/if}
{/snippet}

<div
	class={large
		? 'grid min-h-0 grow grid-cols-[minmax(0,2fr)_minmax(0,3fr)] grid-rows-[minmax(0,1fr)] gap-6'
		: 'flex min-h-0 flex-col gap-4'}
>
	<!-- Am Tablet: beide Spalten scrollen für sich (die Zeile ist so hoch wie der Platz, nicht wie der Inhalt) -->
	<div class="flex flex-col gap-4 {large ? 'min-h-0 overflow-y-auto overscroll-contain pb-4' : ''}">
		<form
			method="POST"
			action="?/add"
			class="flex gap-2 {large ? 'flex-col' : ''}"
			{@attach enhanced(submit(afterAdd))}
		>
			<input type="hidden" name="listId" value={list.id} />
			<input
				bind:this={inputEl}
				bind:value={input}
				name="item"
				data-quick-focus
				class="input grow {large ? 'min-h-16 px-5 text-2xl' : ''}"
				placeholder="z. B. 2 Liter Milch"
				aria-label="Artikel hinzufügen"
				autocomplete="off"
				enterkeyhint="done"
				maxlength="80"
				list="shopping-catalog-{list.id}"
			/>
			<datalist id="shopping-catalog-{list.id}">
				{#each suggestions as s (s.key)}
					<option value={s.name}></option>
				{/each}
			</datalist>
			<button
				class="btn-primary shrink-0 {large ? 'min-h-16 px-8 text-2xl' : ''}"
				disabled={!input.trim()}
			>
				Hinzufügen
			</button>
		</form>

		{#if pwa.pending.length > 0}
			<p
				class="flex items-center gap-2 rounded-control border border-info/30 bg-info-soft px-4 py-2 text-info"
				role="status"
			>
				<CloudUpload class="size-4 shrink-0" aria-hidden="true" />
				{pwa.pending.length === 1
					? 'Eine Änderung wird'
					: `${pwa.pending.length} Änderungen werden`}
				gesendet, sobald wieder Netz da ist.
			</p>
		{/if}

		{#if feedback}
			<p
				class="rounded-control border border-warn/30 bg-warn-soft px-4 py-2 text-warn"
				role="status"
			>
				{feedback}
			</p>
		{/if}

		{#if restock.length > 0}
			<div>
				<p class="mb-2 eyebrow {sizes.heading}">Vielleicht wieder fällig</p>
				<ul class="flex flex-wrap gap-2" data-testid="restock">
					{#each restock as r (r.key)}
						<li
							class="flex items-center rounded-full border border-accent/40 bg-accent-soft"
							data-testid="restock-item"
						>
							<form method="POST" action="?/add" {@attach enhanced(submit())}>
								<input type="hidden" name="listId" value={list.id} />
								<input type="hidden" name="item" value={r.name} />
								<button
									class="flex flex-col items-start rounded-full text-left {sizes.chip} pr-2"
									aria-label="{r.name} hinzufügen ({rhythmText(r.everyDays)} gekauft)"
								>
									<span class="font-semibold">{r.name}</span>
									<span class="text-muted {large ? 'text-base' : 'text-xs'}">
										{#if r.season}
											🗓️ {r.season} · letztes Mal vor {Math.round(r.sinceDays / 30)} Monaten
										{:else}
											{rhythmText(r.everyDays)} · zuletzt vor {r.sinceDays}
											{r.sinceDays === 1 ? 'Tag' : 'Tagen'}
										{/if}
									</span>
								</button>
							</form>
							<form method="POST" action="?/snoozeRestock" {@attach enhanced(submit())}>
								<input type="hidden" name="key" value={r.key} />
								<input
									type="hidden"
									name="days"
									value={r.season ? 200 : Math.max(2, Math.round(r.everyDays / 2))}
								/>
								<button
									class="flex items-center justify-center rounded-full text-subtle hover:bg-overlay hover:text-fg {large
										? 'size-14 text-2xl'
										: 'size-11'}"
									aria-label="{r.name}: nicht jetzt"
									title="Nicht jetzt"
								>
									×
								</button>
							</form>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if suggestions.length > 0}
			<div>
				<p class="mb-2 eyebrow {sizes.heading}">Oft gekauft</p>
				<div class="flex flex-wrap gap-2" data-testid="suggestions">
					{#each visibleSuggestions as s (s.key)}
						<form method="POST" action="?/add" {@attach enhanced(submit())}>
							<input type="hidden" name="listId" value={list.id} />
							<input type="hidden" name="item" value={s.name} />
							<button
								class="rounded-full border border-line bg-raised transition-colors hover:border-line-strong active:bg-accent-soft {sizes.chip}"
								aria-label="{s.name} hinzufügen"
							>
								{categoryInfo(s.category).icon}
								{s.name}
							</button>
						</form>
					{/each}
					{#if suggestions.length > visibleSuggestions.length}
						<button
							type="button"
							class="rounded-full font-semibold text-accent underline {sizes.chip}"
							onclick={() => (showAllSuggestions = true)}
						>
							Mehr …
						</button>
					{/if}
				</div>
			</div>
		{/if}
	</div>

	<div
		class="min-h-0 space-y-4 overflow-y-auto overscroll-contain {large ? 'pb-28' : ''}"
		data-testid="shopping-scroll"
	>
		{#if total && total.count > 0 && total.cents > 0}
			<p
				class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-control border border-line bg-raised px-4 py-2"
				data-testid="shopping-total"
			>
				<span class="font-bold {large ? 'text-2xl' : 'text-lg'}">
					Einkauf {total.estimated || total.unknown ? 'ca. ' : ''}{formatCents(total.cents)}
				</span>
				<span class="text-muted {large ? 'text-lg' : 'text-sm'}">
					{[
						total.picnic ? `${total.picnic} mit Picnic-Preis` : null,
						total.offers ? `${total.offers} im Angebot` : null,
						total.estimated ? `${total.estimated} geschätzt` : null,
						total.unknown ? `${total.unknown} ohne Preis` : null,
						total.savings ? `mit Angeboten ${formatCents(total.savings)} günstiger` : null,
						picnicPrices?.loading ? 'Picnic-Preise werden geladen …' : null,
						offers?.loading ? 'Angebote werden geladen …' : null
					]
						.filter(Boolean)
						.join(' · ')}
				</span>
			</p>
		{:else if picnicPrices?.loading || offers?.loading}
			<p class="text-sm text-muted">
				{picnicPrices?.loading ? 'Picnic-Preise' : 'Angebote'} werden geladen …
			</p>
		{/if}
		{#if grouped.groups.length === 0}
			<div class="py-6 text-center {sizes.text}">
				<p class={grouped.checked.length ? 'font-bold text-success' : 'text-muted'}>
					{grouped.checked.length ? 'Alles im Wagen!' : 'Die Liste ist leer.'}
				</p>
				{#if !grouped.checked.length}
					<p class="mt-1 text-subtle {large ? 'text-lg' : 'text-sm'}">
						Tipp ein, was fehlt – mit Menge, etwa „2 Liter Milch“.
					</p>
				{/if}
			</div>
		{/if}
		{#each grouped.groups as group (group.key)}
			<section aria-label={group.label} data-testid="category-{group.key}">
				<h3 class="mb-2 eyebrow {sizes.heading}">
					<span aria-hidden="true">{group.icon}</span>
					{group.label}
				</h3>
				<ul class="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
					{#each group.items as item (item.id)}
						{@render row(item)}
					{/each}
				</ul>
			</section>
		{/each}

		{#if grouped.checked.length > 0}
			<section aria-label="Im Wagen">
				<div class="mb-1 flex items-center justify-between">
					<h3 class="eyebrow {sizes.heading}">Im Wagen ({grouped.checked.length})</h3>
					<form method="POST" action="?/clearChecked" {@attach enhanced(submit())}>
						<input type="hidden" name="listId" value={list.id} />
						<button
							class="min-h-11 font-semibold text-accent underline {large ? 'text-xl' : 'text-sm'}"
						>
							Erledigte entfernen
						</button>
					</form>
				</div>
				<ul class="divide-y divide-line overflow-hidden rounded-card border border-line bg-canvas">
					{#each grouped.checked as item (item.id)}
						{@render row(item)}
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>

{#if editItem}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Artikel bearbeiten">
		<form
			method="POST"
			action="?/update"
			class="max-h-full w-full max-w-lg space-y-4 overflow-y-auto panel"
			{@attach enhanced(submit(() => (editId = null)))}
		>
			<input type="hidden" name="id" value={editItem.id} />
			<h2 class="font-bold {large ? 'text-2xl' : 'text-xl'}">Artikel bearbeiten</h2>
			<div class="grid grid-cols-3 gap-3">
				<label class="col-span-2 block">
					<span class="label">Name</span>
					<input class="input" name="name" value={editItem.name} maxlength="80" required />
				</label>
				<label class="block">
					<span class="label">Menge</span>
					<input class="input" name="quantity" value={editItem.quantity ?? ''} maxlength="30" />
				</label>
			</div>
			<label class="block">
				<span class="label">Bezahlter Preis in € (für diese Menge, wird gemerkt)</span>
				<input
					class="input"
					name="price"
					inputmode="decimal"
					value={euros(editPrice?.ownCents ?? null)}
					placeholder={editPrice ? euros(editPrice.cents) : 'z. B. 1,49'}
					maxlength="8"
					data-testid="item-price-input"
				/>
			</label>
			{#if editPrice?.source === 'picnic' && editPrice.picnic}
				<p class="text-sm text-muted" data-testid="item-picnic-product">
					{`Bei Picnic: ${[editPrice.picnic.name, editPrice.picnic.pack].filter(Boolean).join(', ')} · ${formatCents(editPrice.cents)}`}
				</p>
			{/if}
			{#if aliases}
				<label class="block">
					<span class="label">Auch suchen als (für Picnic und Angebote, mit Komma getrennt)</span>
					<input
						class="input"
						name="aliases"
						value={editAliases?.terms.join(', ') ?? ''}
						placeholder={ruleTerms(editItem.name).join(', ') || 'leer = automatisch'}
						maxlength="200"
						data-testid="item-aliases"
					/>
					<span class="mt-1 block text-sm text-muted" data-testid="item-aliases-source">
						{editAliases?.source === 'manual'
							? 'Von euch eingetragen. Leeren = wieder automatisch.'
							: editAliases?.terms.length
								? 'Von der KI vorgeschlagen – ändern geht jederzeit.'
								: 'Leer = automatisch (Regeln und, falls eingerichtet, KI).'}
					</span>
				</label>
			{/if}
			{#if editItem.offerStore}
				<div
					class="flex flex-wrap items-center justify-between gap-2 rounded-control border border-accent/40 bg-accent-soft px-3 py-2"
				>
					<span class="font-semibold">
						<Tag class="inline size-4" aria-hidden="true" />
						{editItem.offerStore}{#if editItem.offerPriceCents != null}
							· {formatCents(editItem.offerPriceCents)}{/if}
					</span>
					<button class="btn-ghost" formaction="?/dropOffer" formnovalidate>Angebot lösen</button>
				</div>
			{:else if editPrice?.offer}
				{@render offerBox(editPrice.offer)}
			{/if}
			{#if secret}
				<input type="hidden" name="secretShown" value="1" />
				<SecretPicker
					members={secret.members}
					me={secret.me}
					hiddenFrom={editItem.hiddenFrom ?? []}
				/>
			{/if}
			<fieldset>
				<legend class="label">Kategorie (wird für nächstes Mal gemerkt)</legend>
				<div class="grid grid-cols-2 gap-2">
					{#each CATEGORIES as c (c.key)}
						<label
							class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 py-2 focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
						>
							<input
								type="radio"
								name="category"
								value={c.key}
								checked={editItem.category === c.key}
								class="sr-only"
							/>
							<span aria-hidden="true">{c.icon}</span>
							<span class="text-sm">{c.label}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<div class="flex flex-wrap justify-between gap-2">
				<button
					class="btn-danger"
					formaction="?/remove"
					formnovalidate
					aria-label="Artikel löschen"
				>
					<Trash2 class="size-4" aria-hidden="true" />Löschen
				</button>
				<div class="flex gap-2">
					<button type="button" class="btn-secondary" onclick={() => (editId = null)}>
						Abbrechen
					</button>
					<button class="btn-primary">Speichern</button>
				</div>
			</div>
		</form>
	</div>
{/if}
