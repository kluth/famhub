<script lang="ts">
	import Figure from './Figure.svelte';
	/** Emojis von den Handys steigen am Fernseher auf – jede Reaktion genau einmal */
	let {
		reactions,
		onnew
	}: { reactions: { id: number; emoji: string; avatar: string }[]; onnew?: () => void } = $props();

	type Flyer = { id: number; emoji: string; avatar: string; left: number; drift: number };
	let flyers = $state<Flyer[]>([]);
	let seen = 0;
	let started = false;

	$effect(() => {
		// Beim ersten Laden nichts Altes nachspielen
		if (!started) {
			started = true;
			seen = Math.max(0, ...reactions.map((r) => r.id));
			return;
		}
		const fresh = reactions.filter((r) => r.id > seen);
		if (!fresh.length) return;
		seen = Math.max(...fresh.map((r) => r.id));
		for (const r of fresh) {
			const f = {
				...r,
				left: 8 + Math.random() * 84,
				drift: Math.round((Math.random() - 0.5) * 160)
			};
			flyers = [...flyers, f].slice(-30);
			setTimeout(() => (flyers = flyers.filter((x) => x.id !== f.id)), 3600);
		}
		onnew?.();
	});
</script>

<div class="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
	{#each flyers as f (f.id)}
		<span class="flyer" data-testid="party-flyer" style="left: {f.left}%; --drift: {f.drift}px">
			<span class="text-7xl drop-shadow-lg">{f.emoji}</span>
			<span class="badge"><Figure figure={f.avatar} crop="head" size={26} /></span>
		</span>
	{/each}
</div>

<style>
	.flyer {
		position: absolute;
		bottom: -100px;
		display: flex;
		flex-direction: column;
		align-items: center;
		animation: fly 3.5s cubic-bezier(0.2, 0.7, 0.4, 1) forwards;
	}
	.badge {
		margin-top: -14px;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.85);
		padding: 0 6px;
		font-size: 22px;
	}
	@keyframes fly {
		0% {
			transform: translate(0, 0) scale(0.4);
			opacity: 0;
		}
		12% {
			transform: translate(calc(var(--drift) * 0.2), -120px) scale(1.2);
			opacity: 1;
		}
		80% {
			opacity: 1;
		}
		100% {
			transform: translate(var(--drift), -70vh) scale(0.9) rotate(12deg);
			opacity: 0;
		}
	}
</style>
