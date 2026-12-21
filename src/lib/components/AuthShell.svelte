<script lang="ts">
	import logo from '#lib/assets/favicon.svg';
	import type { Snippet } from 'svelte';

	let { title, subtitle, children }: { title: string; subtitle?: string; children: Snippet } =
		$props();
</script>

<main class="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
	<div class="mb-6 text-center">
		<img src={logo} alt="" class="mx-auto size-14 rounded-card" />
		<p class="mt-4 eyebrow">FamHub</p>
		<h1 class="mt-1 text-3xl font-bold">{title}</h1>
		{#if subtitle}<p class="mt-1 text-muted">{subtitle}</p>{/if}
	</div>
	<div class="card">
		{@render children()}
	</div>
</main>
