<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import CloudUpload from '@lucide/svelte/icons/cloud-upload';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import { CATEGORIES, categoryInfo } from '#lib/shopping/categories.js';
	import { groupItems } from '#lib/shopping/group.js';
	import { pwa } from '#lib/pwa/client.svelte.js';
	import { applyPending, PENDING_PREFIX, type ShopItem } from '#lib/pwa/outbox.js';

	type Item = ShopItem;

	let {
		list,
		items,
		suggestions,
		large = false,
		submit: makeSubmit
	}: {
		list: { id: string; categoryOrder: string[] };
		items: Item[];
		suggestions: { key: string; name: string; category: string }[];
		/** Große Bedienelemente fürs Tablet */
		large?: boolean;
		/** Liefert den Submit-Handler; `onSuccess` erhält die Antwortdaten. */
		submit: (onSuccess?: (data: Record<string, unknown> | undefined) => void) => SubmitFunction;
	} = $props();

	let input = $state('');
	let inputEl: HTMLInputElement | undefined = $state();
	let editId = $state<string | null>(null);
	let feedback = $state<string | null>(null);
	let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
	let showAllSuggestions = $state(false);

	// Offline gemachte Änderungen sofort zeigen, bis der Server sie hat
	const shown = $derived(applyPending(items, pwa.pending, list.id));
	const grouped = $derived(groupItems(shown, list.categoryOrder));
	const editItem = $derived(shown.find((i) => i.id === editId) ?? null);

	/**
	 * Wurde die Änderung offline gepuffert, nichts neu laden (ginge ohne Netz
	 * schief): Die Liste zeigt sie schon über die Warteschlange.
	 */
	function submit(onSuccess?: (data: Record<string, unknown> | undefined) => void): SubmitFunction {
		const inner = makeSubmit(onSuccess);
		return async (input) => {
			const after = await inner(input);
			return async (opts) => {
				const queued =
					opts.result.type === 'success' &&
					(opts.result.data as { queued?: unknown } | undefined)?.queued;
				if (!queued) return after ? after(opts) : opts.update();
				const skip = () => Promise.resolve();
				if (after) await after({ ...opts, update: skip });
			};
		};
	}
	const visibleSuggestions = $derived(
		showAllSuggestions ? suggestions : suggestions.slice(0, large ? 10 : 8)
	);

	function flash(text: string) {
		feedback = text;
		clearTimeout(feedbackTimer);
		feedbackTimer = setTimeout(() => (feedback = null), 3000);
	}

	function afterAdd(data: Record<string, unknown> | undefined) {
		input = '';
		if (data?.merged) flash(`„${String(data.added)}“ steht schon auf der Liste.`);
		inputEl?.focus();
	}

	const sizes = $derived(
		large
			? {
					text: 'text-2xl',
					row: 'min-h-16 gap-4 px-4 py-3',
					box: 'size-10 text-2xl',
					chip: 'px-5 py-3 text-xl',
					heading: 'text-lg'
				}
			: {
					text: 'text-base',
					row: 'min-h-12 gap-3 px-3 py-2',
					box: 'size-7 text-base',
					chip: 'px-3 py-1.5 text-sm',
					heading: 'text-xs'
				}
	);
</script>

