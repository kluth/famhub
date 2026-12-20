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
	<nav class="flex w-48 shrink-0 flex-col gap-3" aria-label="Einkaufslisten">
		{#each data.lists as l (l.id)}
			<a
				href="/kiosk/shopping/{l.id}"
				class="flex items-center gap-2 rounded-2xl px-3 py-4 text-lg font-semibold {l.id ===
				data.list.id
					? 'bg-teal-700 text-white shadow'
					: 'bg-white ring-1 ring-stone-200'}"
				aria-current={l.id === data.list.id ? 'page' : undefined}
			>
				<span class="text-3xl" aria-hidden="true">{l.icon}</span>
				<span class="grow truncate">{l.name}</span>
				{#if l.openCount > 0}
					<span class="text-base opacity-80">{l.openCount}</span>
				{/if}
			</a>
		{/each}
	</nav>

	<section
		class="flex min-h-0 grow flex-col rounded-3xl bg-white/70 p-6 ring-1 ring-stone-200"
		aria-label="Liste {data.list.name}"
	>
		<h2 class="mb-4 text-3xl font-bold">{data.list.icon} {data.list.name}</h2>
		<ShoppingList
			list={data.list}
			items={data.items}
			suggestions={data.suggestions}
			large
			{submit}
		/>
	</section>
</div>
