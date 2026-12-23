<script lang="ts">
	import type { FocusItem, FocusTone } from '#lib/focus.js';
	import Avatar from './Avatar.svelte';

	type Member = { id: string; displayName: string; avatar: string; color: string };

	let { hero, more, members }: { hero: FocusItem; more: FocusItem[]; members: Member[] } = $props();

	const HERO: Record<FocusTone, string> = {
		alert: 'border-danger bg-danger-soft',
		warn: 'border-warn bg-warn-soft',
		happy: 'border-accent bg-accent-soft',
		info: 'border-line-strong/60 bg-raised',
		calm: 'border-line bg-surface'
	};
	const EYEBROW: Record<FocusTone, string> = {
		alert: 'text-danger',
		warn: 'text-warn',
		happy: 'text-accent',
		info: 'text-info',
		calm: 'text-muted'
	};

	function people(ids: string[]) {
		return ids.flatMap((id) => members.find((m) => m.id === id) ?? []).slice(0, 4);
	}
</script>

<section
	class="grid shrink-0 grid-cols-[minmax(0,1fr)_16rem] gap-4"
	aria-label="Im Blick"
	data-testid="focus"
>
	<svelte:element
		this={hero.href ? 'a' : 'div'}
		href={hero.href}
		class="flex min-h-48 items-center gap-5 rounded-card border-2 px-6 py-5 {HERO[
			hero.tone
		]} {hero.href ? 'active:scale-[0.99]' : ''}"
		data-testid="focus-hero"
		data-key={hero.key}
	>
		{#if hero.image}
			<img src={hero.image} alt="" class="size-36 shrink-0 rounded-card object-cover" />
		{:else}
			<span class="text-6xl leading-none" aria-hidden="true">{hero.icon}</span>
		{/if}
		<span class="min-w-0 grow">
			<span class="block text-xl font-bold {EYEBROW[hero.tone]}">{hero.eyebrow}</span>
			<span
				class="mt-1 block text-4xl leading-tight font-bold [overflow-wrap:anywhere]"
				data-testid="focus-title"
			>
				{hero.title}
			</span>
			{#if hero.detail}
				<span class="mt-2 block text-2xl text-muted tabular-nums">{hero.detail}</span>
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
		<ul class="flex min-h-0 flex-col gap-2.5" aria-label="Danach">
			{#each more as item (item.key)}
				<li>
					<svelte:element
						this={item.href ? 'a' : 'div'}
						href={item.href}
						class="flex items-center gap-3 rounded-control border border-line bg-surface px-3 py-2 {item.href
							? 'active:bg-overlay'
							: ''}"
						data-testid="focus-item"
						data-key={item.key}
					>
						{#if item.image}
							<img src={item.image} alt="" class="size-12 shrink-0 rounded-control object-cover" />
						{:else}
							<span class="text-3xl leading-none" aria-hidden="true">{item.icon}</span>
						{/if}
						<span class="min-w-0 grow">
							<span class="block text-sm font-bold {EYEBROW[item.tone]}">{item.eyebrow}</span>
							<span class="block text-lg leading-tight font-semibold break-words hyphens-auto">
								{item.title}
							</span>
							{#if item.detail}
								<span class="block text-sm text-muted tabular-nums">{item.detail}</span>
							{/if}
						</span>
					</svelte:element>
				</li>
			{/each}
		</ul>
	{:else}
		<p
			class="flex flex-col items-center justify-center gap-2 rounded-control border border-dashed border-line p-4 text-center text-lg text-muted"
		>
			<span class="text-4xl" aria-hidden="true">🌿</span>
			Sonst steht heute nichts an.
		</p>
	{/if}
</section>
