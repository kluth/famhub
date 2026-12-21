<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { enhanced } from '#lib/forms.js';
	import ShoppingList from '#lib/components/ShoppingList.svelte';
	import { categoryInfo } from '#lib/shopping/categories.js';
	import { pwa } from '#lib/pwa/client.svelte.js';
	import { applyPending } from '#lib/pwa/outbox.js';
	import { shoppingListText } from '#lib/pwa/share.js';
	import { ScreenWakeLock } from '#lib/pwa/wake-lock.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let error = $state<string | null>(null);
	let managing = $state(false);
	let shareNote = $state<string | null>(null);

	// Beim Einkaufen den Bildschirm anlassen (Einstellung bleibt auf dem Gerät)
	const WAKE_KEY = 'famhub:keep-screen-on';
	const wake = new ScreenWakeLock();
	$effect(() => {
		const release = wake.attach();
		if (localStorage.getItem(WAKE_KEY) === '1') void wake.set(true);
		return release;
	});
	function toggleWake() {
		const on = !wake.wanted;
		localStorage.setItem(WAKE_KEY, on ? '1' : '0');
		void wake.set(on);
	}

	/** Liste an jemanden schicken, der FamHub nicht hat – oder in die Zwischenablage. */
	async function shareList() {
		const text = shoppingListText(
			data.list.name,
			applyPending(data.items, pwa.pending, data.list.id)
		);
		try {
			if (navigator.share) {
				await navigator.share({ title: `Einkaufsliste ${data.list.name}`, text });
				return;
			}
			await navigator.clipboard.writeText(text);
			shareNote = 'Liste kopiert – einfach einfügen.';
		} catch (e) {
			if ((e as Error).name !== 'AbortError') shareNote = 'Teilen hat nicht geklappt.';
		}
		setTimeout(() => (shareNote = null), 3000);
	}

	function submit(onSuccess?: (data: Record<string, unknown> | undefined) => void): SubmitFunction {
		return () =>
			async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') {
					error = null;
					onSuccess?.(result.data);
				} else if (result.type === 'failure') {
					error = (result.data as { error?: string } | undefined)?.error ?? 'Fehler.';
				} else if (result.type === 'error') {
					error = 'Das hat nicht geklappt.';
				}
			};
	}
</script>

<svelte:head><title>Einkauf · FamHub</title></svelte:head>

