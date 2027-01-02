<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import Phone from '@lucide/svelte/icons/phone';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { CABINET_SUGGESTIONS } from '#lib/pharmacy.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	let editing = $state<string | null>(null);
	/** Rückmeldung erscheint am Abschnitt, in dem abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true, done?: () => void): SubmitFunction =>
		() => {
			at = key;
			return async ({ result, update }) => {
				await update({ reset });
				if (result.type === 'success') done?.();
			};
		};
	const confirmRemove =
		(name: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(`„${name}“ aus der Hausapotheke entfernen?`)) return cancel();
			at = 'items';
		};
	type Item = (typeof data.items)[number];
	const keyOf = (i: Item | null) => (i ? `item-${i.id}` : 'items');
	const de = (day: string | null) =>
		day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : '';
	const badge: Record<Item['state'], string> = {
		expired: 'bg-danger-soft text-danger',
		soon: 'bg-warn-soft text-warn',
		low: 'bg-warn-soft text-warn',
		ok: 'bg-success-soft text-success'
	};
	const backBadge = {
		ok: 'bg-success-soft text-success',
		wait: 'bg-warn-soft text-warn',
		doctor: 'bg-danger-soft text-danger',
		unknown: 'bg-raised text-muted'
	};
	const backWord = { ok: 'Ja', wait: 'Noch nicht', doctor: 'Erst klären', unknown: 'Kein Eintrag' };
</script>

<svelte:head><title>Hausapotheke · FamHub</title></svelte:head>

<BackLink href="/app/health" label="Gesundheit" />
<h1 class="text-2xl font-bold">Hausapotheke</h1>
<p class="hint text-sm text-muted">
	Was da ist, was bald abläuft und was angebrochen ist. Am Tablet fragt ihr einfach „Haben wir noch
	Fiebersaft?“.
</p>

<section class="space-y-3 card" aria-labelledby="back-heading" data-testid="back-to-school">
	<h2 id="back-heading" class="text-lg font-bold">🏫 Darf wieder in Schule oder Kita?</h2>
	{#if at === 'rules'}
		<FormError {form} fields={['feverHours', 'stomachHours']} />
		{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
	{/if}
	{#if !data.children.length}
		<p class="text-sm text-muted">Noch keine Kinder angelegt.</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.children as c (c.id)}
				<li class="flex items-start gap-3 py-2" data-testid="back-{c.displayName}">
					<Avatar member={c} size="sm" />
					<div class="min-w-0 grow">
						<p class="font-semibold">
							{c.displayName}
							<span class="ml-1 rounded-full px-2 py-0.5 text-sm {backBadge[c.answer.state]}">
								{backWord[c.answer.state]}
							</span>
						</p>
						<p class="text-sm text-muted">
							{#if c.answer.state === 'unknown'}
								In den letzten zwei Wochen nichts zu Fieber, Magen-Darm oder Läusen eingetragen.
							{:else if c.answer.state === 'wait'}
								Frühestens {c.until} Uhr – {c.answer.reason}.
							{:else}
								{c.answer.reason}
							{/if}
						</p>
					</div>
				</li>
			{/each}
		</ul>
		<p class="hint text-sm text-muted">
			FamHub rechnet aus dem Fieber- und Beschwerdeprotokoll. Was wirklich gilt, steht im Merkblatt
			eurer Schule – im Zweifel fragt die Kinderärztin.
		</p>
	{/if}
	{#if isParent}
		<details>
			<summary class="cursor-pointer py-1 text-sm font-semibold text-accent">
				Regeln eurer Schule oder Kita
			</summary>
			<form
				method="POST"
				action="?/rules"
				class="mt-2 grid gap-3 sm:grid-cols-3"
				{@attach enhanced(from('rules', false))}
			>
				<div>
					<label class="label" for="rule-fever">Stunden fieberfrei</label>
					<input
						class="input"
						id="rule-fever"
						name="feverHours"
						type="number"
						min="0"
						max="168"
						defaultValue={data.feverHours}
					/>
					{#if at === 'rules'}<FieldError {form} name="feverHours" />{/if}
				</div>
				<div>
					<label class="label" for="rule-stomach">Stunden ohne Erbrechen/Durchfall</label>
					<input
						class="input"
						id="rule-stomach"
						name="stomachHours"
						type="number"
						min="0"
						max="168"
						defaultValue={data.stomachHours}
					/>
					{#if at === 'rules'}<FieldError {form} name="stomachHours" />{/if}
				</div>
				<div class="flex items-end">
					<button class="btn-primary w-full">Speichern</button>
				</div>
			</form>
		</details>
	{/if}
</section>

<section class="card p-0" aria-labelledby="items-heading" data-testid="cabinet">
	<h2 id="items-heading" class="px-4 pt-4 text-lg font-bold">🧰 Bestand</h2>
	{#if at === 'items' || at?.startsWith('item-')}
		<div class="px-4 pt-3">
			<FormError {form} fields={['name', 'expiresOn', 'openedOn', 'openDays']} />
			{#if form && 'saved' in form && form.saved}
				<p class="alert-success" role="status">{form.saved}</p>
			{/if}
		</div>
	{/if}
	{#if !data.items.length}
		<p class="p-4 text-sm text-muted">
			Noch leer. Tragt ein, was im Schrank steht – mit Ablaufdatum warnt FamHub rechtzeitig.
		</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.items as i (i.id)}
				<li class="px-4 py-3" data-testid="cabinet-item">
					<div class="flex flex-wrap items-start gap-2">
						<div class="min-w-0 grow">
							<p class="font-semibold">
								{i.name}{i.amount ? ` · ${i.amount}` : ''}
								<span class="ml-1 rounded-full px-2 py-0.5 text-sm {badge[i.state]}">
									{i.stateText}
								</span>
							</p>
							<p class="text-sm text-muted">
								{#if i.until}haltbar bis {de(i.until)}{:else}ohne Ablaufdatum{/if}{#if i.openedOn}
									· angebrochen {de(i.openedOn)}{/if}{#if i.note}
									· {i.note}{/if}
							</p>
						</div>
						<div class="flex flex-wrap gap-1">
							<form method="POST" action="?/shop" {@attach enhanced(from('items'))}>
								<input type="hidden" name="id" value={i.id} />
								<button class="btn-ghost min-h-10 px-2 text-sm">🛒 Nachkaufen</button>
							</form>
							<form method="POST" action="?/quick" {@attach enhanced(from('items'))}>
								<input type="hidden" name="id" value={i.id} />
								<input type="hidden" name="what" value="low" />
								<button class="btn-ghost min-h-10 px-2 text-sm" aria-pressed={i.low}>
									Fast leer
								</button>
							</form>
							{#if isParent}
								{#if !i.openedOn}
									<form method="POST" action="?/quick" {@attach enhanced(from('items'))}>
										<input type="hidden" name="id" value={i.id} />
										<input type="hidden" name="what" value="opened" />
										<button class="btn-ghost min-h-10 px-2 text-sm">Heute angebrochen</button>
									</form>
								{/if}
								<button
									type="button"
									class="btn-ghost min-h-10 px-2 text-sm"
									aria-expanded={editing === i.id}
									onclick={() => (editing = editing === i.id ? null : i.id)}
								>
									Ändern
								</button>
							{/if}
						</div>
					</div>
					{#if editing === i.id}
						<div class="mt-3 space-y-3 rounded-control border border-line p-3">
							{@render itemForm(i)}
							<form method="POST" action="?/quick" {@attach enhanced(confirmRemove(i.name))}>
								<input type="hidden" name="id" value={i.id} />
								<input type="hidden" name="what" value="remove" />
								<button class="btn-danger">Entfernen</button>
							</form>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if isParent}
		<details class="border-t border-line" open={!data.items.length}>
			<summary class="flex min-h-12 cursor-pointer items-center px-4 font-semibold text-accent">
				+ Eintragen
			</summary>
			<div class="px-4 pb-4">{@render itemForm(null)}</div>
		</details>
	{/if}
</section>

<section class="space-y-2 card" aria-labelledby="duty-heading" data-testid="duty">
	<h2 id="duty-heading" class="text-lg font-bold">🚑 Nachts und am Wochenende</h2>
	<a class="flex min-h-12 items-center gap-3" href="tel:116117">
		<Phone class="size-5 text-accent" aria-hidden="true" />
		<span><strong>116117</strong> – ärztlicher Bereitschaftsdienst</span>
	</a>
	<a class="flex min-h-12 items-center gap-3" href="tel:112">
		<Phone class="size-5 text-danger" aria-hidden="true" />
		<span><strong>112</strong> – Notruf</span>
	</a>
	<a
		class="flex min-h-12 items-center gap-3 text-accent underline"
		href="https://www.aponet.de/apotheke/notdienstsuche"
		target="_blank"
		rel="noopener noreferrer"
	>
		💊 Notdienst-Apotheke in der Nähe suchen (aponet.de)
	</a>
</section>

<datalist id="cabinet-suggestions">
	{#each CABINET_SUGGESTIONS as s (s)}<option value={s}></option>{/each}
</datalist>

{#snippet itemForm(i: Item | null)}
	<form
		method="POST"
		action={i ? '?/update' : '?/add'}
		class="grid gap-3 sm:grid-cols-2"
		{@attach enhanced(
			from(keyOf(i), !i, () => {
				if (i) editing = null;
			})
		)}
	>
		{#if i}<input type="hidden" name="id" value={i.id} />{/if}
		<div>
			<label class="label" for="cab-name-{i?.id ?? 'new'}">Was</label>
			<input
				class="input"
				id="cab-name-{i?.id ?? 'new'}"
				name="name"
				required
				maxlength="60"
				list="cabinet-suggestions"
				defaultValue={i?.name ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="cab-amount-{i?.id ?? 'new'}">Menge (optional)</label>
			<input
				class="input"
				id="cab-amount-{i?.id ?? 'new'}"
				name="amount"
				maxlength="40"
				placeholder="z. B. 1 Flasche, 10 Stück"
				defaultValue={i?.amount ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="cab-exp-{i?.id ?? 'new'}">Haltbar bis</label>
			<input
				class="input"
				id="cab-exp-{i?.id ?? 'new'}"
				name="expiresOn"
				type="date"
				defaultValue={i?.expiresOn ?? ''}
			/>
			{#if at === keyOf(i)}<FieldError {form} name="expiresOn" />{/if}
		</div>
		<div>
			<label class="label" for="cab-opened-{i?.id ?? 'new'}">Angebrochen am</label>
			<input
				class="input"
				id="cab-opened-{i?.id ?? 'new'}"
				name="openedOn"
				type="date"
				defaultValue={i?.openedOn ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="cab-days-{i?.id ?? 'new'}">Nach Anbruch haltbar (Tage)</label>
			<input
				class="input"
				id="cab-days-{i?.id ?? 'new'}"
				name="openDays"
				type="number"
				min="1"
				max="730"
				placeholder="z. B. 180 bei Fiebersaft"
				defaultValue={i?.openDays ?? ''}
			/>
			{#if at === keyOf(i)}<FieldError {form} name="openDays" />{/if}
		</div>
		<div>
			<label class="label" for="cab-note-{i?.id ?? 'new'}">Hinweis (optional)</label>
			<input
				class="input"
				id="cab-note-{i?.id ?? 'new'}"
				name="note"
				maxlength="120"
				placeholder="z. B. Kühlschrank"
				defaultValue={i?.note ?? ''}
			/>
		</div>
		<div class="sm:col-span-2">
			<button class="btn-primary w-full sm:w-auto">{i ? 'Speichern' : 'Eintragen'}</button>
		</div>
	</form>
{/snippet}
