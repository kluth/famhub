<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, subtitle, children }: { title: string; subtitle?: string; children: Snippet } =
		$props();
</script>

<main class="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
	<div class="mb-6 text-center">
		<p class="text-4xl">🏡</p>
		<p class="mt-2 text-sm font-semibold tracking-wide text-teal-700 uppercase">FamHub</p>
		<h1 class="mt-1 text-2xl font-bold">{title}</h1>
		{#if subtitle}<p class="mt-1 text-stone-600">{subtitle}</p>{/if}
	</div>
	<div class="card">
		{@render children()}
	</div>
</main>
