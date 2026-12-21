<script lang="ts">
	import { WASTE_TYPES, pickupLabel, type Pickup } from '#lib/waste.js';

	/** Farbige Tonne mit Namen – in Kalender, Startseite und Müllseite gleich. */
	let {
		pickup,
		size = 'md'
	}: { pickup: Pick<Pickup, 'type' | 'label'>; size?: 'xs' | 'sm' | 'md' | 'lg' } = $props();

	const sizes = {
		xs: 'gap-1 px-1.5 py-px text-xs',
		sm: 'gap-1.5 px-2 py-0.5 text-sm',
		md: 'gap-2 px-3 py-1 text-base',
		lg: 'gap-2.5 px-4 py-1.5 text-xl'
	};
	const dots = { xs: 'size-2', sm: 'size-2.5', md: 'size-3', lg: 'size-4' };
</script>

<span
	class="inline-flex max-w-full min-w-0 items-center rounded-full border-2 leading-tight font-semibold text-fg {sizes[
		size
	]} {WASTE_TYPES[pickup.type].tone}"
	data-testid="waste-chip"
>
	<span class="shrink-0 rounded-full {dots[size]} {WASTE_TYPES[pickup.type].dot}" aria-hidden="true"
	></span>
	<span class="min-w-0 truncate">{pickupLabel(pickup)}</span>
</span>
