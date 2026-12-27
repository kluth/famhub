<script lang="ts">
	import type { FocusItem } from '#lib/focus.js';
	import { TILE_BG, TONE_TILE } from '#lib/tiles.js';
	import Avatar from './Avatar.svelte';

	type Member = { id: string; displayName: string; avatar: string; color: string };

	let { hero, more, members }: { hero: FocusItem; more: FocusItem[]; members: Member[] } = $props();

	function people(ids: string[]) {
		return ids.flatMap((id) => members.find((m) => m.id === id) ?? []).slice(0, 4);
	}
</script>

<!-- Das Wichtigste gerade: breite Kachel, Farbe nach Dringlichkeit; rechts, was danach kommt -->
<section
	class="tile col-span-2 p-0! {TILE_BG[TONE_TILE[hero.tone]]}"
	aria-label="Im Blick"
	data-testid="focus"
>
	<div class="grid min-h-0 grow grid-cols-[minmax(0,1fr)_15.5rem]">
		<svelte:element
			this={hero.href ? 'a' : 'div'}
			href={hero.href}
			class="flex min-w-0 items-center gap-5 py-5 pr-3 pl-6 {hero.href
				? 'transition-transform active:scale-[0.99]'
				: ''}"
			data-testid="focus-hero"
			data-key={hero.key}
		>
			{#if hero.image}
				<img src={hero.image} alt="" class="size-32 shrink-0 rounded-[1.25rem] object-cover" />
			{:else}
				<span class="tile-icon size-24 text-6xl leading-none" aria-hidden="true">{hero.icon}</span>
			{/if}
			<span class="min-w-0 grow">
				<span class="block text-xl font-black text-muted">{hero.eyebrow}</span>
				<span
					class="mt-0.5 line-clamp-3 text-4xl leading-[1.08] font-black [overflow-wrap:anywhere]"
					data-testid="focus-title"
				>
					{hero.title}
				</span>
				{#if hero.detail}
					<span class="mt-1 line-clamp-2 text-2xl leading-snug font-bold text-muted tabular-nums">
						{hero.detail}
					</span>
				{/if}
			</span>
			{#if hero.memberIds.length}
				<span class="flex shrink-0 -space-x-3">
					{#each people(hero.memberIds) as m (m.id)}
						<Avatar member={m} size="md" />
					{/each}
				</span>
			{/if}
		</svelte:element>

		{#if more.length}
			<ul class="flex min-h-0 flex-col gap-2 overflow-hidden py-3 pr-3" aria-label="Danach">
				{#each more.slice(0, 3) as item (item.key)}
					<li class="min-h-0">
						<svelte:element
							this={item.href ? 'a' : 'div'}
							href={item.href}
							class="flex items-center gap-2.5 rounded-[1.1rem] bg-white/45 px-3 py-1.5 {item.href
								? 'active:bg-white/70'
								: ''}"
							data-testid="focus-item"
							data-key={item.key}
						>
							{#if item.image}
								<img src={item.image} alt="" class="size-10 shrink-0 rounded-lg object-cover" />
							{:else}
								<span class="text-3xl leading-none" aria-hidden="true">{item.icon}</span>
							{/if}
							<span class="min-w-0 grow">
								<span class="block truncate text-sm font-black text-muted">{item.eyebrow}</span>
								<span
									class="line-clamp-2 text-base leading-tight font-bold [overflow-wrap:anywhere]"
								>
									{item.title}
								</span>
								{#if item.detail}
									<span class="block truncate text-sm font-semibold text-muted tabular-nums">
										{item.detail}
									</span>
								{/if}
							</span>
						</svelte:element>
					</li>
				{/each}
			</ul>
		{:else}
			<p
				class="m-3 ml-0 flex flex-col items-center justify-center gap-2 rounded-[1.1rem] bg-white/35 p-4 text-center text-lg font-bold"
			>
				<span class="text-4xl" aria-hidden="true">🌿</span>
				Sonst steht heute nichts an.
			</p>
		{/if}
	</div>
</section>
