<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ScanBarcode from '@lucide/svelte/icons/scan-barcode';
	import type { SubmitFunction } from '$app/forms';
	import { deserialize } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BarcodeScanner from './BarcodeScanner.svelte';
	import {
		SHELF_LIVES,
		cleanBarcode,
		expiringSoon,
		expiryLabel,
		expiryTone,
		shelfDate,
		PANTRY_USE_UP_DAYS
	} from '#lib/pantry.js';

	type Entry = {
		id: string;
		name: string;
		quantity: string | null;
		barcode: string | null;
		expiresOn: string;
	};

	let {
		items,
		recipes,
		today,
		large = false,
		recipeHref,
		submit
	}: {
		items: Entry[];
		recipes: { id: string; name: string; icon: string; uses: string[] }[];
		today: string;
		/** Große Bedienelemente fürs Tablet */
		large?: boolean;
		recipeHref: (id: string) => string;
		submit: (onSuccess?: (data: Record<string, unknown> | undefined) => void) => SubmitFunction;
	} = $props();

	let name = $state('');
	let quantity = $state('');
	let barcode = $state('');
	let expiresOn = $state('');
	let scanning = $state(false);
	let looking = $state(false);
	let note = $state<string | null>(null);
	let editId = $state<string | null>(null);
	let nameEl: HTMLInputElement | undefined = $state();

	const soon = $derived(expiringSoon(items, today, PANTRY_USE_UP_DAYS));
	const later = $derived(items.filter((i) => !soon.includes(i)));
	const chip = $derived(large ? 'px-4 py-2.5 text-lg' : 'px-4 py-2');
	const text = $derived(large ? 'text-2xl' : 'text-base');

	const TONES = {
		gone: 'border-danger/40 bg-danger-soft text-danger',
		soon: 'border-warn/40 bg-warn-soft text-warn',
		ok: 'border-line bg-raised text-muted'
	} as const;

	async function lookup(code: string) {
		const clean = cleanBarcode(code);
		if (!clean) {
			note = 'Der Strichcode stimmt nicht – bitte noch einmal.';
			return;
		}
		barcode = clean;
		looking = true;
		note = null;
		try {
			const body = new FormData();
			body.set('barcode', clean);
			const res = await fetch('?/lookup', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			const data = result.type === 'success' ? (result.data as Record<string, unknown>) : null;
			if (typeof data?.name === 'string' && data.name) {
				name = data.name;
				quantity = typeof data.quantity === 'string' ? data.quantity : quantity;
				note = `Erkannt: ${name}. Jetzt noch die Haltbarkeit wählen.`;
			} else {
				note =
					'Den Code kennen wir noch nicht – bitte einmal benennen, dann klappt es nächstes Mal.';
				nameEl?.focus();
			}
		} catch {
			note = 'Nachschlagen hat nicht geklappt – bitte den Namen eintippen.';
		} finally {
			looking = false;
		}
	}

	function scanned(code: string) {
		scanning = false;
		void lookup(code);
	}

	function afterAdd() {
		note = `„${name}“ ist im Vorrat.`;
		name = '';
		quantity = '';
		barcode = '';
		expiresOn = '';
	}
</script>

<div
	class={large
		? 'grid min-h-0 grow grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6'
		: 'flex flex-col gap-4'}
>
	<form
		method="POST"
		action="?/add"
		class="flex flex-col {large ? 'min-h-0 gap-3 overflow-y-auto pr-1' : 'gap-4 card'}"
		{@attach enhanced(submit(afterAdd))}
		aria-labelledby="pantry-add"
	>
		<h2 id="pantry-add" class="font-bold {large ? 'text-2xl' : 'text-lg'}">Einräumen</h2>
		<button
			type="button"
			class="btn-secondary {large ? 'min-h-14 text-xl' : ''}"
			onclick={() => (scanning = true)}
			disabled={looking}
		>
			<ScanBarcode class={large ? 'size-7' : 'size-5'} aria-hidden="true" />
			{looking ? 'Schaue nach …' : 'Strichcode scannen'}
		</button>
		<div class="flex gap-2">
			<label class="block grow">
				<span class="label">Strichcode (oder eintippen)</span>
				<input
					class="input {large ? 'min-h-14 text-xl' : ''}"
					name="barcode"
					inputmode="numeric"
					autocomplete="off"
					maxlength="16"
					enterkeyhint="search"
					onkeydown={(e) => {
						// Enter schlägt nach, statt das halbe Formular abzuschicken
						if (e.key !== 'Enter') return;
						e.preventDefault();
						if (barcode.trim() && !looking) void lookup(barcode);
					}}
					bind:value={barcode}
					data-testid="pantry-barcode"
				/>
			</label>
			<button
				type="button"
				class="btn-secondary self-end {large ? 'min-h-14 text-xl' : ''}"
				disabled={!barcode.trim() || looking}
				onclick={() => void lookup(barcode)}
			>
				Nachschlagen
			</button>
		</div>
		<div class="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2">
			<label class="block">
				<span class="label">Was?</span>
				<input
					bind:this={nameEl}
					class="input {large ? 'min-h-14 text-xl' : ''}"
					name="name"
					maxlength="80"
					required
					autocomplete="off"
					autocapitalize="sentences"
					enterkeyhint="next"
					placeholder="z. B. Joghurt"
					bind:value={name}
				/>
			</label>
			<label class="block">
				<span class="label">Menge (optional)</span>
				<input
					class="input {large ? 'min-h-14 text-xl' : ''}"
					name="quantity"
					maxlength="30"
					autocomplete="off"
					enterkeyhint="next"
					placeholder="500 g"
					bind:value={quantity}
				/>
			</label>
		</div>
		<fieldset>
			<legend class="label">Haltbar bis</legend>
			<div class="flex flex-wrap gap-2">
				{#each SHELF_LIVES as s (s.days)}
					{@render shelf(s.label, shelfDate(today, s.days))}
				{/each}
			</div>
			<input
				class="mt-2 input {large ? 'min-h-14 text-xl' : ''}"
				type="date"
				name="expiresOn"
				required
				aria-label="Datum (MHD)"
				bind:value={expiresOn}
			/>
		</fieldset>
		{#if note}
			<p class="text-muted" role="status" data-testid="pantry-note">{note}</p>
		{/if}
		<button
			class="btn-primary {large ? 'min-h-16 text-2xl' : ''}"
			disabled={!name.trim() || !expiresOn}
		>
			In den Vorrat
		</button>
	</form>

	{#snippet shelf(label: string, date: string)}
		<button
			type="button"
			class="rounded-full border {expiresOn === date
				? 'border-accent bg-accent text-on-accent'
				: 'border-line bg-raised'} {chip}"
			aria-pressed={expiresOn === date}
			onclick={() => (expiresOn = date)}
		>
			{label}
		</button>
	{/snippet}

	<div class="min-h-0 space-y-4 overflow-y-auto">
		{#if recipes.length > 0}
			<section class="space-y-2" aria-labelledby="use-up">
				<h2 id="use-up" class="eyebrow {large ? 'text-lg' : ''}">Passt zum Aufbrauchen</h2>
				<ul class="grid gap-2 {large ? 'grid-cols-2' : ''}" data-testid="pantry-recipes">
					{#each recipes as r (r.id)}
						<li>
							<a
								href={recipeHref(r.id)}
								class="flex items-center gap-3 rounded-card border border-accent/40 bg-accent-soft p-3 hover:border-accent"
							>
								<span class={large ? 'text-4xl' : 'text-3xl'} aria-hidden="true">{r.icon}</span>
								<span class="min-w-0">
									<span class="block font-semibold {text}">{r.name}</span>
									<span class="block text-muted {large ? 'text-lg' : 'text-sm'}">
										braucht {r.uses.join(', ')}
									</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if items.length === 0}
			<p class="text-muted {large ? 'text-xl' : ''}">
				Noch nichts im Vorrat. Räum ein, was schnell verdirbt – FamHub erinnert rechtzeitig.
			</p>
		{/if}

		{#if soon.length > 0}
			<section aria-labelledby="pantry-soon">
				<h2 id="pantry-soon" class="mb-2 eyebrow {large ? 'text-lg' : ''}">Bald aufbrauchen</h2>
				{@render rows(soon)}
			</section>
		{/if}
		{#if later.length > 0}
			<section aria-labelledby="pantry-later">
				<h2 id="pantry-later" class="mb-2 eyebrow {large ? 'text-lg' : ''}">Im Vorrat</h2>
				{@render rows(later)}
			</section>
		{/if}
	</div>
</div>

{#snippet rows(list: Entry[])}
	<ul class="divide-y divide-line rounded-card border border-line bg-surface">
		{#each list as item (item.id)}
			<li class="space-y-2 px-4 py-3" data-testid="pantry-item">
				<div class="flex items-center gap-3">
					<span class="min-w-0 grow">
						<span class="block font-semibold {text}">{item.name}</span>
						{#if item.quantity}<span class="text-muted {large ? 'text-lg' : 'text-sm'}">
								{item.quantity}
							</span>{/if}
					</span>
					<button
						type="button"
						class="min-h-11 shrink-0 rounded-full border px-3 py-1 font-semibold {TONES[
							expiryTone(item.expiresOn, today)
						]} {large ? 'text-lg' : 'text-sm'}"
						onclick={() => (editId = editId === item.id ? null : item.id)}
						aria-expanded={editId === item.id}
						aria-label="{item.name}: haltbar {expiryLabel(item.expiresOn, today)} – Datum ändern"
						data-testid="pantry-expiry"
					>
						{expiryLabel(item.expiresOn, today)}
					</button>
					<form method="POST" action="?/consume" {@attach enhanced(submit())}>
						<input type="hidden" name="id" value={item.id} />
						<button
							class="btn-secondary shrink-0 {large ? 'min-h-14 text-lg' : ''}"
							aria-label="{item.name} aufgebraucht"
						>
							<Check class={large ? 'size-6' : 'size-4'} aria-hidden="true" />Aufgebraucht
						</button>
					</form>
				</div>
				{#if editId === item.id}
					<form
						method="POST"
						action="?/setDate"
						class="flex gap-2"
						{@attach enhanced(submit(() => (editId = null)))}
					>
						<input type="hidden" name="id" value={item.id} />
						<input
							class="input grow"
							type="date"
							name="expiresOn"
							value={item.expiresOn}
							required
							aria-label="Neues Datum für {item.name}"
						/>
						<button class="btn-primary">Speichern</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if scanning}
	<BarcodeScanner onscan={scanned} onclose={() => (scanning = false)} />
{/if}
