<script lang="ts">
	let {
		icon,
		text,
		ondone,
		duration = 2200
	}: { icon: string; text: string; ondone: () => void; duration?: number } = $props();

	const CONFETTI = ['⭐', '🎉', '✨', '🌟', '🎊'];
	// Zufällige, aber feste Positionen pro Anzeige
	const pieces = Array.from({ length: 18 }, (_, i) => ({
		emoji: CONFETTI[i % CONFETTI.length],
		left: Math.round(Math.random() * 100),
		delay: Math.round(Math.random() * 400),
		size: 24 + Math.round(Math.random() * 24)
	}));

	$effect(() => {
		const timer = setTimeout(ondone, duration);
		return () => clearTimeout(timer);
	});
</script>

<button
	type="button"
	class="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 overflow-hidden bg-teal-900/50"
	onclick={ondone}
	aria-label="Schließen"
>
	{#each pieces as p, i (i)}
		<span
			class="confetti absolute top-0"
			style="left: {p.left}%; animation-delay: {p.delay}ms; font-size: {p.size}px;"
			aria-hidden="true"
		>
			{p.emoji}
		</span>
	{/each}
	<span class="pop text-[10rem] leading-none" aria-hidden="true">{icon}</span>
	<span
		class="pop rounded-3xl bg-white px-10 py-5 text-4xl font-bold text-teal-800 shadow-2xl"
		role="status"
	>
		{text}
	</span>
</button>

<style>
	.pop {
		animation: pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) both;
	}
	.confetti {
		animation: fall 1.8s ease-in both;
	}
	@keyframes pop {
		from {
			transform: scale(0.3);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@keyframes fall {
		from {
			transform: translateY(-10vh) rotate(0deg);
			opacity: 1;
		}
		to {
			transform: translateY(110vh) rotate(540deg);
			opacity: 0.6;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pop,
		.confetti {
			animation: none;
		}
		.confetti {
			display: none;
		}
	}
</style>
