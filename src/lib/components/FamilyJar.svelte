<script lang="ts">
	import { isFull, jarText, marbles } from '#lib/motivation/jar.js';

	let {
		jar,
		size = 'md'
	}: {
		jar: { title: string; icon: string; goal: number; progress: number };
		size?: 'sm' | 'md' | 'lg';
	} = $props();

	const TONES = [
		'var(--color-accent)',
		'var(--color-star)',
		'var(--color-bin-paper)',
		'var(--color-bin-bulky)',
		'var(--color-bin-glass)'
	];
	const dots = $derived(marbles(jar));
	const full = $derived(isFull(jar));
	const height = { sm: 'h-20', md: 'h-36', lg: 'h-56' } as const;
</script>

<div class="flex items-center gap-4" data-testid="family-jar">
	<svg
		viewBox="0 0 100 130"
		class="{height[size]} shrink-0"
		role="img"
		aria-label="Familien-Glas: {jar.progress} von {jar.goal} Punkten"
	>
		<!-- Deckel -->
		<rect x="22" y="4" width="56" height="10" rx="3" fill="var(--color-line-strong)" />
		<!-- Glas -->
		<path
			d="M26 16 h48 v6 q12 6 12 22 v66 q0 14 -14 14 h-44 q-14 0 -14 -14 v-66 q0 -16 12 -22 z"
			fill="var(--color-raised)"
			stroke="var(--color-line-strong)"
			stroke-width="2.5"
		/>
		{#each dots as d, i (i)}
			<circle cx={d.x} cy={d.y} r="5" fill={TONES[d.tone]} />
		{/each}
		<!-- Glanz -->
		<path
			d="M22 46 q0 -12 8 -18"
			stroke="white"
			stroke-opacity="0.25"
			stroke-width="3"
			fill="none"
			stroke-linecap="round"
		/>
		{#if full}
			<text x="50" y="80" text-anchor="middle" font-size="34">{jar.icon}</text>
		{/if}
	</svg>
	{#if size !== 'sm'}
		<div class="min-w-0">
			<p class="eyebrow">Familien-Glas</p>
			<p class="text-lg leading-tight font-bold break-words">
				<span aria-hidden="true">{jar.icon}</span>
				{jar.title}
			</p>
			<p
				class="tabular-nums {full ? 'font-bold text-accent' : 'text-muted'}"
				data-testid="jar-text"
			>
				{jar.progress} / {jar.goal} · {jarText(jar)}
			</p>
		</div>
	{/if}
</div>
