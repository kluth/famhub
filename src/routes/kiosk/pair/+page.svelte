<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const codeDisplay = $derived(`${data.code.slice(0, 3)} ${data.code.slice(3)}`);

	$effect(() => {
		async function poll() {
			try {
				const res = await fetch('/kiosk/pair/status', { cache: 'no-store' });
				const { status } = (await res.json()) as { status: string };
				if (status === 'paired') await goto('/kiosk', { invalidateAll: true });
				else if (status === 'expired') await invalidateAll();
			} catch {
				// Netzwerkfehler: beim nächsten Intervall erneut versuchen
			}
		}
		const timer = setInterval(() => void poll(), 3000);
		return () => clearInterval(timer);
	});
</script>

<main
	class="flex h-screen flex-col items-center justify-center gap-8 bg-teal-900 p-8 text-white select-none"
>
	<div class="text-center">
		<p class="text-6xl">🏡</p>
		<h1 class="mt-4 text-4xl font-bold">FamHub-Tablet einrichten</h1>
	</div>
	<div class="rounded-3xl bg-white px-16 py-10 text-center text-stone-900 shadow-2xl">
		<p class="text-lg text-stone-500">Kopplungscode</p>
		<p class="mt-2 font-mono text-8xl font-bold tracking-widest" data-testid="pairing-code">
			{codeDisplay}
		</p>
	</div>
	<ol class="max-w-xl list-inside list-decimal space-y-2 text-xl text-teal-50">
		<li>Öffne am Handy <strong>{page.url.origin}/app/devices</strong></li>
		<li>Gib den Code ein und tippe auf „Koppeln“.</li>
	</ol>
	<p class="text-teal-200">Der Code erneuert sich automatisch alle 10 Minuten.</p>
</main>
