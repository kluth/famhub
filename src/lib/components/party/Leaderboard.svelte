<script lang="ts">
	import { flip } from 'svelte/animate';
	import CountUp from './CountUp.svelte';

	/** Punktestand mit Balken, die wachsen, und Plätzen, die sich sichtbar tauschen */
	let {
		players,
		phase
	}: {
		players: {
			id: string;
			name: string;
			avatar: string;
			score: number;
			streak: number;
			answered: boolean;
			gained: number;
			drawer: boolean;
			place: number;
		}[];
		phase: string;
	} = $props();

	const max = $derived(Math.max(1, ...players.map((p) => p.score)));
</script>

<ol class="flex flex-col gap-2" data-testid="party-scores">
	{#each players as p (p.id)}
		<li
			animate:flip={{ duration: 700 }}
			class="relative flex items-center gap-2 overflow-hidden rounded-2xl bg-[#07050f]/70 px-3 py-2 text-lg text-white"
		>
			<span
				class="absolute inset-y-0 left-0 bg-linear-to-r from-[#8e5be8]/50 to-[#ff4f8b]/40 transition-[width] duration-1000"
				style="width: {(p.score / max) * 100}%"
				aria-hidden="true"
			></span>
			<span class="relative w-6 text-center font-black text-white/80">{p.place}</span>
			<span class="relative text-2xl" aria-hidden="true">{p.avatar}</span>
			<span class="relative grow truncate font-semibold">{p.name}</span>
			{#if p.streak >= 2}
				<span class="relative font-bold text-[#ffb36b]" aria-label="{p.streak} richtig in Folge">
					🔥{p.streak}
				</span>
			{/if}
			{#if phase === 'question'}
				<span
					class="relative"
					aria-label={p.drawer ? 'malt' : p.answered ? 'fertig' : 'denkt noch'}
				>
					{p.drawer ? '✏️' : p.answered ? '✅' : '💭'}
				</span>
			{:else if phase === 'reveal' && p.gained}
				<span class="gain relative font-black text-[#ffe17a]">+{p.gained}</span>
			{/if}
			<span class="relative font-black"><CountUp value={p.score} /></span>
		</li>
	{/each}
</ol>

<style>
	.gain {
		animation: gain 0.8s cubic-bezier(0.2, 1.6, 0.4, 1) both;
	}
	@keyframes gain {
		from {
			transform: translateY(20px) scale(0.3);
		}
		to {
			transform: translateY(0) scale(1);
		}
	}
</style>
