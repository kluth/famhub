<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	/**
	 * Scrollbare Liste am Tablet mit sichtbarem Hinweis „▼ 3 mehr“, sobald Einträge unten
	 * abgeschnitten sind. Ein Tipp darauf blättert weiter – Kinder sehen sonst nicht, dass es
	 * mehr gibt.
	 */
	let {
		class: className = '',
		label = 'mehr',
		size = 'md',
		children
	}: {
		/** Klassen der Liste selbst (z. B. `flex flex-col gap-3`) */
		class?: string;
		/** Wort hinter der Zahl */
		label?: string;
		size?: 'sm' | 'md';
		children: Snippet;
	} = $props();

	let list: HTMLElement | undefined;
	let hidden = $state(0);

	const watch: Attachment<HTMLElement> = (el) => {
		list = el;
		const update = () => {
			const bottom = el.scrollTop + el.clientHeight + 4;
			hidden = [...el.children].filter((c) => {
				const item = c as HTMLElement;
				return item.offsetTop + item.offsetHeight > bottom;
			}).length;
		};
		update();
		el.addEventListener('scroll', update, { passive: true });
		const resize = new ResizeObserver(update);
		resize.observe(el);
		const mutate = new MutationObserver(update);
		mutate.observe(el, { childList: true });
		return () => {
			el.removeEventListener('scroll', update);
			resize.disconnect();
			mutate.disconnect();
		};
	};

	function more() {
		list?.scrollBy({ top: list.clientHeight * 0.8, behavior: 'smooth' });
	}
</script>

<div class="relative flex min-h-0 grow flex-col">
	<div class="relative min-h-0 grow overflow-y-auto {className}" {@attach watch}>
		{@render children()}
	</div>
	{#if hidden > 0}
		<button
			type="button"
			class="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-line-strong bg-overlay font-bold whitespace-nowrap text-fg shadow-lg shadow-black/60 active:scale-95 {size ===
			'sm'
				? 'min-h-11 gap-0.5 px-2.5 text-base'
				: 'min-h-14 px-5 text-lg'}"
			onclick={more}
			data-testid="scroll-more"
		>
			<ChevronDown class={size === 'sm' ? 'size-5' : 'size-6'} aria-hidden="true" />
			{#if size === 'sm'}+{hidden}<span class="sr-only">{label}</span>{:else}{hidden} {label}{/if}
		</button>
	{/if}
</div>
