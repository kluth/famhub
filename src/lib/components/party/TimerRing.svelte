<script lang="ts">
	/** Countdown als Ring, der abläuft – rot und pulsierend in den letzten fünf Sekunden */
	let { left, fraction, size = 112 }: { left: number; fraction: number; size?: number } = $props();
	const R = 44;
	const C = 2 * Math.PI * R;
	const urgent = $derived(left <= 5);
</script>

<div
	class="timer-ring relative shrink-0 {urgent ? 'urgent' : ''}"
	style="width: {size}px; height: {size}px"
	role="timer"
	aria-label="{left} Sekunden"
>
	<svg viewBox="0 0 100 100" class="absolute inset-0 -rotate-90" aria-hidden="true">
		<circle
			cx="50"
			cy="50"
			r={R}
			fill="rgb(7 5 15 / 0.75)"
			stroke="rgb(255 255 255 / 0.15)"
			stroke-width="8"
		/>
		<circle
			cx="50"
			cy="50"
			r={R}
			fill="none"
			stroke={urgent ? '#ff5d73' : fraction > 0.5 ? '#7ee0a8' : '#ffe17a'}
			stroke-width="8"
			stroke-linecap="round"
			stroke-dasharray={C}
			stroke-dashoffset={C * (1 - Math.max(0, Math.min(1, fraction)))}
			style="transition: stroke-dashoffset 0.25s linear, stroke 0.3s"
		/>
	</svg>
	<span
		class="absolute inset-0 flex items-center justify-center font-black text-white tabular-nums"
		style="font-size: {size * 0.38}px"
	>
		{left}
	</span>
</div>

<style>
	.urgent {
		animation: beat 0.5s ease-in-out infinite alternate;
	}
	@keyframes beat {
		from {
			transform: scale(1);
		}
		to {
			transform: scale(1.12);
		}
	}
</style>
