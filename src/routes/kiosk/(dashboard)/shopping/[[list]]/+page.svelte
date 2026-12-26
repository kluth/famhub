<script lang="ts">
	import ShoppingList from '#lib/components/ShoppingList.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { deliveryText } from '#lib/picnic.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	const submit = (onSuccess?: (data: Record<string, unknown> | undefined) => void) =>
		kioskSubmit(ctx, onSuccess);
</script>

<div class="flex min-h-0 grow gap-5">
	<nav class="flex w-56 shrink-0 flex-col gap-3" aria-label="Einkaufslisten">
		{#each data.lists as l (l.id)}
			<a
				href="/kiosk/shopping/{l.id}"
				class="flex items-center gap-2 rounded-card border px-3 py-4 text-lg font-semibold {l.id ===
				data.list.id
					? 'border-accent/60 bg-accent-soft text-fg'
					: 'border-line bg-surface text-muted'}"
				aria-current={l.id === data.list.id ? 'page' : undefined}
			>
				<span class="text-2xl" aria-hidden="true">{l.icon}</span>
				<span class="min-w-0 grow break-words hyphens-auto">{l.name}</span>
				{#if l.openCount > 0}
					<span class="count">{l.openCount}</span>
				{/if}
			</a>
		{/each}
		<a
			href="/kiosk/shopping/vorrat"
			class="mt-auto flex items-center gap-2 rounded-card border border-line bg-surface px-3 py-4 text-lg font-semibold text-muted"
			data-testid="pantry-link"
		>
			<span class="text-2xl" aria-hidden="true">🥫</span>
			<span class="min-w-0 grow">Vorrat</span>
			{#if data.pantrySoon > 0}
				<span
					class="rounded-full bg-warn-soft px-2.5 py-0.5 text-base text-warn tabular-nums"
					aria-label="{data.pantrySoon} laufen bald ab"
				>
					{data.pantrySoon}
				</span>
			{/if}
		</a>
	</nav>

	<section
		class="flex min-h-0 grow flex-col rounded-card border border-line bg-surface p-6"
		aria-label="Liste {data.list.name}"
	>
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<h2 class="text-2xl font-bold">
				<span aria-hidden="true">{data.list.icon}</span>
				{data.list.name}
			</h2>
			{#if data.picnic.delivery}
				<p
					class="rounded-full border border-accent/40 bg-accent-soft px-4 py-2 text-lg font-semibold"
					data-testid="picnic-delivery"
				>
					🚚 Picnic kommt {deliveryText(
						new Date(data.picnic.delivery.start),
						new Date(data.picnic.delivery.end),
						data.timeZone,
						data.offers.today
					)}
				</p>
			{/if}
		</div>
		<ShoppingList
			list={data.list}
			items={data.items}
			suggestions={data.suggestions}
			restock={data.restock}
			prices={data.prices}
			total={data.total}
			offers={data.offers}
			picnicPrices={data.picnicPrices}
			aliases={data.aliases}
			large
			{submit}
		/>
	</section>
</div>
