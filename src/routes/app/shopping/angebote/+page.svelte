<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import Settings from '@lucide/svelte/icons/settings-2';
	import { enhanced } from '#lib/forms.js';
	import { formatCents, validUntil, type OfferLike } from '#lib/shopping/offers.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let showSettings = $state(!data.zip);
	// svelte-ignore state_referenced_locally
	let listId = $state(data.lists[0]?.id ?? '');
	let added = $state<string | null>(null);

	const keep =
		(after?: (result: Record<string, unknown> | undefined) => void) =>
		() =>
		async ({
			result,
			update
		}: {
			result: { type: string; data?: Record<string, unknown> };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false });
			if (result.type === 'success') after?.(result.data);
		};
</script>

<svelte:head><title>Angebote · Einkauf · FamHub</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div class="flex items-center gap-2">
		<a class="btn-ghost px-2" href="/app/shopping" aria-label="Zur Einkaufsliste">
			<ChevronLeft class="size-5" aria-hidden="true" />
		</a>
		<h1 class="text-2xl font-bold">Angebote</h1>
	</div>
	{#if data.canManage && data.zip}
		<button
			type="button"
			class="btn-secondary"
			aria-expanded={showSettings}
			onclick={() => (showSettings = !showSettings)}
		>
			<Settings class="size-4" aria-hidden="true" /> PLZ {data.zip}
		</button>
	{/if}
</div>

{#if form && 'error' in form && typeof form.error === 'string'}
	<p class="alert-error" role="alert">{form.error}</p>
{/if}
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}
{#if added}
	<p class="alert-success" role="status" data-testid="offer-added">{added}</p>
{/if}

{#if showSettings && data.canManage}
	<form
		method="POST"
		action="?/settings"
		class="space-y-4 card"
		{@attach enhanced(keep(() => (showSettings = false)))}
	>
		<div>
			<h2 class="text-lg font-bold">Angebote aus deiner Nähe</h2>
			<p class="hint text-sm text-muted">
				FamHub holt die aktuellen Prospekt-Angebote der Supermärkte rund um eure Postleitzahl von
				marktguru.de und zeigt sie an passenden Artikeln der Einkaufsliste. Leer lassen schaltet es
				aus.
			</p>
		</div>
		<label class="block max-w-48">
			<span class="label">Postleitzahl</span>
			<input
				class="input"
				name="zip"
				value={data.zip ?? ''}
				inputmode="numeric"
				maxlength="5"
				placeholder="z. B. 50667"
				data-testid="offers-zip"
			/>
		</label>
		{#if data.zip}
			<fieldset>
				<legend class="label">Nur diese Märkte (keiner angehakt = alle)</legend>
				<p class="hint mb-2 text-xs text-muted">
					Tipp: Großhändler wie METRO (nur mit Kundenkarte) oder Möbelhäuser einfach weglassen.
				</p>
				{#if data.retailers.length === 0}
					<p class="text-sm text-muted">
						Die Märkte erscheinen hier, sobald die ersten Angebote geladen sind.
					</p>
				{:else}
					<div class="flex flex-wrap gap-2">
						{#each data.retailers as r (r.key)}
							<label
								class="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-4 focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
							>
								<input
									type="checkbox"
									name="retailer"
									value={r.key}
									checked={data.selected.includes(r.key)}
									class="size-4 rounded"
								/>
								{r.name}
							</label>
						{/each}
					</div>
				{/if}
			</fieldset>
		{/if}
		<button class="btn-primary">Speichern</button>
	</form>
{/if}

{#if !data.zip}
	{#if !data.canManage}
		<p class="card text-muted">
			Mama oder Papa können hier die Angebote aus eurer Nähe einschalten.
		</p>
	{/if}
{:else}
	<form method="GET" class="flex gap-2" role="search">
		<input
			class="input grow"
			type="search"
			name="q"
			value={data.query}
			placeholder="Was suchst du? z. B. Kaffee"
			aria-label="Angebote suchen"
			maxlength="60"
		/>
		<button class="btn-primary"><Search class="size-4" aria-hidden="true" />Suchen</button>
	</form>

	{#if data.lists.length > 1}
		<label class="flex items-center gap-2 text-sm">
			<span class="text-muted">Auf die Liste:</span>
			<select class="input w-auto" bind:value={listId} aria-label="Liste">
				{#each data.lists as l (l.id)}<option value={l.id}>{l.icon} {l.name}</option>{/each}
			</select>
		</label>
	{/if}

	{#if data.error}
		<p class="alert-error">{data.error}</p>
	{/if}

	{#if data.results}
		<section class="space-y-3" aria-label="Treffer">
			<h2 class="eyebrow">Angebote für „{data.query}“</h2>
			{#if data.results.length === 0}
				<p class="card text-muted">Gerade kein Angebot dazu in eurer Nähe.</p>
			{:else}
				<ul class="grid gap-3 sm:grid-cols-2" data-testid="offer-results">
					{#each data.results as offer (offer.id)}
						{@render card(offer)}
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	<section class="space-y-3" aria-label="Oft gekauft">
		<h2 class="eyebrow">Was ihr oft kauft – gerade im Angebot</h2>
		{#if data.loading}
			<p class="text-sm text-muted" role="status">Angebote werden geladen …</p>
		{/if}
		{#if data.favourites.length === 0 && !data.loading}
			<p class="text-sm text-muted">
				Gerade nichts davon im Angebot – oder ihr habt noch wenig eingekauft. Die Suche oben findet
				alles.
			</p>
		{/if}
		{#each data.favourites as fav (fav.name)}
			<div class="space-y-2">
				<h3 class="font-semibold">{fav.name}</h3>
				<ul class="grid gap-3 sm:grid-cols-2">
					{#each fav.offers as offer (offer.id)}
						{@render card(offer)}
					{/each}
				</ul>
			</div>
		{/each}
	</section>

	<p class="text-xs text-subtle">
		Angebote von marktguru.de, ohne Gewähr. Preise und Gültigkeit stehen im Prospekt des Markts.
	</p>
{/if}

{#snippet card(offer: OfferLike)}
	<li class="flex gap-3 card p-3" data-testid="offer">
		{#if offer.image}
			<img
				src={offer.image}
				alt=""
				class="size-20 shrink-0 rounded-control bg-white object-contain"
				loading="lazy"
				referrerpolicy="no-referrer"
			/>
		{/if}
		<div class="flex min-w-0 grow flex-col gap-1">
			<p class="text-sm font-semibold text-accent">{offer.retailer}</p>
			<p class="font-semibold break-words hyphens-auto">
				{[offer.brand, offer.name].filter(Boolean).join(' ')}
			</p>
			<p class="text-sm text-muted">
				{[offer.size, offer.basePrice, validUntil(offer.validTo, data.today)]
					.filter(Boolean)
					.join(' · ')}
			</p>
			<div class="mt-auto flex flex-wrap items-center justify-between gap-2">
				<p class="text-xl font-bold tabular-nums">
					{formatCents(offer.price)}
					{#if offer.oldPrice}
						<span class="text-sm font-normal text-subtle line-through">
							{formatCents(offer.oldPrice)}
						</span>
					{/if}
				</p>
				<div class="flex items-center gap-1">
					<a
						class="btn-ghost px-2"
						href={offer.url}
						target="_blank"
						rel="noopener noreferrer external"
						aria-label="Bei marktguru ansehen"
					>
						<ExternalLink class="size-4" aria-hidden="true" />
					</a>
					<form
						method="POST"
						action="?/takeOffer"
						{@attach enhanced(
							keep((r) => {
								added = `${String(r?.added)} (${String(r?.store)}) steht auf der Liste.`;
							})
						)}
					>
						<input type="hidden" name="offerId" value={offer.id} />
						<input type="hidden" name="listId" value={listId} />
						<button
							class="btn-primary px-3"
							aria-label="{offer.name} von {offer.retailer} auf die Liste"
							data-testid="offer-add"
						>
							<Plus class="size-4" aria-hidden="true" />Liste
						</button>
					</form>
				</div>
			</div>
		</div>
	</li>
{/snippet}
