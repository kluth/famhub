<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { onMount, type Snippet } from 'svelte';

	/**
	 * Zugeklappter Bereich für Einstellungen und Selteneres: zu sieht man nur Titel und eine Zeile
	 * Stand („Los um 7:30 · 6 Schritte“), antippen klappt alles auf. Ein Link auf `#id` klappt ihn
	 * von selbst auf; was offen war, bleibt es in dieser Sitzung auch nach dem Neuladen.
	 */
	let {
		title,
		summary = '',
		open = $bindable(false),
		children,
		id,
		testid,
		level = 2
	}: {
		title: string;
		summary?: string;
		open?: boolean;
		children: Snippet;
		id?: string;
		testid?: string;
		/** Überschrift-Ebene im Titel (2 = Abschnitt, 3 = unter einer Bereichs-Überschrift) */
		level?: 2 | 3;
	} = $props();

	let key = '';

	// Schon vor dem Start der Seite aufgeklappt (langsames Netz): offen lassen
	function openBeforeStart() {
		if (typeof document === 'undefined') return false;
		const name = CSS.escape(id ?? title);
		return !!document.querySelector<HTMLDetailsElement>(`details[data-fold="${name}"]`)?.open;
	}
	if (openBeforeStart()) open = true;

	onMount(() => {
		key = `fold:${location.pathname}:${id ?? title}`;
		try {
			if (sessionStorage.getItem(key) === '1') open = true;
		} catch {
			// ohne Speicher: zu
		}
		if (!id) return;
		const fromHash = () => {
			if (location.hash === `#${id}`) open = true;
		};
		fromHash();
		addEventListener('hashchange', fromHash);
		return () => removeEventListener('hashchange', fromHash);
	});

	function remember(e: Event) {
		if (!key) return;
		try {
			if ((e.currentTarget as HTMLDetailsElement).open) sessionStorage.setItem(key, '1');
			else sessionStorage.removeItem(key);
		} catch {
			// privater Modus
		}
	}
</script>

<details
	class="group scroll-mt-20 card"
	bind:open
	ontoggle={remember}
	{id}
	data-testid={testid}
	data-fold={id ?? title}
>
	<summary
		class="-m-2 flex cursor-pointer list-none items-center gap-3 rounded-control p-2 [&::-webkit-details-marker]:hidden"
	>
		<span class="min-w-0 grow">
			<svelte:element this={`h${level}`} class="text-lg font-bold">{title}</svelte:element>
			{#if summary}<span class="block truncate text-sm text-muted">{summary}</span>{/if}
		</span>
		<ChevronDown
			class="size-5 shrink-0 text-subtle transition-transform group-open:rotate-180"
			aria-hidden="true"
		/>
	</summary>
	<div class="mt-4 space-y-4">{@render children()}</div>
</details>
