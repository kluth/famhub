<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { tick } from 'svelte';
	import { dropParam } from '#lib/drop-param.js';
	import { page } from '$app/state';
	import { mayOpen } from '#lib/roles.js';
	import { quickAddFor } from '#lib/quick-add.js';

	/**
	 * „＋“ unten rechts in der App: tippen klappt ein Menü auf („Neue Aufgabe“, „Neuer Termin“ …),
	 * das Passende zur Seite steht unten, direkt über dem Daumen.
	 */
	let { role }: { role: string } = $props();

	const items = $derived(quickAddFor(role, page.url.pathname, mayOpen));
	let open = $state(false);
	const id = $props.id();

	// Seite gewechselt (auch nur ?neu=…): Menü zu. Nicht schon beim Tippen auf den Link schließen –
	// der verschwände sonst, bevor der Seitenwechsel ihn gesehen hat.
	$effect(() => {
		void page.url.href;
		open = false;
	});

	// Ziel ohne eigenes Formular-Fenster (Einkauf, Pinnwand): ?neu=1 setzt den Cursor ins Eingabefeld
	$effect(() => {
		if (page.url.searchParams.get('neu') !== '1') return;
		void tick().then(() => {
			const field = document.querySelector<HTMLElement>('[data-quick-focus]');
			field?.scrollIntoView({ block: 'center' });
			field?.focus({ preventScroll: true });
			dropParam('neu');
		});
	});

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && open) {
			open = false;
			document.getElementById(`${id}-fab`)?.focus();
		}
	}
</script>

<svelte:window {onkeydown} />

{#if items.length}
	{#if open}
		<!-- Daneben tippen schließt -->
		<div
			class="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px]"
			role="presentation"
			onpointerdown={() => (open = false)}
		></div>
	{/if}
	<nav
		aria-label="Schnellmenü"
		class="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-3 md:bottom-6"
	>
		{#if open}
			<ul id="{id}-menu" class="flex flex-col items-end gap-2" aria-label="Neu anlegen">
				{#each items as item (item.key)}
					<li>
						<a
							href={item.href}
							class="flex min-h-12 items-center gap-3 rounded-full border border-line bg-raised py-2 pr-2 pl-4 font-semibold text-fg shadow-lg shadow-black/40 active:bg-overlay"
							data-testid="quick-add-{item.key}"
						>
							{item.label}
							<span
								class="flex size-9 items-center justify-center rounded-full bg-overlay text-lg"
								aria-hidden="true"
							>
								{item.icon}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		<button
			id="{id}-fab"
			type="button"
			class="flex size-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg shadow-black/50 transition-transform active:scale-95"
			aria-label="Schnellmenü: Neu"
			aria-expanded={open}
			aria-controls="{id}-menu"
			onclick={() => (open = !open)}
			data-testid="quick-add"
		>
			<Plus class="size-7 transition-transform {open ? 'rotate-45' : ''}" aria-hidden="true" />
		</button>
	</nav>
{/if}
