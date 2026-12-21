<script lang="ts">
	import { browser } from '$app/env';
	import { pwa, promptInstall } from '#lib/pwa/client.svelte.js';
	import Download from '@lucide/svelte/icons/download';
	import Share from '@lucide/svelte/icons/share';
	import X from '@lucide/svelte/icons/x';

	/** Kann weggeklickt werden (merkt sich das Gerät) */
	let { dismissible = false }: { dismissible?: boolean } = $props();

	const KEY = 'famhub:install-dismissed';
	let dismissed = $derived(dismissible && browser && localStorage.getItem(KEY) === '1');

	function dismiss() {
		localStorage.setItem(KEY, '1');
		dismissed = true;
	}
</script>

{#if pwa.canInstall && !dismissed}
	<section class="flex items-start gap-4 card" aria-label="App installieren">
		<span
			class="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent"
			aria-hidden="true"
		>
			<Download class="size-5" />
		</span>
		<div class="grow space-y-2">
			<p class="font-bold">FamHub als App installieren</p>
			{#if pwa.installPrompt}
				<p class="text-sm text-muted">
					Eigenes Symbol auf dem Startbildschirm, Vollbild, Benachrichtigungen und die Einkaufsliste
					auch ohne Netz.
				</p>
				<button type="button" class="btn-primary" onclick={() => void promptInstall()}>
					Installieren
				</button>
			{:else}
				<p class="text-sm text-muted">
					Tippe in Safari auf <strong>Teilen</strong>
					<Share class="inline size-4 align-[-2px]" aria-hidden="true" /> und dann auf
					<strong>„Zum Home-Bildschirm“</strong>. Erst danach kann FamHub auf dem iPhone
					Benachrichtigungen schicken.
				</p>
			{/if}
		</div>
		{#if dismissible}
			<button
				type="button"
				class="-mt-2 -mr-2 btn-ghost px-2.5"
				aria-label="Hinweis ausblenden"
				onclick={dismiss}
			>
				<X class="size-5" aria-hidden="true" />
			</button>
		{/if}
	</section>
{/if}
