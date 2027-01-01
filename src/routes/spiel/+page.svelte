<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Spieleabend</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-4">
	<h1 class="text-2xl font-bold">🎲 Spieleabend</h1>
	<form method="GET" class="space-y-3 card">
		<label class="label" for="party-code">Code vom Fernseher</label>
		<input
			class="input text-center font-mono text-3xl tracking-[0.3em] uppercase"
			id="party-code"
			name="code"
			maxlength="4"
			autocomplete="off"
			autocapitalize="characters"
			required
			aria-describedby={data.wrong ? 'party-code-error' : undefined}
		/>
		{#if data.wrong}
			<p id="party-code-error" class="text-danger" role="alert">
				Der Code hat vier Buchstaben – bitte nochmal schauen.
			</p>
		{/if}
		<button class="btn-primary w-full py-3 text-lg">Beitreten</button>
	</form>
</main>
