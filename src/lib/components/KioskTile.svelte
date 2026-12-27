<script lang="ts">
	import type { Snippet } from 'svelte';
	import type House from '@lucide/svelte/icons/house';
	import { TILE_BG, type TileColor, type TileShape } from '#lib/tiles.js';

	let {
		color,
		icon: Icon,
		title,
		sub = null,
		badge = null,
		href = null,
		onclick,
		shape = 'normal',
		testid,
		badgeTestid,
		heading = false,
		area,
		children
	}: {
		color: TileColor;
		icon: typeof House;
		title: string;
		sub?: string | null;
		badge?: number | string | null;
		/** Kachel öffnet einen Bereich … */
		href?: string | null;
		/** … oder tut etwas am Tablet. Ohne beides ist sie ein Abschnitt mit eigenen Knöpfen. */
		onclick?: () => void;
		shape?: TileShape;
		testid?: string;
		badgeTestid?: string;
		/** Titel als Überschrift (für Abschnitte, die man per Überschrift findet) */
		heading?: boolean;
		/** Bereichsname für Vorleser, wenn der Titel etwas anderes zeigt (z. B. das Gericht) */
		area?: string;
		/** Eigener Inhalt unter einer kleinen Kopfzeile statt großem Titel */
		children?: Snippet;
	} = $props();

	const cls = $derived(
		`tile ${TILE_BG[color]} ${shape === 'wide' ? 'col-span-2' : shape === 'tall' ? 'row-span-2' : ''} ${children ? 'gap-3' : 'justify-between'}`
	);
</script>

{#if href}
	<a {href} class="{cls} transition-transform active:scale-[0.98]" data-testid={testid}>
		{@render content()}
	</a>
{:else if onclick}
	<button
		type="button"
		{onclick}
		class="{cls} transition-transform active:scale-[0.98]"
		data-testid={testid}
	>
		{@render content()}
	</button>
{:else}
	<section aria-label={heading ? undefined : title} class={cls} data-testid={testid}>
		{@render content()}
	</section>
{/if}

{#snippet content()}
	{#if children}
		<span class="flex shrink-0 items-center gap-3">
			<span class="tile-icon size-11">
				<Icon class="size-6" strokeWidth={2} aria-hidden="true" />
			</span>
			{#if heading}
				<h2 class="min-w-0 grow truncate text-2xl leading-tight font-black">{title}</h2>
			{:else}
				<span class="min-w-0 grow truncate text-2xl leading-tight font-black">{title}</span>
			{/if}
			{#if badge}
				<span
					class="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-full bg-on-tile px-2.5 text-xl font-black text-white tabular-nums"
					data-testid={badgeTestid}
				>
					{badge}
				</span>
			{/if}
		</span>
		{@render children()}
	{:else}
		<span class="flex w-full items-start justify-between">
			<span class="tile-icon size-16">
				<Icon class="size-9" strokeWidth={2} aria-hidden="true" />
			</span>
			{#if badge}
				<span
					class="flex h-13 min-w-13 items-center justify-center rounded-full bg-on-tile px-3 text-2xl font-black text-white tabular-nums"
					data-testid={badgeTestid}
				>
					{badge}
				</span>
			{/if}
		</span>
		<span class="flex min-w-0 flex-col gap-0.5">
			<span class="line-clamp-2 text-[2rem] leading-[1.05] font-black [overflow-wrap:anywhere]">
				{#if area}<span class="sr-only">{area}: </span>{/if}{title}
			</span>
			{#if sub}
				<span class="line-clamp-2 text-xl leading-snug font-bold text-muted">{sub}</span>
			{/if}
		</span>
	{/if}
{/snippet}
