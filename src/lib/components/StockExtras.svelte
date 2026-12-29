<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import { STAPLE_LEVELS, type StapleLevel } from '#lib/stock.js';
	import { expiryLabel, expiryTone } from '#lib/pantry.js';

	type StapleRow = {
		id: string;
		name: string;
		level: StapleLevel;
		count: number | null;
		minCount: number | null;
		needs: boolean;
	};
	type StockRow = { id: string; name: string; kind: string; expiresOn: string };

	let {
		stock,
		today,
		large = false,
		showStock = true,
		submit
	}: {
		stock: { guests: boolean; staples: StapleRow[]; stock: StockRow[] };
		today: string;
		large?: boolean;
		/** Reste-Liste zeigen (in der App stehen sie schon in der Vorratsliste) */
		showStock?: boolean;
		submit: (onSuccess?: (data: Record<string, unknown> | undefined) => void) => SubmitFunction;
	} = $props();

	let note = $state<string | null>(null);
	let editId = $state<string | null>(null);
	const big = $derived(large ? 'min-h-14 text-xl' : '');

	const LEVEL_TONES: Record<StapleLevel, string> = {
		full: 'border-success bg-success-soft text-success',
		half: 'border-accent bg-accent-soft text-accent',
		low: 'border-warn bg-warn-soft text-warn',
		empty: 'border-danger bg-danger-soft text-danger'
	};
	const STOCK_TONES = {
		gone: 'text-danger',
		soon: 'text-warn',
		ok: 'text-muted'
	} as const;

	function saved(data: Record<string, unknown> | undefined) {
		if (typeof data?.stocked === 'string') {
			note = `„${data.stocked}“ steht im Vorrat – am besten ${expiryLabel(String(data.until), today)}.`;
		} else if (typeof data?.staple === 'string') {
			note =
				typeof data.listed === 'string'
					? `${data.staple} wird knapp – steht jetzt auf der Liste ${data.listed}.`
					: `${data.staple} ist gespeichert.`;
		}
		editId = null;
	}
</script>

