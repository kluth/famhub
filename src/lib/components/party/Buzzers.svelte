<script lang="ts">
	import Figure from './Figure.svelte';
	import CountUp from './CountUp.svelte';
	import { figureById, revealMood, type Mood } from '#lib/party-figures.js';

	/**
	 * Die Mitspieler als Figuren hinter ihren Pulten – wie in einer Spielshow.
	 * Der Buzzer leuchtet, sobald jemand geantwortet hat; bei der Auflösung jubeln die Richtigen.
	 */
	let {
		players,
		phase,
		testid = 'party-scores',
		size: fixed,
		onkick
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
			leader?: boolean;
			place?: number;
		}[];
		phase: string;
		testid?: string;
		size?: number;
		onkick?: (id: string, name: string) => void;
	} = $props();

	const size = $derived(fixed ?? (players.length <= 4 ? 118 : players.length <= 6 ? 102 : 86));

	function moodOf(p: (typeof players)[number]): Mood {
		if (phase === 'lobby') return 'wave';
		if (phase === 'question') return p.drawer ? 'happy' : p.answered ? 'locked' : 'think';
		if (phase === 'reveal') return revealMood(p);
		return 'idle';
	}
	function lit(p: (typeof players)[number]): 'on' | 'win' | 'miss' | 'off' {
		if (phase === 'question') return p.answered || p.drawer ? 'on' : 'off';
		if (phase === 'reveal') return p.gained > 0 ? 'win' : p.answered ? 'miss' : 'off';
		return phase === 'lobby' ? 'on' : 'off';
	}
	function status(p: (typeof players)[number]): string {
		if (phase === 'question') return p.drawer ? 'malt' : p.answered ? 'fertig' : 'denkt noch';
		if (phase === 'reveal') return p.gained > 0 ? `plus ${p.gained}` : 'keine Punkte';
		return '';
	}
</script>

<ol class="flex items-end justify-center gap-3" data-testid={testid}>
	{#each players as p, i (p.id)}
		{@render pult(p, i)}
	{/each}
</ol>

{#snippet pult(p: (typeof players)[number], i: number)}
	<li class="joined flex flex-col items-center" style="animation-delay: {i * 90}ms">
		<div class="relative">
			{#if phase === 'reveal' && p.gained > 0}
				<span
					class="gain absolute -top-2 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#ffe17a] px-2 text-lg font-black whitespace-nowrap text-[#1d1a2b] shadow-lg"
				>
					+{p.gained}
				</span>
			{/if}
			{#if p.streak >= 2}
				<span
					class="absolute top-6 -right-3 z-10 text-xl font-black text-[#ffb36b]"
					aria-hidden="true"
				>
					🔥{p.streak}
				</span>
			{/if}
			<Figure figure={p.avatar} mood={moodOf(p)} {size} seed={i} />
		</div>
		<div
			class="pult relative -mt-5 flex flex-col items-center rounded-t-2xl rounded-b-lg px-2 pt-4 pb-1.5 text-white"
			style="width: {size * 0.95}px; --accent: {figureById(p.avatar).accent}"
		>
			<span class="buzzer buzzer-{lit(p)} absolute -top-3 h-6 w-3/5 rounded-full" aria-hidden="true"
			></span>
			<span class="w-full truncate text-center text-base leading-tight font-black">{p.name}</span>
			<span class="text-lg leading-tight font-black text-[#ffe17a] tabular-nums">
				<CountUp value={p.score} />
			</span>
			{#if p.place}<span class="sr-only">Platz {p.place}</span>{/if}
			{#if status(p)}<span class="sr-only">{status(p)}</span>{/if}
			{#if p.leader}
				<span class="text-[0.65rem] leading-none text-white/85">Spielleitung</span>
			{/if}
			{#if onkick}
				<button
					class="absolute -top-2 -right-2 h-7 w-7 rounded-full bg-white text-sm font-black text-[#39344f] shadow"
					aria-label="{p.name} entfernen"
					onclick={() => onkick(p.id, p.name)}
				>
					✕
				</button>
			{/if}
		</div>
	</li>
{/snippet}

<style>
	.pult {
		background: linear-gradient(180deg, #2c2450 0%, #15102c 100%);
		box-shadow:
			inset 0 3px 0 rgb(255 255 255 / 0.15),
			0 10px 24px rgb(0 0 0 / 0.5);
		border-top: 4px solid var(--accent);
	}
	.buzzer {
		background: radial-gradient(circle at 50% 30%, #ffffff55, transparent 60%), var(--accent);
		filter: saturate(0.35) brightness(0.55);
		transition:
			filter 0.25s,
			box-shadow 0.25s;
	}
	.buzzer-on {
		filter: none;
		box-shadow: 0 0 18px var(--accent);
	}
	.buzzer-win {
		background: radial-gradient(circle at 50% 30%, #ffffff77, transparent 60%), #3ee07d;
		filter: none;
		animation: flash 0.5s steps(2) infinite;
	}
	.buzzer-miss {
		background: #e8455a;
		filter: brightness(0.7);
	}
	.joined {
		animation: rise 0.6s cubic-bezier(0.2, 1.5, 0.4, 1) both;
	}
	.gain {
		animation: float 0.9s cubic-bezier(0.2, 1.6, 0.4, 1) both;
	}
	@keyframes flash {
		50% {
			box-shadow: 0 0 26px #3ee07d;
		}
	}
	@keyframes rise {
		from {
			transform: translateY(80px);
			opacity: 0;
		}
		to {
			transform: none;
			opacity: 1;
		}
	}
	@keyframes float {
		from {
			transform: translate(-50%, 30px) scale(0.3);
			opacity: 0;
		}
		to {
			transform: translate(-50%, 0) scale(1);
			opacity: 1;
		}
	}
</style>
