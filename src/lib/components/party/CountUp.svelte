<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';

	/** Zahl, die hochzählt statt zu springen */
	let { value, duration = 1200 }: { value: number; duration?: number } = $props();
	const tween = new Tween(0, { duration: () => duration, easing: cubicOut });
	$effect(() => {
		void tween.set(value);
	});
	const fmt = new Intl.NumberFormat('de-DE');
</script>

<span class="tabular-nums">{fmt.format(Math.round(tween.current))}</span>