<div class="flex flex-col gap-4" data-testid="stock-extras">
	{#if note}
		<p class="text-muted" role="status" data-testid="stock-note">{note}</p>
	{/if}

	<section class="flex flex-col gap-3 {large ? '' : 'card'}" aria-labelledby="leftover-title">
		<h2 id="leftover-title" class="font-bold {large ? 'text-2xl' : 'text-lg'}">
			Reste und Angebrochenes
		</h2>
		<p class="text-muted {large ? 'text-lg' : 'text-sm'}">
			FamHub schätzt, wie lange es hält, und erinnert daran. Am Tablet reicht „Reste Bolognese“ oder
			„Die Sahne ist angebrochen“.
		</p>
		<form
			method="POST"
			action="?/stock"
			class="flex flex-wrap items-end gap-2"
			{@attach enhanced(submit(saved))}
		>
			<label class="block grow">
				<span class="label">Was?</span>
				<input
					class="input {big}"
					name="name"
					maxlength="60"
					required
					autocomplete="off"
					placeholder="z. B. Bolognese"
				/>
			</label>
			<label class="block">
				<span class="label">Art</span>
				<select class="input {big}" name="kind">
					<option value="leftover">Reste</option>
					<option value="opened">Angebrochen</option>
				</select>
			</label>
			<button class="btn-primary {big}">Eintragen</button>
		</form>
		{#if showStock && stock.stock.length > 0}
			<ul class="divide-y divide-line rounded-card border border-line" data-testid="stock-list">
				{#each stock.stock as s (s.id)}
					<li class="flex items-center justify-between gap-3 px-4 py-2" data-testid="stock-item">
						<span class="font-semibold {large ? 'text-xl' : ''}">{s.name}</span>
						<span
							class="{STOCK_TONES[expiryTone(s.expiresOn, today)]} {large ? 'text-lg' : 'text-sm'}"
						>
							{expiryLabel(s.expiresOn, today)}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="flex flex-col gap-3 {large ? '' : 'card'}" aria-labelledby="staples-title">
		<h2 id="staples-title" class="font-bold {large ? 'text-2xl' : 'text-lg'}">Grundvorrat</h2>
		<p class="text-muted {large ? 'text-lg' : 'text-sm'}">
			Ohne Haltbarkeitsdatum: Mehl, Reis, Klopapier. Wird etwas knapp, steht es von selbst auf der
			Einkaufsliste; abgehakt heißt wieder voll. „Mehl wird knapp“ geht auch per Sprache.
		</p>
		{#if stock.guests}
			<p class="alert-warn" data-testid="staples-guests">
				Bald kommt Besuch – was nur noch halb voll ist, lieber jetzt mitkaufen.
			</p>
		{/if}
		{#if stock.staples.length > 0}
			<ul class="divide-y divide-line rounded-card border border-line" data-testid="staples">
				{#each stock.staples as s (s.id)}
					<li class="space-y-2 px-4 py-3" data-testid="staple">
						<div class="flex flex-wrap items-center gap-2">
							<button
								type="button"
								class="min-w-0 grow text-left font-semibold {large ? 'text-xl' : ''}"
								aria-expanded={editId === s.id}
								onclick={() => (editId = editId === s.id ? null : s.id)}
							>
								{s.name}
								{#if s.count !== null}<span class="font-normal text-muted">
										· noch {s.count}{s.minCount !== null ? ` (ab ${s.minCount} nachkaufen)` : ''}
									</span>{/if}
								{#if s.needs}<span
										class="ml-1 text-sm font-normal text-warn"
										data-testid="staple-needs"
									>
										· nachkaufen
									</span>{/if}
							</button>
							<form
								method="POST"
								action="?/stapleLevel"
								class="flex gap-1"
								aria-label="Füllstand {s.name}"
								{@attach enhanced(submit(saved))}
							>
								<input type="hidden" name="id" value={s.id} />
								{#each STAPLE_LEVELS as l (l.key)}
									<button
										name="level"
										value={l.key}
										class="rounded-full border px-3 {large
											? 'min-h-12 text-lg'
											: 'min-h-10 text-sm'} {s.level === l.key
											? LEVEL_TONES[l.key]
											: 'border-line bg-raised text-muted'}"
										aria-pressed={s.level === l.key}
									>
										{l.short}
									</button>
								{/each}
							</form>
						</div>
						{#if editId === s.id}
							<div class="flex flex-wrap items-end gap-2">
								<form
									method="POST"
									action="?/staple"
									class="flex flex-wrap items-end gap-2"
									{@attach enhanced(submit(saved))}
								>
									<input type="hidden" name="id" value={s.id} />
									<input type="hidden" name="level" value={s.level} />
									<label class="block">
										<span class="label">Name</span>
										<input class="input" name="name" value={s.name} maxlength="40" required />
									</label>
									<label class="block w-28">
										<span class="label">Bestand</span>
										<input
											class="input"
											name="count"
											inputmode="numeric"
											value={s.count ?? ''}
											maxlength="3"
										/>
									</label>
									<label class="block w-36">
										<span class="label">Nachkaufen ab</span>
										<input
											class="input"
											name="minCount"
											inputmode="numeric"
											value={s.minCount ?? ''}
											maxlength="3"
										/>
									</label>
									<button class="btn-primary">Speichern</button>
								</form>
								<form method="POST" action="?/removeStaple" {@attach enhanced(submit(saved))}>
									<input type="hidden" name="id" value={s.id} />
									<button
										class="btn-ghost text-danger"
										aria-label="{s.name} aus dem Grundvorrat nehmen"
									>
										<Trash2 class="size-5" aria-hidden="true" />
									</button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		<details>
			<summary class="cursor-pointer font-semibold {large ? 'text-xl' : ''}">
				Zum Grundvorrat hinzufügen
			</summary>
			<form
				method="POST"
				action="?/staple"
				class="mt-3 flex flex-wrap items-end gap-2"
				{@attach enhanced(submit(saved))}
			>
				<label class="block grow">
					<span class="label">Was?</span>
					<input
						class="input {big}"
						name="name"
						maxlength="40"
						required
						autocomplete="off"
						placeholder="z. B. Klopapier"
					/>
				</label>
				<label class="block w-28">
					<span class="label">Bestand</span>
					<input class="input {big}" name="count" inputmode="numeric" maxlength="3" />
				</label>
				<label class="block w-36">
					<span class="label">Nachkaufen ab</span>
					<input class="input {big}" name="minCount" inputmode="numeric" maxlength="3" />
				</label>
				<input type="hidden" name="level" value="full" />
				<button class="btn-primary {big}">Hinzufügen</button>
			</form>
		</details>
	</section>
</div>
