<script lang="ts">
	import { goto } from '$app/navigation';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import { quietLine } from '#lib/quiet.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();
	let sent = $state<string | null>(null);
	const adult = $derived(!!ctx.activeMember && ctx.activeMember.role !== 'child');
</script>

<svelte:head><title>Leise · FamHub</title></svelte:head>

<section
	class="flex min-h-0 grow flex-col items-center justify-center gap-6 text-center"
	data-testid="quiet-page"
	aria-labelledby="quiet-heading"
>
	{#if data.quiet}
		<h1 id="quiet-heading" class="text-4xl font-bold">🤫 {quietLine(data.quiet)}</h1>
		<p class="max-w-2xl text-2xl text-muted">
			Nicht rufen – tippe, was du brauchst. {data.quiet.name ?? 'Mama oder Papa'} bekommt eine stille
			Nachricht aufs Handy.
		</p>
		<div class="flex flex-wrap justify-center gap-4">
			{#each data.pings as p (p.key)}
				<form
					method="POST"
					action="?/ping"
					{@attach enhanced(kioskSubmit(ctx, () => (sent = p.label)))}
				>
					<input type="hidden" name="kind" value={p.key} />
					<button
						class="{p.key === 'urgent'
							? 'btn-primary'
							: 'btn-secondary'} min-h-20 min-w-44 px-8 text-2xl"
						data-testid="ping-{p.key}"
					>
						<span aria-hidden="true">{p.icon}</span>
						{p.label}
					</button>
				</form>
			{/each}
		</div>
		{#if sent}
			<p class="alert-success text-xl" role="status" data-testid="ping-sent">
				„{sent}“ ist still unterwegs. 👍
			</p>
		{/if}
		{#if adult}
			<form method="POST" action="?/stop" {@attach enhanced(kioskSubmit(ctx))}>
				<button class="btn-ghost min-h-14 px-6 text-xl" data-testid="quiet-stop">
					Leise-Modus beenden
				</button>
			</form>
		{/if}
	{:else}
		<h1 id="quiet-heading" class="text-4xl font-bold">🔊 Das Tablet ist nicht im Leise-Modus</h1>
		<p class="max-w-2xl text-2xl text-muted">
			Einschalten in der App unter „Für mich“ oder per Sprache: „Ich bin im Call bis 10 Uhr“.
		</p>
		<button
			type="button"
			class="btn-secondary min-h-14 px-6 text-xl"
			onclick={() => void goto('/kiosk', { replaceState: true })}
		>
			Zur Startseite
		</button>
	{/if}
</section>
