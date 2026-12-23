<script lang="ts">
	import type { DayOff } from '#lib/holidays.js';

	let { list, size = 'sm' }: { list: DayOff[]; size?: 'xs' | 'sm' | 'md' } = $props();

	const label = $derived(
		list.map((d) => (d.kind === 'public' ? `Feiertag: ${d.name}` : d.name)).join(', ')
	);
	const SIZE = {
		xs: 'rounded-full text-sm leading-5 px-1.5 py-0',
		sm: 'rounded-xl text-sm leading-tight px-2 py-0.5',
		md: 'rounded-full text-lg px-3 py-1'
	} as const;
</script>

<span class="flex min-w-0 flex-wrap gap-1" data-testid="day-off" title={label}>
	{#each list as d (d.kind + d.name)}
		<span
			class="inline-flex max-w-full min-w-0 items-center gap-1 border font-semibold {SIZE[
				size
			]} {d.kind === 'public'
				? 'border-accent/50 bg-accent-soft text-accent'
				: 'border-line-strong bg-raised text-muted'}"
		>
			<span aria-hidden="true">{d.kind === 'public' ? '🎉' : '🏖️'}</span>
			<!-- Im Monatsfeld ist nur eine Zeile Platz, sonst darf der Name umbrechen -->
			<span class={size === 'xs' ? 'truncate' : 'min-w-0 break-words hyphens-auto'}>{d.name}</span>
			{#if d.kind === 'public'}<span class="sr-only">(Feiertag)</span>{/if}
		</span>
	{/each}
</span>
