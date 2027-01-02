<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';

	/**
	 * Formular über der Seite statt mitten in der Liste: am Handy von unten hereingeschoben,
	 * am großen Bildschirm in der Mitte. Esc, „Schließen“ oder daneben tippen schließt.
	 */
	let {
		open = $bindable(false),
		title,
		children,
		testid,
		onclose
	}: {
		open?: boolean;
		title: string;
		children: Snippet;
		testid?: string;
		/** Nach dem Schließen (Esc, „Schließen“, daneben tippen) */
		onclose?: () => void;
	} = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});

	function close() {
		open = false;
		onclose?.();
	}

	// Daneben tippen (auf den abgedunkelten Hintergrund) schließt
	$effect(() => {
		const el = dialog;
		if (!el) return;
		const onClick = (e: MouseEvent) => {
			if (e.target === el) close();
		};
		el.addEventListener('click', onClick);
		return () => el.removeEventListener('click', onClick);
	});
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="{id}-title"
	onclose={close}
	class="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-card border border-line bg-surface p-0 pb-[env(safe-area-inset-bottom)] text-fg shadow-2xl shadow-black/60 backdrop:bg-black/60 md:inset-0 md:m-auto md:max-h-[85dvh] md:max-w-xl md:rounded-card"
	data-testid={testid}
>
	<div
		class="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3"
	>
		<h2 id="{id}-title" class="text-lg font-bold">{title}</h2>
		<button type="button" class="btn-ghost px-2" onclick={close}>
			<X class="size-5" aria-hidden="true" /><span class="sr-only">Schließen</span>
		</button>
	</div>
	<div class="space-y-4 p-4">
		{#if open}{@render children()}{/if}
	</div>
</dialog>
