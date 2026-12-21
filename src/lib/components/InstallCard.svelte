<script lang="ts">
	import { browser } from '$app/env';
	import { pwa, promptInstall } from '#lib/pwa/client.svelte.js';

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
		<span class="text-3xl" aria-hidden="true">📲</span>
		<div class="grow space-y-2">
			<p class="font-semibold">FamHub als App installieren</p>
			{#if pwa.installPrompt}
				<p class="text-sm text-stone-600">
					Eigenes Symbol auf dem Startbildschirm, Vollbild, Benachrichtigungen und die Einkaufsliste
					auch ohne Netz.
				</p>
				<button type="button" class="btn-primary" onclick={() => void promptInstall()}>
					Installieren
				</button>
			{:else}
				<p class="text-sm text-stone-600">
					Tippe in Safari auf <strong>Teilen</strong>
					<span aria-hidden="true">⬆️</span> und dann auf
					<strong>„Zum Home-Bildschirm“</strong>. Erst danach kann FamHub auf dem iPhone
					Benachrichtigungen schicken.
				</p>
			{/if}
		</div>
		{#if dismissible}
			<button
				type="button"
				class="text-xl text-stone-400"
				aria-label="Hinweis ausblenden"
				onclick={dismiss}
			>
				✕
			</button>
		{/if}
	</section>
{/if}
