<script lang="ts">
	import Layers from '@lucide/svelte/icons/layers';
	import X from '@lucide/svelte/icons/x';
	import type { QuickItem } from '#lib/quick.js';

	let {
		items,
		onopen,
		routines = [],
		onroutine
	}: {
		items: QuickItem[];
		/** Eintrag ohne Adresse (z. B. Timer): das Tablet öffnet ihn selbst */
		onopen?: (key: QuickItem['key']) => void;
		/** Eigene Routinen als Knöpfe: tippen = den Auslöse-Satz sagen */
		routines?: { id: string; name: string; icon: string; say: string }[];
		onroutine?: (say: string) => void;
	} = $props();

	const any = $derived(items.length > 0 || routines.length > 0);

	let open = $state(false);
	const ROW =
		'flex min-h-16 items-center gap-4 rounded-card border border-line bg-raised px-4 py-2 active:bg-overlay';

	// Nichts mehr da (Zeit vorbei, Ansicht geöffnet): Liste schließen
	$effect(() => {
		if (!any) open = false;
	});
</script>

{#if any}
	<button
		type="button"
		class="relative flex size-16 shrink-0 items-center justify-center rounded-full bg-accent {open
			? 'z-50'
			: ''} text-on-accent shadow-lg shadow-black/40 transition-transform active:scale-95"
		aria-label="Gerade wichtig: {items.length}"
		aria-expanded={open}
		aria-haspopup="dialog"
		onclick={() => (open = !open)}
		data-testid="quick-fab"
	>
		{#if open}
			<X class="size-8" aria-hidden="true" />
		{:else}
			<Layers class="size-8" aria-hidden="true" />
			{#if items.length}<span
					class="absolute -top-1 -right-1 min-w-7 rounded-full border-2 border-surface bg-danger px-1.5 text-center text-sm leading-6 font-bold text-on-accent tabular-nums"
					aria-hidden="true"
				>
					{items.length}
				</span>{/if}
		{/if}
	</button>
{/if}

{#if open && any}
	<!-- Daneben tippen schließt; der Knopf selbst (dann ein X) liegt darüber -->
	<div class="fixed inset-0 z-40" role="presentation" onpointerdown={() => (open = false)}></div>
	<div
		class="fixed right-6 bottom-32 z-50 w-[26rem] space-y-2 panel p-3 shadow-2xl shadow-black/60"
		role="dialog"
		aria-label="Gerade wichtig"
		data-testid="quick-list"
	>
		{#if items.length}
			<p class="px-2 pt-1 text-lg font-semibold text-muted">Gerade wichtig</p>
		{/if}
		{#each items as item (item.key)}
			{#if item.href}
				<a
					href={item.href}
					class={ROW}
					onclick={() => (open = false)}
					data-testid="quick-{item.key}"
				>
					{@render row(item)}
				</a>
			{:else}
				<button
					type="button"
					class="{ROW} w-full text-left"
					onclick={() => {
						open = false;
						onopen?.(item.key);
					}}
					data-testid="quick-{item.key}"
				>
					{@render row(item)}
				</button>
			{/if}
		{/each}
		{#if routines.length}
			<p class="px-2 pt-1 text-lg font-semibold text-muted">Routinen</p>
			<div class="grid grid-cols-2 gap-2">
				{#each routines as r (r.id)}
					<button
						type="button"
						class="{ROW} text-left"
						onclick={() => {
							open = false;
							onroutine?.(r.say);
						}}
						data-testid="quick-routine"
					>
						<span class="text-3xl" aria-hidden="true">{r.icon}</span>
						<span class="min-w-0 text-lg leading-tight font-bold">{r.name}</span>
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}

{#snippet row(item: QuickItem)}
	<span class="text-4xl" aria-hidden="true">{item.icon}</span>
	<span class="min-w-0 grow">
		<span class="block text-xl leading-tight font-bold">{item.title}</span>
		<span class="block truncate text-lg text-muted">{item.detail}</span>
	</span>
	{#if item.recent}
		<span class="shrink-0 rounded-full bg-overlay px-3 py-0.5 text-base font-semibold text-muted">
			vorhin
		</span>
	{/if}
{/snippet}
