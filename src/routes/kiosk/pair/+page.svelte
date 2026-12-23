<script lang="ts">
	import logo from '#lib/assets/favicon.svg';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const codeDisplay = $derived(`${data.code.slice(0, 3)} ${data.code.slice(3)}`);
	let now = $state(Date.now());
	let offline = $state(false);
	/** Restzeit des Codes in ganzen Minuten (mindestens 1, solange er gilt) */
	const minutesLeft = $derived(
		Math.max(1, Math.ceil((new Date(data.expiresAt).getTime() - now) / 60_000))
	);

	$effect(() => {
		async function poll() {
			now = Date.now();
			try {
				const res = await fetch('/kiosk/pair/status', { cache: 'no-store' });
				const { status } = (await res.json()) as { status: string };
				offline = false;
				if (status === 'paired') await goto('/kiosk', { invalidateAll: true });
				else if (status === 'expired') await invalidateAll();
			} catch {
				// Netzwerkfehler: beim nächsten Intervall erneut versuchen
				offline = true;
			}
		}
		const timer = setInterval(() => void poll(), 3000);
		return () => clearInterval(timer);
	});
</script>

<main
	class="flex h-screen flex-col items-center justify-center gap-8 bg-canvas p-8 text-fg select-none"
>
	<div class="text-center">
		<img src={logo} alt="" class="mx-auto size-16 rounded-2xl" />
		<h1 class="mt-4 text-4xl font-bold">FamHub-Tablet einrichten</h1>
	</div>
	<div class="panel px-16 py-8 text-center">
		<p class="eyebrow">Kopplungscode</p>
		<p
			class="mt-3 text-8xl font-bold tracking-[0.2em] text-accent tabular-nums"
			data-testid="pairing-code"
		>
			{codeDisplay}
		</p>
		<p class="mt-3 text-lg text-muted">
			gilt noch {minutesLeft === 1 ? '1 Minute' : `${minutesLeft} Minuten`}, danach kommt ein neuer
		</p>
	</div>
	<ol class="flex max-w-3xl flex-col gap-4 text-2xl">
		<li class="flex items-center gap-4">
			<span
				class="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-bold text-accent"
				aria-hidden="true"
			>
				1
			</span>
			<span>
				Am Handy öffnen:
				<strong class="break-all text-fg">{page.url.origin}/app/devices</strong>
			</span>
		</li>
		<li class="flex items-center gap-4">
			<span
				class="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-bold text-accent"
				aria-hidden="true"
			>
				2
			</span>
			<span>Code eingeben und auf „Koppeln“ tippen.</span>
		</li>
	</ol>
	<p class="flex items-center gap-3 text-xl text-muted" role="status" data-testid="pairing-status">
		{#if offline}
			<span aria-hidden="true">⚠️</span>Keine Verbindung zum Server – das Tablet versucht es weiter.
		{:else}
			<span class="size-3 rounded-full bg-accent motion-safe:animate-pulse" aria-hidden="true"
			></span>
			Wartet auf die Bestätigung am Handy …
		{/if}
	</p>
</main>
