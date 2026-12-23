<script lang="ts">
	import logo from '#lib/assets/favicon.svg';
	import type { Snippet } from 'svelte';

	let {
		title,
		subtitle,
		children,
		footer
	}: { title: string; subtitle?: string; children: Snippet; footer?: Snippet } = $props();
</script>

<main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pt-safe pb-safe sm:px-6">
	<div class="mb-6 text-center">
		<img src={logo} alt="" class="mx-auto size-14 rounded-card" />
		<p class="mt-4 eyebrow">FamHub</p>
		<h1 class="mt-1 text-3xl font-bold">{title}</h1>
		{#if subtitle}<p class="mt-2 text-muted">{subtitle}</p>{/if}
	</div>
	<div class="card">
		{@render children()}
	</div>
	{#if footer}
		<div class="mt-6 text-center text-sm text-muted">{@render footer()}</div>
	{/if}
</main>