{#snippet row(item: Item)}
	{#if item.id.startsWith(PENDING_PREFIX)}
		<li class="flex items-center {sizes.row}" data-testid="item-pending">
			<span class="flex grow items-center gap-3 {sizes.text}">
				<span
					class="flex shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-line-strong {sizes.box}"
					aria-hidden="true"
				></span>
				<span>
					{item.name}
					{#if item.quantity}
						<span class="text-muted">· {item.quantity}</span>
					{/if}
				</span>
			</span>
			<span class="text-info" title="Wird gesendet, sobald Netz da ist">
				<CloudUpload class="size-4" aria-hidden="true" /><span class="sr-only">
					Wird gesendet, sobald Netz da ist
				</span>
			</span>
		</li>
	{:else}
		<li class="flex items-center {sizes.row} {item.checked ? 'opacity-60' : ''}">
			<form method="POST" action="?/toggle" class="flex grow" {@attach enhanced(submit())}>
				<input type="hidden" name="id" value={item.id} />
				<input type="hidden" name="checked" value={String(!item.checked)} />
				<button
					class="flex grow items-center gap-3 text-left {sizes.text}"
					aria-pressed={item.checked}
					aria-label="{item.name}{item.quantity ? ` ${item.quantity}` : ''} {item.checked
						? 'wieder auf die Liste'
						: 'abhaken'}"
					data-testid="item"
				>
					<span
						class="flex shrink-0 items-center justify-center rounded-md border-2 {sizes.box} {item.checked
							? 'border-accent bg-accent text-on-accent'
							: 'border-line-strong bg-raised'}"
						aria-hidden="true"
					>
						{#if item.checked}<Check class="size-4/5" strokeWidth={3} />{/if}
					</span>
					<span class={item.checked ? 'line-through' : ''}>
						{item.name}
						{#if item.quantity}
							<span class="text-muted">· {item.quantity}</span>
						{/if}
					</span>
				</button>
			</form>
			<button
				type="button"
				class="flex shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-overlay hover:text-fg {large
					? 'size-14'
					: 'size-11'}"
				onclick={() => (editId = item.id)}
				aria-label="{item.name} bearbeiten"
			>
				<Pencil class={large ? 'size-6' : 'size-4'} aria-hidden="true" />
			</button>
			{#if item.pending}
				<span class="text-info" title="Wird gesendet, sobald Netz da ist">
					<CloudUpload class="size-4" aria-hidden="true" /><span class="sr-only">
						Wird gesendet, sobald Netz da ist
					</span>
				</span>
			{/if}
		</li>
	{/if}
{/snippet}

<div
	class={large
		? 'grid min-h-0 grow grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6'
		: 'flex min-h-0 flex-col gap-4'}
>
	<div class="flex flex-col gap-4">
		<form
			method="POST"
			action="?/add"
			class="flex gap-2 {large ? 'flex-col' : ''}"
			{@attach enhanced(submit(afterAdd))}
		>
			<input type="hidden" name="listId" value={list.id} />
			<input
				bind:this={inputEl}
				bind:value={input}
				name="item"
				class="input grow {large ? 'min-h-16 px-5 text-2xl' : ''}"
				placeholder="z. B. 2 Liter Milch"
				aria-label="Artikel hinzufügen"
				autocomplete="off"
				enterkeyhint="done"
				maxlength="80"
				list="shopping-catalog-{list.id}"
			/>
			<datalist id="shopping-catalog-{list.id}">
				{#each suggestions as s (s.key)}
					<option value={s.name}></option>
				{/each}
			</datalist>
			<button
				class="btn-primary shrink-0 {large ? 'min-h-16 px-8 text-2xl' : ''}"
				disabled={!input.trim()}
			>
				Hinzufügen
			</button>
		</form>

		{#if pwa.pending.length > 0}
			<p
				class="flex items-center gap-2 rounded-control border border-info/30 bg-info-soft px-4 py-2 text-info"
				role="status"
			>
				<CloudUpload class="size-4 shrink-0" aria-hidden="true" />
				{pwa.pending.length === 1
					? 'Eine Änderung wird'
					: `${pwa.pending.length} Änderungen werden`}
				gesendet, sobald wieder Netz da ist.
			</p>
		{/if}

		{#if feedback}
			<p
				class="rounded-control border border-warn/30 bg-warn-soft px-4 py-2 text-warn"
				role="status"
			>
				{feedback}
			</p>
		{/if}

		{#if suggestions.length > 0}
			<div>
				<p class="mb-2 eyebrow {sizes.heading}">Oft gekauft</p>
				<div class="flex flex-wrap gap-2" data-testid="suggestions">
					{#each visibleSuggestions as s (s.key)}
						<form method="POST" action="?/add" {@attach enhanced(submit())}>
							<input type="hidden" name="listId" value={list.id} />
							<input type="hidden" name="item" value={s.name} />
							<button
								class="rounded-full border border-line bg-raised transition-colors hover:border-line-strong active:bg-accent-soft {sizes.chip}"
								aria-label="{s.name} hinzufügen"
							>
								{categoryInfo(s.category).icon}
								{s.name}
							</button>
						</form>
					{/each}
					{#if suggestions.length > visibleSuggestions.length}
						<button
							type="button"
							class="rounded-full font-semibold text-accent underline {sizes.chip}"
							onclick={() => (showAllSuggestions = true)}
						>
							Mehr …
						</button>
					{/if}
				</div>
			</div>
		{/if}
	</div>

	<div class="min-h-0 space-y-4 overflow-y-auto">
		{#if grouped.groups.length === 0}
			<p class="py-6 text-center text-muted {sizes.text}">
				{grouped.checked.length ? 'Alles im Wagen!' : 'Die Liste ist leer.'}
			</p>
		{/if}
		{#each grouped.groups as group (group.key)}
			<section aria-label={group.label} data-testid="category-{group.key}">
				<h3 class="mb-2 eyebrow {sizes.heading}">
					<span aria-hidden="true">{group.icon}</span>
					{group.label}
				</h3>
				<ul class="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
					{#each group.items as item (item.id)}
						{@render row(item)}
					{/each}
				</ul>
			</section>
		{/each}

		{#if grouped.checked.length > 0}
			<section aria-label="Im Wagen">
				<div class="mb-1 flex items-center justify-between">
					<h3 class="eyebrow {sizes.heading}">Im Wagen ({grouped.checked.length})</h3>
					<form method="POST" action="?/clearChecked" {@attach enhanced(submit())}>
						<input type="hidden" name="listId" value={list.id} />
						<button
							class="min-h-11 font-semibold text-accent underline {large ? 'text-xl' : 'text-sm'}"
						>
							Erledigte entfernen
						</button>
					</form>
				</div>
				<ul class="divide-y divide-line overflow-hidden rounded-card border border-line bg-canvas">
					{#each grouped.checked as item (item.id)}
						{@render row(item)}
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>

{#if editItem}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Artikel bearbeiten">
		<form
			method="POST"
			action="?/update"
			class="w-full max-w-lg space-y-4 panel"
			{@attach enhanced(submit(() => (editId = null)))}
		>
			<input type="hidden" name="id" value={editItem.id} />
			<h2 class="font-bold {large ? 'text-2xl' : 'text-xl'}">Artikel bearbeiten</h2>
			<div class="grid grid-cols-3 gap-3">
				<label class="col-span-2 block">
					<span class="label">Name</span>
					<input class="input" name="name" value={editItem.name} maxlength="80" required />
				</label>
				<label class="block">
					<span class="label">Menge</span>
					<input class="input" name="quantity" value={editItem.quantity ?? ''} maxlength="30" />
				</label>
			</div>
			<fieldset>
				<legend class="label">Kategorie (wird für nächstes Mal gemerkt)</legend>
				<div class="grid grid-cols-2 gap-2">
					{#each CATEGORIES as c (c.key)}
						<label
							class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 py-2 focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
						>
							<input
								type="radio"
								name="category"
								value={c.key}
								checked={editItem.category === c.key}
								class="sr-only"
							/>
							<span aria-hidden="true">{c.icon}</span>
							<span class="text-sm">{c.label}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<div class="flex flex-wrap justify-between gap-2">
				<button
					class="btn-danger"
					formaction="?/remove"
					formnovalidate
					aria-label="Artikel löschen"
				>
					<Trash2 class="size-4" aria-hidden="true" />Löschen
				</button>
				<div class="flex gap-2">
					<button type="button" class="btn-secondary" onclick={() => (editId = null)}>
						Abbrechen
					</button>
					<button class="btn-primary">Speichern</button>
				</div>
			</div>
		</form>
	</div>
{/if}
