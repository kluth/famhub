<script lang="ts">
	import SprayCan from '@lucide/svelte/icons/spray-can';

	/**
	 * Putz-Modus: Der Bildschirm nimmt 60 Sekunden lang kein Tippen und Wischen an, damit beim
	 * Abwischen nichts abgehakt oder gelöscht wird. Endet von selbst.
	 */
	let { seconds = 60, ondone }: { seconds?: number; ondone: () => void } = $props();

	let left = $state(0);
	$effect(() => {
		const end = Date.now() + seconds * 1000;
		left = seconds;
		const tick = setInterval(() => {
			left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
			if (left === 0) {
				clearInterval(tick);
				ondone();
			}
		}, 250);
		return () => clearInterval(tick);
	});

	function swallow(e: Event) {
		e.preventDefault();
		e.stopPropagation();
	}
</script>

<div
	class="fixed inset-0 z-[90] flex touch-none flex-col items-center justify-center gap-6 bg-canvas/95 select-none"
	role="dialog"
	aria-modal="true"
	aria-label="Putz-Modus"
	data-testid="clean-mode"
	onpointerdowncapture={swallow}
	onclickcapture={swallow}
	ontouchstartcapture={swallow}
	oncontextmenu={swallow}
	tabindex="-1"
>
	<SprayCan class="size-24 text-accent" aria-hidden="true" />
	<p class="text-4xl font-black">Putz-Modus</p>
	<p class="text-2xl text-muted" role="timer" aria-live="off">
		Abwischen erlaubt – noch {left} Sekunden
	</p>
</div>
