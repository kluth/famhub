<script lang="ts">
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import type { Snippet } from 'svelte';

	/**
	 * Ruhiger Leerzustand am Tablet: Symbol, Statusaussage, kurze Erklärung und eine Aktion.
	 * Ohne `children` erscheint als Aktion der Hinweis aufs Handy (`app`).
	 */
	let {
		icon,
		title,
		text,
		app,
		size = 'md',
		children
	}: {
		icon: string;
		title: string;
		text?: string;
		/** Wo es in der App weitergeht, z. B. „Aufgaben“ */
		app?: string;
		size?: 'sm' | 'md';
		children?: Snippet;
	} = $props();
</script>

<div
	class="m-auto flex max-w-xl flex-col items-center text-center {size === 'sm'
		? 'gap-2 py-4'
		: 'gap-3 py-8'}"
	data-testid="kiosk-empty"
>
	<span class="leading-none {size === 'sm' ? 'text-5xl' : 'text-7xl'}" aria-hidden="true">
		{icon}
	</span>
	<p class="font-semibold text-fg {size === 'sm' ? 'text-xl' : 'text-2xl'}">{title}</p>
	{#if text}<p class="text-lg text-muted">{text}</p>{/if}
	{#if children}
		<div class="mt-2">{@render children()}</div>
	{:else if app}
		<p
			class="mt-1 inline-flex items-center gap-2 rounded-full border border-line bg-raised px-4 py-2 text-lg text-muted"
		>
			<Smartphone class="size-5 shrink-0" aria-hidden="true" />In der App unter „{app}“
		</p>
	{/if}
</div>
