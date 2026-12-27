<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ThumbsDown from '@lucide/svelte/icons/thumbs-down';
	import ThumbsUp from '@lucide/svelte/icons/thumbs-up';
	import { TILE_BG, type TileColor } from '#lib/tiles.js';
	import Avatar from './Avatar.svelte';

	type Chore = { choreId: string; title: string; icon: string; points: number };

	let {
		member,
		color,
		points,
		next,
		chores,
		hint,
		ondone,
		onclose
	}: {
		member: { id: string; displayName: string; avatar: string; color: string };
		color: TileColor;
		points: number | null;
		/** Nächste Belohnung, die noch nicht reicht */
		next: { title: string; icon: string; cost: number } | null;
		/** Offene Aufgaben dieser Person, die eigenen zuerst */
		chores: Chore[];
		/** Das Wichtigste für diese Person (Termin, Abholen, Wetter …) */
		hint: string | null;
		ondone: (chore: Chore) => void;
		onclose: () => void;
	} = $props();

	let index = $state(0);
	const shown = $derived(
		chores.length ? [0, 1].map((i) => chores[(index + i) % chores.length]) : []
	);
	const current = $derived(shown[0] ?? null);
	const pairs = $derived(chores.length > 1 ? shown : shown.slice(0, 1));
</script>

<!-- Erkannt: persönliche Karte, wenn die Kamera jemanden begrüßt hat -->
<div
	class="scrim z-[65] p-10"
	role="presentation"
	onpointerdown={(e) => {
		if (e.target === e.currentTarget) onclose();
	}}
>
	<div
		class="tile min-h-[30rem] w-[62.5rem] max-w-full gap-6 rounded-[2.5rem] px-11 py-9 {TILE_BG[
			color
		]}"
		role="dialog"
		aria-modal="true"
		aria-labelledby="welcome-name"
		data-testid="welcome"
	>
		<div class="flex items-center gap-5">
			<Avatar {member} size="xl" />
			<div class="min-w-0">
				<h2 id="welcome-name" class="text-[3.5rem] leading-none font-black">
					Hi {member.displayName}!
				</h2>
				{#if points !== null}
					<p class="mt-2 text-[1.6rem] font-extrabold" data-testid="welcome-points">
						★ {points} Sterne{#if next}
							– noch {next.cost - points} bis {next.icon}
							{next.title}{/if}
					</p>
				{/if}
			</div>
		</div>

		{#if pairs.length}
			<ul class="grid grid-cols-2 gap-4" aria-label="Deine Aufgaben">
				{#each pairs as chore, i (chore.choreId + i)}
					<li
						class="flex h-[9.5rem] flex-col justify-between rounded-[1.75rem] px-6 py-5 {i === 0
							? 'border-[5px] border-on-tile bg-white/75'
							: 'bg-white/50'}"
						data-testid="welcome-chore"
					>
						<span class="flex items-center gap-3 text-[2rem] leading-tight font-black">
							<span aria-hidden="true">{chore.icon}</span>
							<span class="line-clamp-2 [overflow-wrap:anywhere]">{chore.title}</span>
						</span>
						<span class="text-2xl font-extrabold">
							★ {chore.points}{i === 0 ? ' · jetzt dran' : ' · danach'}
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="rounded-[1.75rem] bg-white/60 px-6 py-5 text-[2rem] font-black">
				Heute ist alles erledigt ✓
			</p>
		{/if}

		{#if hint}
			<p class="text-[1.6rem] leading-snug font-extrabold" data-testid="welcome-hint">{hint}</p>
		{/if}

		<div class="mt-auto flex gap-4">
			{#if current}
				<button
					type="button"
					class="flex h-24 flex-1 items-center justify-center gap-3.5 rounded-[1.75rem] bg-on-tile text-[1.6rem] font-black text-white active:scale-[0.98]"
					onclick={() => current && ondone(current)}
				>
					<ThumbsUp class="size-10" aria-hidden="true" />Fertig!
				</button>
			{/if}
			<button
				type="button"
				class="flex h-24 flex-1 items-center justify-center gap-3.5 rounded-[1.75rem] bg-on-tile text-[1.6rem] font-black text-white active:scale-[0.98]"
				onclick={onclose}
			>
				<ThumbsDown class="size-10" aria-hidden="true" />Noch nicht
			</button>
			{#if chores.length > 1}
				<button
					type="button"
					class="flex h-24 flex-1 items-center justify-center gap-3.5 rounded-[1.75rem] bg-on-tile text-[1.6rem] font-black text-white active:scale-[0.98]"
					onclick={() => (index = (index + 1) % chores.length)}
				>
					<ArrowRight class="size-10" aria-hidden="true" />Weiter
				</button>
			{/if}
		</div>
	</div>
</div>