<div class="flex items-center justify-between gap-2">
	<h1 class="text-2xl font-bold">Einkauf</h1>
	{#if data.canManage}
		<button type="button" class="btn-secondary" onclick={() => (managing = !managing)}>
			{managing ? 'Fertig' : 'Listen verwalten'}
		</button>
	{/if}
</div>

<nav class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Einkaufslisten">
	{#each data.lists as l (l.id)}
		<a
			href="/app/shopping/{l.id}"
			class="flex shrink-0 items-center gap-2 rounded-full px-4 py-2 font-medium ring-1 {l.id ===
			data.list.id
				? 'bg-teal-700 text-white ring-teal-700'
				: 'bg-white ring-stone-200'}"
			aria-current={l.id === data.list.id ? 'page' : undefined}
		>
			<span aria-hidden="true">{l.icon}</span>
			{l.name}
			{#if l.openCount > 0}
				<span
					class="rounded-full px-2 text-xs {l.id === data.list.id ? 'bg-white/20' : 'bg-stone-100'}"
				>
					{l.openCount}
				</span>
			{/if}
		</a>
	{/each}
</nav>

{#if error}
	<p class="alert-error" role="alert">{error}</p>
{/if}

{#if managing && data.canManage}
	<section class="space-y-4 card">
		<h2 class="font-semibold">Liste „{data.list.name}“</h2>
		<form method="POST" action="?/updateList" class="space-y-3" {@attach enhanced(submit())}>
			<input type="hidden" name="listId" value={data.list.id} />
			{@render listFields(data.list.name, data.list.icon)}
			<button class="btn-primary">Speichern</button>
		</form>

		<div>
			<h3 class="label">Reihenfolge der Gänge in deinem Laden</h3>
			<ol class="divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200">
				{#each data.list.categoryOrder as key, i (key)}
					<li class="flex items-center gap-2 px-3 py-1.5" data-testid="order-{key}">
						<span class="w-6 text-right text-sm text-stone-400">{i + 1}.</span>
						<span aria-hidden="true">{categoryInfo(key).icon}</span>
						<span class="grow text-sm">{categoryInfo(key).label}</span>
						{#each [['up', '▲', 'nach oben'], ['down', '▼', 'nach unten']] as [direction, symbol, text] (direction)}
							<form method="POST" action="?/moveCategory" {@attach enhanced(submit())}>
								<input type="hidden" name="listId" value={data.list.id} />
								<input type="hidden" name="category" value={key} />
								<input type="hidden" name="direction" value={direction} />
								<button
									class="rounded px-2 py-1 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
									disabled={direction === 'up' ? i === 0 : i === data.list.categoryOrder.length - 1}
									aria-label="{categoryInfo(key).label} {text}"
								>
									{symbol}
								</button>
							</form>
						{/each}
					</li>
				{/each}
			</ol>
			<form method="POST" action="?/resetOrder" class="mt-2" {@attach enhanced(submit())}>
				<input type="hidden" name="listId" value={data.list.id} />
				<button class="text-sm text-teal-800 underline">Standard-Reihenfolge</button>
			</form>
		</div>

		{#if data.lists.length > 1}
			<form
				method="POST"
				action="?/deleteList"
				{@attach enhanced(submit(() => void goto('/app/shopping', { replaceState: true })))}
				onsubmit={(e) => {
					if (!confirm(`Liste „${data.list.name}“ mit allen Artikeln löschen?`)) e.preventDefault();
				}}
			>
				<input type="hidden" name="listId" value={data.list.id} />
				<button class="btn-danger">Liste löschen</button>
			</form>
		{/if}
	</section>

	<section class="space-y-3 card">
		<h2 class="font-semibold">Neue Liste</h2>
		<form
			method="POST"
			action="?/createList"
			class="space-y-3"
			{@attach enhanced(
				submit((result) => {
					managing = false;
					void goto(`/app/shopping/${String(result?.createdList)}`);
				})
			)}
		>
			{@render listFields('', '🛒')}
			<button class="btn-primary">Liste anlegen</button>
		</form>
	</section>
{/if}

{#snippet listFields(name: string, icon: string)}
	<label class="block">
		<span class="label">Name</span>
		<input class="input" name="name" value={name} maxlength="40" required />
	</label>
	<fieldset>
		<legend class="label">Symbol</legend>
		<div class="flex flex-wrap gap-2">
			{#each data.listIcons as i (i)}
				<label
					class="flex size-11 items-center justify-center rounded-xl text-2xl ring-1 ring-stone-200 has-checked:bg-teal-50 has-checked:ring-2 has-checked:ring-teal-600"
				>
					<input type="radio" name="icon" value={i} checked={i === icon} class="sr-only" />
					{i}
				</label>
			{/each}
		</div>
	</fieldset>
{/snippet}

<div class="flex flex-wrap items-center gap-2">
	<button type="button" class="btn-secondary" onclick={shareList}>📤 Liste teilen</button>
	{#if wake.supported}
		<button
			type="button"
			class="btn-secondary"
			aria-pressed={wake.wanted}
			onclick={toggleWake}
			title="Der Bildschirm geht nicht aus, solange die Liste offen ist"
		>
			{wake.wanted ? '🔆 Bildschirm bleibt an' : '🔅 Bildschirm anlassen'}
		</button>
	{/if}
	{#if shareNote}
		<span class="text-sm text-stone-600" role="status">{shareNote}</span>
	{/if}
</div>

<section class="card">
	<ShoppingList list={data.list} items={data.items} suggestions={data.suggestions} {submit} />
</section>
