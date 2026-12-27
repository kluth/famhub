<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import Share2 from '@lucide/svelte/icons/share-2';
	import Sun from '@lucide/svelte/icons/sun';
	import Tag from '@lucide/svelte/icons/tag';
	import Truck from '@lucide/svelte/icons/truck';
	import Package from '@lucide/svelte/icons/package';
	import ShoppingBasket from '@lucide/svelte/icons/shopping-basket';
	import SunDim from '@lucide/svelte/icons/sun-dim';
	import type { SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { enhanced } from '#lib/forms.js';
	import ShoppingList from '#lib/components/ShoppingList.svelte';
	import { categoryInfo } from '#lib/shopping/categories.js';
	import { pwa } from '#lib/pwa/client.svelte.js';
	import { applyPending } from '#lib/pwa/outbox.js';
	import { shoppingListText } from '#lib/pwa/share.js';
	import { ScreenWakeLock } from '#lib/pwa/wake-lock.svelte.js';
	import { deliveryText } from '#lib/picnic.js';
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
			class="flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold {l.id ===
			data.list.id
				? 'border-accent bg-accent text-on-accent'
				: 'border-line bg-surface text-muted'}"
			aria-current={l.id === data.list.id ? 'page' : undefined}
		>
			<span aria-hidden="true">{l.icon}</span>
			{l.name}
			{#if l.openCount > 0}
				<span
					class="rounded-full px-2 text-xs tabular-nums {l.id === data.list.id
						? 'bg-on-accent/15'
						: 'bg-raised text-fg'}"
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
		<h2 class="font-bold">Liste „{data.list.name}“</h2>
		<form method="POST" action="?/updateList" class="space-y-3" {@attach enhanced(submit())}>
			<input type="hidden" name="listId" value={data.list.id} />
			{@render listFields(data.list.name, data.list.icon)}
			<button class="btn-primary">Speichern</button>
		</form>

		<div>
			<h3 class="label">Reihenfolge der Gänge in deinem Laden</h3>
			<ol class="divide-y divide-line rounded-control border border-line">
				{#each data.list.categoryOrder as key, i (key)}
					<li class="flex items-center gap-2 px-3 py-1.5" data-testid="order-{key}">
						<span class="w-6 text-right text-sm text-subtle">{i + 1}.</span>
						<span aria-hidden="true">{categoryInfo(key).icon}</span>
						<span class="grow text-sm">{categoryInfo(key).label}</span>
						{#each [['up', 'nach oben'], ['down', 'nach unten']] as [direction, text] (direction)}
							<form method="POST" action="?/moveCategory" {@attach enhanced(submit())}>
								<input type="hidden" name="listId" value={data.list.id} />
								<input type="hidden" name="category" value={key} />
								<input type="hidden" name="direction" value={direction} />
								<button
									class="flex size-11 items-center justify-center rounded-control text-muted hover:bg-raised disabled:opacity-30"
									disabled={direction === 'up' ? i === 0 : i === data.list.categoryOrder.length - 1}
									aria-label="{categoryInfo(key).label} {text}"
								>
									{#if direction === 'up'}<ChevronUp
											class="size-5"
											aria-hidden="true"
										/>{:else}<ChevronDown class="size-5" aria-hidden="true" />{/if}
								</button>
							</form>
						{/each}
					</li>
				{/each}
			</ol>
			<form method="POST" action="?/resetOrder" class="mt-2" {@attach enhanced(submit())}>
				<input type="hidden" name="listId" value={data.list.id} />
				<button class="min-h-11 text-sm font-semibold text-accent underline">
					Standard-Reihenfolge
				</button>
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
		<h2 class="font-bold">Neue Liste</h2>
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
					class="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line text-2xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
				>
					<input type="radio" name="icon" value={i} checked={i === icon} class="sr-only" />
					{i}
				</label>
			{/each}
		</div>
	</fieldset>
{/snippet}

<div class="flex flex-wrap items-center gap-2">
	<a class="btn-secondary" href="/app/shopping/angebote" data-testid="offers-link">
		<Tag class="size-4" aria-hidden="true" />Angebote
	</a>
	<a class="btn-secondary" href="/app/shopping/vorrat" data-testid="pantry-link">
		<Package class="size-4" aria-hidden="true" />Vorrat
		{#if data.pantrySoon > 0}
			<span
				class="rounded-full bg-warn-soft px-2 text-xs text-warn tabular-nums"
				aria-label="{data.pantrySoon} laufen bald ab"
			>
				{data.pantrySoon}
			</span>
		{/if}
	</a>
	{#if data.canManage}
		<a
			class="btn-secondary"
			href="/app/shopping/picnic?list={data.list.id}"
			data-testid="picnic-link"
		>
			<ShoppingBasket class="size-4" aria-hidden="true" />{data.picnic.connected
				? 'Zu Picnic'
				: 'Picnic verbinden'}
		</a>
		<a
			class="btn-secondary"
			href="/app/shopping/flaschenpost?list={data.list.id}"
			data-testid="flaschenpost-link"
		>
			<Truck class="size-4" aria-hidden="true" />Flaschenpost
		</a>
	{/if}
	<button type="button" class="btn-secondary" onclick={shareList}>
		<Share2 class="size-4" aria-hidden="true" />Liste teilen
	</button>
	{#if wake.supported}
		<button
			type="button"
			class="btn-secondary"
			aria-pressed={wake.wanted}
			onclick={toggleWake}
			title="Der Bildschirm geht nicht aus, solange die Liste offen ist"
		>
			{#if wake.wanted}<Sun class="size-4 text-warn" aria-hidden="true" />Bildschirm bleibt an{:else}<SunDim
					class="size-4"
					aria-hidden="true"
				/>Bildschirm anlassen{/if}
		</button>
	{/if}
	{#if shareNote}
		<span class="text-sm text-muted" role="status">{shareNote}</span>
	{/if}
</div>

{#if data.picnic.delivery}
	<p
		class="flex items-center gap-2 rounded-control border border-accent/40 bg-accent-soft px-4 py-3 font-semibold"
		data-testid="picnic-delivery"
	>
		<Truck class="size-5 shrink-0 text-accent" aria-hidden="true" />
		Picnic kommt {deliveryText(
			new Date(data.picnic.delivery.start),
			new Date(data.picnic.delivery.end),
			data.timeZone,
			data.offers.today
		)}
	</p>
{/if}

<section class="card p-4 sm:p-6" aria-labelledby="artikel">
	<h2 id="artikel" class="sr-only">Artikel auf „{data.list.name}“</h2>
	<ShoppingList
		list={data.list}
		items={data.items}
		suggestions={data.suggestions}
		restock={data.restock}
		prices={data.prices}
		total={data.total}
		offers={data.offers}
		picnicPrices={data.picnicPrices}
		aliases={data.aliases}
		secret={data.secret}
		{submit}
	/>
</section>
