<script lang="ts">
	import logo from '#lib/assets/favicon.svg';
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
	class="flex h-screen flex-col items-center justify-center gap-10 bg-canvas p-8 text-fg select-none"
>
	<div class="text-center">
		<img src={logo} alt="" class="mx-auto size-16 rounded-2xl" />
		<h1 class="mt-5 text-4xl font-bold">FamHub-Tablet einrichten</h1>
	</div>
	<div class="panel px-16 py-10 text-center">
		<p class="eyebrow">Kopplungscode</p>
		<p
			class="mt-3 text-8xl font-bold tracking-[0.2em] text-accent tabular-nums"
			data-testid="pairing-code"
		>
			{codeDisplay}
		</p>
	</div>
	<ol class="max-w-xl list-inside list-decimal space-y-2 text-xl text-muted">
		<li>Öffne am Handy <strong class="text-fg">{page.url.origin}/app/devices</strong></li>
		<li>Gib den Code ein und tippe auf „Koppeln“.</li>
	</ol>
	<p class="text-subtle">Der Code erneuert sich automatisch alle 10 Minuten.</p>
</main>
