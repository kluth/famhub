<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let name = $state('');
</script>

<svelte:head>
	<title>Wunschzettel von {data.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto max-w-xl space-y-4 p-4">
	<h1 class="text-2xl font-bold">
		<span aria-hidden="true">{data.avatar}</span> Wunschzettel von {data.name}
	</h1>
	<p class="text-muted">
		Reserviere, was du schenken möchtest – dann kauft es niemand doppelt. {data.name} sieht nicht, wer
		was reserviert hat.
	</p>
	<FormError {form} />
	{#if form && 'reserved' in form}
		<p class="alert-success" role="status">Reserviert – danke!</p>
	{/if}
	<label class="flex flex-col gap-1">
		Dein Name (für die Eltern)
		<input class="input" bind:value={name} maxlength="40" placeholder="z. B. Oma Hilde" />
	</label>
	{#if data.wishes.length === 0}
		<p class="card text-muted">Noch keine Wünsche eingetragen.</p>
	{:else}
		<ul class="space-y-2">
			{#each data.wishes as w (w.id)}
				<li class="flex flex-wrap items-center gap-3 card" data-testid="public-wish">
					<div class="min-w-0 grow">
						<p class={['font-semibold', w.taken && 'line-through']}>
							{#if w.favorite}<span aria-label="Lieblingswunsch">⭐</span>{/if}
							{w.title}
						</p>
						{#if w.note}<p class="text-sm text-muted">{w.note}</p>{/if}
						{#if w.url}<a
								class="text-sm underline"
								href={w.url}
								rel="noopener noreferrer nofollow"
								target="_blank"
							>
								Ansehen
							</a>{/if}
					</div>
					{#if w.taken}
						<span class="text-sm text-muted">schon reserviert</span>
					{:else}
						<form method="POST" action="?/reserve" {@attach enhanced()}>
							<input type="hidden" name="id" value={w.id} />
							<input type="hidden" name="name" value={name} />
							<button class="btn-secondary" disabled={!name.trim()}>Ich schenke das</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</main>
