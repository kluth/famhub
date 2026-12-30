<script lang="ts">
	import { invalidate } from '$app/navigation';
	import { liveKey } from '#lib/live-topics.js';

	/**
	 * Solange FamHub noch Orte sucht, die Seite nach kurzer Zeit neu laden. Die Live-Verbindung
	 * meldet das Ergebnis zwar auch, ist aber direkt nach dem Öffnen oft noch nicht verbunden.
	 */
	let { active }: { active: boolean } = $props();

	$effect(() => {
		if (!active) return;
		const timer = setTimeout(() => void invalidate(liveKey('calendar')), 2000);
		return () => clearTimeout(timer);
	});
</script>
