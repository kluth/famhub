<script lang="ts">
	import Figure from './Figure.svelte';
	import CountUp from './CountUp.svelte';

	/** Schätzungen als Zahlenstrahl: Tipps fallen als Stecknadeln, dann knallt die Lösung hinein */
	let {
		answer,
		unit,
		guesses
	}: {
		answer: number;
		unit: string;
		guesses: { name: string; avatar: string; value: number; points: number }[];
	} = $props();

	const range = $derived.by(() => {
		const values = [answer, ...guesses.map((g) => g.value)];
		// Ausreißer nicht den ganzen Strahl bestimmen lassen: höchstens das Vierfache der Lösung
		const span = Math.max(Math.abs(answer) * 4, 10);
		const lo = Math.max(Math.min(...values), answer - span);
		const hi = Math.min(Math.max(...values), answer + span);
		const pad = Math.max((hi - lo) * 0.08, 1);
		return { lo: lo - pad, hi: hi + pad };
	});
	const pos = (v: number) =>
		Math.max(1, Math.min(99, ((v - range.lo) / (range.hi - range.lo)) * 100));
	const fmt = new Intl.NumberFormat('de-DE');
</script>

<div
	class="flex grow flex-col justify-center gap-6 rounded-3xl bg-[#07050f]/75 p-6 text-white"
	data-testid="party-reveal"
>
	<p class="text-center text-3xl">
		Richtig: <strong class="truth-num text-7xl font-black text-[#ffe17a]">
			<CountUp value={answer} duration={1600} />
		</strong>
		{unit}
	</p>
	<div class="relative mx-8 h-56">
		<div class="absolute inset-x-0 bottom-10 h-2 rounded-full bg-white/40"></div>
		{#each guesses as g, i (i)}
			<div
				class="pin absolute bottom-12 flex -translate-x-1/2 flex-col items-center"
				style="left: {pos(g.value)}%; animation-delay: {300 + i * 150}ms; z-index: {10 - i}"
			>
				<span class="rounded-full bg-white px-2 text-base font-bold text-[#1d1a2b]">
					{g.name}{g.points ? ` +${g.points}` : ''}
				</span>
				<Figure figure={g.avatar} crop="head" size={44} />
				<span class="text-sm text-white/85 tabular-nums">{fmt.format(g.value)}</span>
				<span class="h-6 w-1 bg-white/70"></span>
			</div>
		{/each}
		<div
			class="truth absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
			style="left: {pos(answer)}%"
		>
			<span class="h-48 w-1.5 rounded-full bg-[#ffe17a] shadow-[0_0_24px_#ffe17a]"></span>
			<span class="text-3xl" aria-hidden="true">🎯</span>
		</div>
	</div>
	{#if !guesses.length}<p class="text-center text-2xl text-white/85">Niemand hat geschätzt.</p>{/if}
</div>

<style>
	.pin {
		animation: drop 0.7s cubic-bezier(0.3, 1.5, 0.5, 1) both;
	}
	.truth {
		animation: slam 0.5s cubic-bezier(0.2, 1.8, 0.4, 1) 1.2s both;
	}
	@keyframes drop {
		from {
			transform: translate(-50%, -300px);
			opacity: 0;
		}
		to {
			transform: translate(-50%, 0);
			opacity: 1;
		}
	}
	@keyframes slam {
		from {
			transform: translate(-50%, 0) scaleY(0);
			transform-origin: bottom;
		}
		to {
			transform: translate(-50%, 0) scaleY(1);
		}
	}
</style>
