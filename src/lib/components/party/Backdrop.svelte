<script lang="ts">
	/** Bühne des Spieleabends: wabernde Farbwolken, schwebende Formen, Scheinwerfer bei der Ehrung */
	let { mood = 'lobby' }: { mood?: 'lobby' | 'play' | 'reveal' | 'podium' } = $props();

	const SHAPES = ['▲', '◆', '●', '■'];
	const COLORS = ['#ff9db5', '#8fc2ff', '#ffe17a', '#7ee0a8'];
	// Feste Zufallswerte je Anzeige
	const floaters = Array.from({ length: 16 }, (_, i) => ({
		shape: SHAPES[i % 4],
		color: COLORS[(i * 3) % 4],
		left: (i * 37 + 11) % 100,
		size: 28 + ((i * 53) % 60),
		duration: 14 + ((i * 7) % 12),
		delay: -((i * 29) % 20)
	}));
</script>

<div class="stage mood-{mood}" aria-hidden="true">
	<div class="blob b1"></div>
	<div class="blob b2"></div>
	<div class="blob b3"></div>
	<div class="blob b4"></div>
	<div class="grid-floor"></div>
	{#each floaters as f, i (i)}
		<span
			class="floater"
			style="left: {f.left}%; font-size: {f.size}px; color: {f.color}; animation-duration: {f.duration}s; animation-delay: {f.delay}s;"
		>
			{f.shape}
		</span>
	{/each}
	{#if mood === 'podium'}
		<div class="spot s1"></div>
		<div class="spot s2"></div>
	{/if}
</div>

<style>
	.stage {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: radial-gradient(ellipse at 50% 120%, #2a1a5e 0%, #120d2a 55%, #07050f 100%);
		transition: filter 1s;
	}
	.mood-play {
		filter: hue-rotate(-25deg) saturate(1.1);
	}
	.mood-reveal {
		filter: hue-rotate(40deg) saturate(1.3) brightness(1.1);
	}
	.mood-podium {
		filter: saturate(1.4) brightness(1.05);
	}
	.blob {
		position: absolute;
		width: 55vmax;
		height: 55vmax;
		border-radius: 50%;
		filter: blur(80px);
		opacity: 0.45;
		animation: drift 22s ease-in-out infinite alternate;
	}
	.b1 {
		background: #ff4f8b;
		top: -20%;
		left: -15%;
	}
	.b2 {
		background: #3d7bff;
		top: -10%;
		right: -20%;
		animation-delay: -6s;
		animation-duration: 26s;
	}
	.b3 {
		background: #ffb800;
		bottom: -35%;
		left: 20%;
		opacity: 0.3;
		animation-delay: -12s;
	}
	.b4 {
		background: #12c48b;
		bottom: -30%;
		right: -10%;
		opacity: 0.3;
		animation-delay: -3s;
		animation-duration: 30s;
	}
	.grid-floor {
		position: absolute;
		left: -50%;
		right: -50%;
		bottom: -10%;
		height: 45%;
		background-image:
			linear-gradient(rgb(255 255 255 / 0.07) 2px, transparent 2px),
			linear-gradient(90deg, rgb(255 255 255 / 0.07) 2px, transparent 2px);
		background-size: 80px 80px;
		transform: perspective(500px) rotateX(60deg);
		animation: floor 3s linear infinite;
		mask-image: linear-gradient(to top, black, transparent);
	}
	.floater {
		position: absolute;
		bottom: -120px;
		opacity: 0.16;
		animation: rise linear infinite;
		will-change: transform;
	}
	.spot {
		position: absolute;
		top: -20%;
		width: 40vmax;
		height: 140%;
		background: conic-gradient(
			from 180deg at 50% 0%,
			transparent 160deg,
			rgb(255 240 190 / 0.22) 180deg,
			transparent 200deg
		);
		animation: sweep 5s ease-in-out infinite alternate;
		transform-origin: 50% 0%;
	}
	.s1 {
		left: 5%;
	}
	.s2 {
		right: 5%;
		animation-delay: -2.5s;
	}
	@keyframes drift {
		from {
			transform: translate(0, 0) scale(1);
		}
		to {
			transform: translate(12vw, 8vh) scale(1.25);
		}
	}
	@keyframes rise {
		from {
			transform: translateY(0) rotate(0deg);
		}
		to {
			transform: translateY(-130vh) rotate(360deg);
		}
	}
	@keyframes floor {
		from {
			background-position: 0 0;
		}
		to {
			background-position: 0 80px;
		}
	}
	@keyframes sweep {
		from {
			transform: rotate(-25deg);
		}
		to {
			transform: rotate(25deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.floater,
		.spot {
			display: none;
		}
		.blob,
		.grid-floor {
			animation: none;
		}
	}
</style>
