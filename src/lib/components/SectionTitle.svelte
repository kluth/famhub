<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	/** Überschrift eines Abschnitts mit Symbol, optional mit Aktion rechts daneben */
	let {
		icon: Icon,
		level = 2,
		id,
		tone = 'accent',
		children,
		action
	}: {
		icon?: Component<{ class?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
		level?: 2 | 3;
		id?: string;
		tone?: 'accent' | 'warn' | 'danger' | 'info' | 'muted';
		children: Snippet;
		action?: Snippet;
	} = $props();

	const tones = {
		accent: 'text-accent',
		warn: 'text-warn',
		danger: 'text-danger',
		info: 'text-info',
		muted: 'text-subtle'
	};
</script>

<div class="flex items-center justify-between gap-3">
	<svelte:element
		this={`h${level}`}
		{id}
		class="flex min-w-0 items-center gap-2.5 font-bold {level === 2 ? 'text-lg' : 'text-base'}"
	>
		{#if Icon}<Icon class="size-5 shrink-0 {tones[tone]}" aria-hidden="true" />{/if}
		<span class="min-w-0">{@render children()}</span>
	</svelte:element>
	{@render action?.()}
</div>
