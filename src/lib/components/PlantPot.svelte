<script lang="ts">
	import { STAGE_LABELS, type Stage } from '#lib/motivation/garden.js';

	let {
		icon,
		stage,
		growth,
		target,
		thirsty = false,
		size = 'md'
	}: {
		icon: string;
		stage: Stage;
		growth: number;
		target: number;
		thirsty?: boolean;
		size?: 'sm' | 'md' | 'lg';
	} = $props();

	/** Die Pflanze wird mit dem Wachstum größer */
	const scale = $derived(stage === 'bloom' ? 1 : 0.55 + 0.45 * Math.min(1, growth / target));
	const box = { sm: 'size-12 text-3xl', md: 'size-20 text-5xl', lg: 'size-28 text-7xl' } as const;
</script>

<span
	class="relative inline-flex shrink-0 items-end justify-center {box[size]}"
	role="img"
	aria-label="{STAGE_LABELS[stage]}{stage === 'bloom' ? '' : `, ${growth} von ${target}`}{thirsty
		? ', heute noch gießen'
		: ''}"
>
	<span
		class="block origin-bottom leading-none transition-transform duration-700 {stage === 'bloom'
			? 'motion-safe:animate-sway'
			: ''}"
		style="transform: scale({scale})"
		aria-hidden="true"
	>
		{icon}
	</span>
	{#if thirsty}
		<span class="absolute -top-1 -right-1 text-[0.45em]" aria-hidden="true">💧</span>
	{/if}
</span>
