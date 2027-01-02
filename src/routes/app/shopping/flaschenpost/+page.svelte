<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ClipboardCopy from '@lucide/svelte/icons/clipboard-copy';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Truck from '@lucide/svelte/icons/truck';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import { FLASCHENPOST_SHOP, fpCount, totals, type FpProduct } from '#lib/flaschenpost.js';
	import { formatCents } from '#lib/shopping/offers.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = { itemId: string; chosen: string | null; options: FpProduct[]; unknown: boolean };
	let result = $state<{ rows: Row[]; error: string | null } | null>(null);
	let picks = $state<Record<string, string>>({});
	let counts = $state<Record<string, number>>({});
	let error = $state<string | null>(null);
	let busy = $state(false);
	let copied = $state(false);

	// Treffer kommen nachgereicht; die Vorauswahl übernehmen, ohne eigene Wahl zu überschreiben
	$effect(() => {
		const pending = data.allowed ? data.matches : null;
		const items = data.allowed ? data.items : [];
		result = null;
		if (!pending) return;
		let live = true;
		void pending.then((r) => {
			if (!live) return;
			for (const row of r.rows) {
				picks[row.itemId] ??= row.chosen ?? '';
				counts[row.itemId] ??= fpCount(items.find((i) => i.id === row.itemId)?.quantity ?? null);
			}
			result = r;
		});
		return () => {
			live = false;
		};
	});

	function product(itemId: string): FpProduct | undefined {
		const sku = picks[itemId];
		return sku
			? result?.rows.find((r) => r.itemId === itemId)?.options.find((o) => o.sku === sku)
			: undefined;
	}

	const lines = $derived(
		data.allowed && result
			? data.items.flatMap((item) => {
					const p = product(item.id);
					return p ? [{ item, product: p, count: counts[item.id] ?? 1 }] : [];
				})
			: []
	);
	const sum = $derived(
		data.allowed && data.terms
			? totals(
					lines.map((l) => ({
						priceCents: l.product.priceCents,
						depositCents: l.product.depositCents,
						count: l.count
					})),
					data.terms
				)
			: null
	);

	function sheetText(): string {
		const rows = lines.map(
			(l) =>
				`${l.count}× ${l.product.name}${l.product.packaging ? ` (${l.product.packaging})` : ''} – ${formatCents(l.product.priceCents * l.count)}`
		);
		if (sum) {
			rows.push(`Waren ${formatCents(sum.goodsCents)} + Pfand ${formatCents(sum.depositCents)}`);
		}
		return rows.join('\n');
	}

	async function copySheet() {
		try {
			await navigator.clipboard.writeText(sheetText());
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch {
			error = 'Kopieren ging nicht – bitte von Hand übernehmen.';
		}
	}

	function submit(): SubmitFunction {
		return () => {
			busy = true;
			return async ({ result: r, update }) => {
				busy = false;
				await update({ reset: false });
				if (r.type === 'success') error = null;
				else if (r.type === 'failure')
					error = (r.data as { error?: string } | undefined)?.error ?? 'Fehler.';
				else if (r.type === 'error') error = 'Das hat nicht geklappt.';
			};
		};
	}
</script>

<svelte:head><title>Flaschenpost · FamHub</title></svelte:head>

<div class="flex items-center gap-2">
	<a href="/app/shopping" class="btn-ghost size-11 p-0" aria-label="Zurück zur Einkaufsliste">
		<ArrowLeft class="size-5" aria-hidden="true" />
	</a>
	<h1 class="text-2xl font-bold">Flaschenpost-Zettel</h1>
</div>

{#if error}
	<p class="alert-error" role="alert">{error}</p>
{/if}

{#if !data.allowed}
	<p class="card text-muted">Den Flaschenpost-Zettel machen nur Eltern.</p>
{:else}
	{#if !data.terms}
		<section class="space-y-3 card" aria-labelledby="fp-zip">
			<h2 id="fp-zip" class="text-lg font-bold">Wohin liefert Flaschenpost?</h2>
			<p class="hint text-sm text-muted">
				FamHub sucht zu eurer Einkaufsliste passende Getränke und Artikel bei Flaschenpost, mit
				Preis, Pfand und Mindestbestellwert. Ein Konto braucht ihr dafür nicht.
			</p>
			{#if data.termsError}
				<p class="text-warn" role="status">{data.termsError}</p>
			{/if}
			<form method="POST" action="?/zip" class="flex items-end gap-2" {@attach enhanced(submit())}>
				<label class="block grow">
					<span class="label">Postleitzahl</span>
					<input
						class="input"
						name="zip"
						inputmode="numeric"
						autocomplete="postal-code"
						enterkeyhint="done"
						pattern={'[0-9]{5}'}
						maxlength="5"
						required
						value={data.zip ?? ''}
					/>
				</label>
				<button class="btn-primary" disabled={busy}>{busy ? 'Prüfe …' : 'Prüfen'}</button>
			</form>
		</section>
	{:else}
		<p
			class="flex items-start gap-2 rounded-control border border-line bg-surface px-4 py-3"
			data-testid="fp-terms"
		>
			<Truck class="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
			<span>
				Liefert nach {data.terms.zip}{data.terms.city ? ` ${data.terms.city}` : ''} · Mindestbestellwert
				{formatCents(data.terms.minimumCents)}{#each data.terms.fees as fee, i (i)}{i === 0
						? ` · Liefergebühr ${formatCents(fee.feeCents)} unter ${formatCents(fee.below)}`
						: `, ${formatCents(fee.feeCents)} unter ${formatCents(fee.below)}`}{/each}
			</span>
		</p>

		<nav class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Welche Liste?">
			{#each data.lists as l (l.id)}
				<a
					href="?list={l.id}"
					class="flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold {l.id ===
					data.list.id
						? 'border-accent bg-accent text-on-accent'
						: 'border-line bg-surface text-muted'}"
					aria-current={l.id === data.list.id ? 'page' : undefined}
				>
					<span aria-hidden="true">{l.icon}</span>{l.name}
				</a>
			{/each}
		</nav>

		{#if data.items.length === 0}
			<p class="card text-muted">
				Auf „{data.list.name}“ steht gerade nichts. Schreibt Getränke auf die Liste, dann sucht
				FamHub sie hier bei Flaschenpost.
			</p>
		{:else if !result}
			<p class="card text-muted" role="status">Suche passende Artikel bei Flaschenpost …</p>
		{:else if result.error}
			<p class="alert-error" role="alert">{result.error}</p>
		{/if}

		{#if result && !result.error && data.items.length}
			<form method="POST" action="?/save" class="space-y-3" {@attach enhanced(submit())}>
				<input type="hidden" name="listId" value={data.list.id} />
				<ul class="divide-y divide-line rounded-card border border-line bg-surface">
					{#each data.items as item (item.id)}
						{@render row(
							item,
							result.rows.find((r) => r.itemId === item.id)
						)}
					{/each}
				</ul>

				{#if sum}
					<section class="space-y-1 card" aria-labelledby="fp-sum" data-testid="fp-sum">
						<h2 id="fp-sum" class="text-lg font-bold">Bestellzettel</h2>
						{#if lines.length === 0}
							<p class="text-muted">Noch nichts gewählt.</p>
						{:else}
							<p class="flex justify-between">
								<span>Waren</span><span>{formatCents(sum.goodsCents)}</span>
							</p>
							<p class="flex justify-between text-muted">
								<span>Pfand</span><span>{formatCents(sum.depositCents)}</span>
							</p>
							<p class="flex justify-between text-muted">
								<span>Lieferung</span><span>
									{sum.feeCents ? formatCents(sum.feeCents) : 'frei'}
								</span>
							</p>
							<p class="flex justify-between border-t border-line pt-1 text-lg font-bold">
								<span>Ungefähr</span><span>{formatCents(sum.totalCents)}</span>
							</p>
							{#if sum.missingCents > 0}
								<p class="text-warn" role="status" data-testid="fp-missing">
									Noch {formatCents(sum.missingCents)} bis zum Mindestbestellwert.
								</p>
							{:else if sum.nextFee}
								<p class="text-sm text-muted">
									Ab {formatCents(sum.nextFee.atCents)} Warenwert kostet die Lieferung
									{sum.nextFee.feeCents ? formatCents(sum.nextFee.feeCents) : 'nichts'}.
								</p>
							{/if}
						{/if}
					</section>
				{/if}

				<p class="hint text-sm text-muted">
					Bestellen könnt ihr nur im Shop oder in der Flaschenpost-App: Den Warenkorb lässt
					Flaschenpost von außen nicht füllen. Tippt bei jedem Artikel auf „im Shop“ oder kopiert
					den Zettel.
				</p>
				<div class="flex flex-wrap gap-2">
					<button type="button" class="btn-secondary" onclick={copySheet} disabled={!lines.length}>
						<ClipboardCopy class="size-4" aria-hidden="true" />{copied
							? 'Kopiert'
							: 'Zettel kopieren'}
					</button>
					<a
						class="btn-secondary"
						href={FLASCHENPOST_SHOP}
						target="_blank"
						rel="noopener noreferrer"
					>
						<ExternalLink class="size-4" aria-hidden="true" />Shop öffnen
					</a>
				</div>
				<label class="flex min-h-11 items-center gap-3">
					<input type="checkbox" name="checkOff" class="size-5" />
					Gewählte Artikel auf der Liste abhaken
				</label>
				<button class="btn-primary w-full" disabled={busy || !lines.length}>
					{busy ? 'Speichere …' : 'Wahl merken'}
				</button>
				{#if form && 'saved' in form && form.saved}
					<p class="text-sm text-muted" role="status" data-testid="fp-saved">
						{form.saved === 1 ? '1 Artikel' : `${form.saved} Artikel`} gemerkt{form.checkedOff
							? ' und abgehakt'
							: ''} – beim nächsten Mal schon ausgewählt.
					</p>
				{/if}
			</form>
		{/if}

		<details class="card">
			<summary class="cursor-pointer font-semibold">Postleitzahl ändern</summary>
			<form
				method="POST"
				action="?/zip"
				class="mt-3 flex items-end gap-2"
				{@attach enhanced(submit())}
			>
				<label class="block grow">
					<span class="label">Postleitzahl</span>
					<input
						class="input"
						name="zip"
						inputmode="numeric"
						autocomplete="postal-code"
						maxlength="5"
						required
						value={data.zip ?? ''}
					/>
				</label>
				<button class="btn-secondary" disabled={busy}>Speichern</button>
			</form>
			<p class="hint mt-2 text-xs text-muted">
				Flaschenpost hat keine offizielle Schnittstelle. FamHub liest nur den öffentlichen Katalog,
				höchstens einmal je sechs Stunden. Ändert der Shop etwas, kann die Suche zeitweise hängen.
			</p>
		</details>
	{/if}
{/if}

{#snippet row(item: { id: string; name: string; quantity: string | null }, match: Row | undefined)}
	<li class="space-y-2 px-4 py-3" data-testid="fp-row">
		<div class="flex items-baseline justify-between gap-2">
			<span class="font-semibold">{item.name}</span>
			{#if item.quantity}<span class="text-sm text-muted">{item.quantity}</span>{/if}
		</div>
		{#if match?.unknown}
			<p class="text-sm text-muted">Passt zu keinem Bereich im Flaschenpost-Katalog.</p>
		{:else if !match?.options.length}
			<p class="text-sm text-muted">Nichts Passendes gefunden.</p>
		{/if}
		{#if match?.options.length}
			<div class="flex gap-2">
				<select
					class="input min-w-0 grow"
					name="pick:{item.id}"
					bind:value={picks[item.id]}
					aria-label="Flaschenpost-Artikel für {item.name}"
				>
					{#each match.options as o (o.sku)}
						<option value={o.sku} disabled={!o.available}>
							{o.name}{o.packaging ? ` · ${o.packaging}` : ''} · {formatCents(
								o.priceCents
							)}{o.available ? '' : ' · gerade nicht da'}
						</option>
					{/each}
					<option value="">– nicht bei Flaschenpost –</option>
				</select>
				<input
					class="input w-20"
					type="number"
					min="1"
					max="20"
					bind:value={counts[item.id]}
					aria-label="Anzahl {item.name}"
				/>
			</div>
		{/if}
		{#if product(item.id)}{@render detail(product(item.id)!)}{/if}
	</li>
{/snippet}

{#snippet detail(chosen: FpProduct)}
	<div class="flex items-center gap-3 text-sm">
		{#if chosen.imageUrl}
			<img
				src={chosen.imageUrl}
				alt=""
				class="h-12 w-8 shrink-0 object-contain"
				loading="lazy"
				referrerpolicy="no-referrer"
			/>
		{/if}
		<span class="grow text-muted">
			{chosen.unitPrice ?? ''}{chosen.depositCents
				? ` · Pfand ${formatCents(chosen.depositCents)}`
				: ''}
			{#if chosen.regularCents}<s class="ml-1">{formatCents(chosen.regularCents)}</s>{/if}
		</span>
		<a
			class="btn-ghost min-h-11 shrink-0"
			href={chosen.url}
			target="_blank"
			rel="noopener noreferrer"
		>
			im Shop<ExternalLink class="size-4" aria-hidden="true" />
		</a>
	</div>
{/snippet}
