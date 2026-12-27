<script lang="ts">
	import Tablet from '@lucide/svelte/icons/tablet';
	import { enhanced } from '#lib/forms.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const open = $derived(data.state === 'open' && !form);
</script>

<svelte:head><title>Am Tablet anmelden · FamHub</title></svelte:head>

<section class="mx-auto max-w-md space-y-5 card" data-testid="sign-in-confirm">
	<div class="flex items-center gap-3">
		<Tablet class="size-8 text-accent" aria-hidden="true" />
		<h1 class="text-xl font-bold">Am Tablet „{data.deviceName}“ anmelden?</h1>
	</div>
	{#if form && 'error' in form}
		<p class="alert-error" role="alert">{form.error}</p>
	{:else if form && 'done' in form}
		<p class="alert-success" role="status">{form.done}</p>
	{:else if data.state === 'approved'}
		<p class="alert-success" role="status">Schon bestätigt.</p>
	{:else if data.state === 'declined'}
		<p class="text-muted">Diese Anfrage wurde abgelehnt.</p>
	{:else if data.state === 'expired'}
		<p class="text-muted">Die Anfrage ist abgelaufen. Bitte am Tablet neu fragen.</p>
	{/if}
	{#if open}
		<p>Bestätige nur, wenn du gerade selbst vor dem Tablet stehst.</p>
		<div class="flex flex-wrap gap-3">
			<form method="POST" action="?/approve" {@attach enhanced()}>
				<button class="btn-primary">Ja, das bin ich</button>
			</form>
			<form method="POST" action="?/decline" {@attach enhanced()}>
				<button class="btn-secondary">Nein</button>
			</form>
		</div>
	{/if}
	<a href="/app" class="btn-ghost">Zur Startseite</a>
</section>
