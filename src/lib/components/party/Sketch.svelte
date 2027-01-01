<script lang="ts">
	import { INK } from '#lib/spieleabend.js';

	/** Die Zeichnung vom Handy, live am Fernseher (Koordinaten 0–1000) */
	let { strokes }: { strokes: { id: number; c: number; w: number; p: number[] }[] } = $props();

	const path = (p: number[]) => {
		if (p.length < 2) return '';
		let d = `M${p[0]} ${p[1]}`;
		if (p.length === 2) return `${d} l0.1 0`;
		for (let i = 2; i < p.length; i += 2) d += ` L${p[i]} ${p[i + 1]}`;
		return d;
	};
</script>

<svg
	viewBox="0 0 1000 1000"
	class="aspect-square h-full max-h-full rounded-3xl bg-white shadow-2xl"
	role="img"
	aria-label="Zeichnung"
	data-testid="party-sketch"
>
	{#each strokes as s (s.id)}
		<path
			d={path(s.p)}
			fill="none"
			stroke={INK[s.c] ?? INK[0]}
			stroke-width={s.c === INK.length - 1 ? 60 : s.w ? 24 : 9}
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	{/each}
</svg>
