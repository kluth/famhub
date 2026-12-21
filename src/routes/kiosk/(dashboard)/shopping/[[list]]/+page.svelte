<script lang="ts">
	import ShoppingList from '#lib/components/ShoppingList.svelte';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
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
	</nav>

	<section
		class="flex min-h-0 grow flex-col rounded-card border border-line bg-surface p-6"
		aria-label="Liste {data.list.name}"
	>
		<h2 class="mb-4 text-2xl font-bold">
			<span aria-hidden="true">{data.list.icon}</span>
			{data.list.name}
		</h2>
		<ShoppingList
			list={data.list}
			items={data.items}
			suggestions={data.suggestions}
			prices={data.prices}
			total={data.total}
			offers={data.offers}
			large
			{submit}
		/>
	</section>
</div>
