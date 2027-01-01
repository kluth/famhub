<script lang="ts">
	import { untrack } from 'svelte';
	import CountUp from './CountUp.svelte';
	import Figure from './Figure.svelte';

	/**
	 * Siegerehrung als kleine Show: erst Platz 3, dann 2, dann Trommelwirbel und der Sieg –
	 * mit Krone, Konfetti und Ehrenpreisen. `onstage` meldet jeden Schritt (für Sound/Konfetti).
	 */
	let {
		board,
		awards,
		onstage
	}: {
		board: { id: string; name: string; avatar: string; score: number; place: number }[];
		awards: { icon: string; title: string; name: string; detail: string }[];
		onstage?: (step: number) => void;
	} = $props();

	let step = $state(0);
	$effect(() => {
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) {
			step = 4;
			untrack(() => onstage?.(3));
			return;
		}
		const times = [600, 2000, 3400, 5600];
		const timers = times.map((t, i) =>
			setTimeout(() => {
				step = i + 1;
				onstage?.(i);
			}, t)
		);
		return () => timers.forEach(clearTimeout);
	});

	// Reihenfolge auf dem Podest: 2 – 1 – 3
	const slots = $derived(
		[1, 0, 2].map((i) => ({ p: board[i], rank: i })).filter((s) => s.p !== undefined)
	);
	const shown = (rank: number) => (rank === 2 ? step >= 1 : rank === 1 ? step >= 2 : step >= 3);
	const HEIGHTS = ['h-32', 'h-24', 'h-16'];
	const COLORS = [
		'from-[#ffe17a] to-[#f2a413]',
		'from-[#dfe6f0] to-[#9aa7b8]',
		'from-[#ffb36b] to-[#c46a2a]'
	];
</script>

<div class="flex grow flex-col items-center gap-3" data-testid="party-podium">
	<h2 id="podium-heading" class="title text-5xl font-black text-white drop-shadow-xl">
		🏆 Siegerehrung
	</h2>
	<ol class="flex items-end justify-center gap-6">
		{#each slots as s (s.p.id)}
			<li class="flex w-56 flex-col items-center gap-1">
				<div class="pop flex flex-col items-center {shown(s.rank) ? 'in' : 'out'}">
					{#if s.rank === 0}
						<span class="crown -mb-3 text-4xl" aria-hidden="true">👑</span>
					{/if}
					<Figure
						figure={s.p.avatar}
						mood={s.rank === 0 ? (step >= 4 ? 'cheer' : 'happy') : step >= 4 ? 'happy' : 'idle'}
						size={s.rank === 0 ? 140 : 112}
						seed={s.rank}
					/>
					<span class="text-2xl font-black text-white">{s.p.name}</span>
					<span class="text-xl text-white/85">
						{#if shown(s.rank)}<CountUp value={s.p.score} duration={1500} />{/if} Punkte
					</span>
				</div>
				<span
					class="pillar flex w-full items-start justify-center rounded-t-3xl bg-linear-to-b pt-2 text-5xl font-black text-[#1d1a2b] shadow-2xl {COLORS[
						s.rank
					]} {shown(s.rank) ? HEIGHTS[s.rank] : 'h-4'}"
				>
					{s.p.place}
				</span>
			</li>
		{/each}
	</ol>
	{#if board.length > 3}
		<p class="rounded-full bg-[#07050f]/70 px-5 py-2 text-xl text-white">
			{board
				.slice(3)
				.map((p) => `${p.place}. ${p.name} (${p.score})`)
				.join(' · ')}
		</p>
	{/if}
	{#if awards.length && step >= 4}
		<ul class="flex w-full max-w-5xl flex-wrap justify-center gap-3" data-testid="party-awards">
			{#each awards as a, i (a.title)}
				<li
					class="award flex w-80 items-center gap-3 rounded-2xl bg-[#07050f]/75 p-3 text-white"
					style="animation-delay: {i * 180}ms"
				>
					<span class="text-4xl" aria-hidden="true">{a.icon}</span>
					<span class="flex flex-col leading-tight">
						<span class="text-sm font-bold tracking-wide text-[#ffe17a] uppercase">{a.title}</span>
						<span class="text-xl font-black">{a.name}</span>
						<span class="text-sm text-white/80">{a.detail}</span>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.title {
		animation: title 1s cubic-bezier(0.2, 1.6, 0.4, 1) both;
	}
	.pop {
		transition:
			transform 0.6s cubic-bezier(0.2, 1.6, 0.4, 1),
			opacity 0.4s;
	}
	.out {
		transform: translateY(40px) scale(0.4);
		opacity: 0;
	}
	.in {
		transform: none;
		opacity: 1;
	}
	.pillar {
		transition: height 0.8s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.crown {
		animation: crown 0.9s cubic-bezier(0.3, 1.6, 0.5, 1) both;
	}
	.award {
		animation: title 0.6s cubic-bezier(0.2, 1.6, 0.4, 1) both;
	}
	@keyframes title {
		from {
			transform: scale(0.3) rotate(-6deg);
			opacity: 0;
		}
		to {
			transform: none;
			opacity: 1;
		}
	}
	@keyframes crown {
		from {
			transform: translateY(-200px) rotate(-30deg);
		}
		to {
			transform: translateY(0) rotate(0);
		}
	}
</style>
