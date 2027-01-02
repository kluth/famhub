<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { EXPENSE_CATEGORIES, categoryLabel } from '#lib/money.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Appliance = (typeof data.appliances)[number];

	const openBills = $derived(data.bills.filter((b) => !b.paidAt));
	const paidBills = $derived(data.bills.filter((b) => b.paidAt));
	const sum = $derived(data.summary);
	const share = $derived(
		sum.budgetCents ? Math.min(100, Math.round((sum.totalCents / sum.budgetCents) * 100)) : 0
	);

	const euro = (cents: number) =>
		(cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	const dayFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
	const monthFmt = new Intl.DateTimeFormat('de-DE', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const dayLabel = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
	const monthLabel = (m: string) => monthFmt.format(new Date(`${m}-01T00:00:00Z`));
	function shiftMonth(m: string, by: number) {
		const [y, mo] = m.split('-').map(Number);
		const n = y * 12 + (mo - 1) + by;
		return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
	}
	const isCurrent = $derived(data.month === data.today.slice(0, 7));

	const SOURCES: Record<string, string> = {
		voice: 'per Sprache',
		picnic: 'Picnic-Lieferung',
		bill: 'Rechnung'
	};

	/** Rückmeldung erscheint dort, wo abgeschickt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true, ask: string | null = null, gone = key): SubmitFunction =>
		({ submitter, cancel }) => {
			const remove = submitter?.getAttribute('formaction')?.startsWith('?/remove');
			if (remove && ask && !confirm(ask)) return cancel();
			// Nach dem Löschen gibt es die Zeile nicht mehr: Rückmeldung über der Liste
			at = remove ? gone : key;
			return async ({ update }) => update({ reset });
		};
</script>

<svelte:head><title>Haushaltsbuch · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Haushaltsbuch</h1>
<p class="hint text-sm text-muted">
	Ohne Bankanbindung: Ausgaben per Sprache („Rewe 34,20“), hier oder automatisch nach dem
	Picnic-Abgleich. Rechnungen landen mit Fälligkeit bei den Fristen, Garantien aus der Geräte-Akte
	auch.
</p>

<section class="card" aria-labelledby="monat-titel" data-testid="money-summary">
	<div class="flex items-center justify-between gap-2">
		<a
			class="btn-ghost"
			href="?monat={shiftMonth(data.month, -1)}"
			aria-label="Vormonat"
			data-sveltekit-replacestate
		>
			‹
		</a>
		<h2 id="monat-titel" class="text-lg font-bold">{monthLabel(data.month)}</h2>
		{#if isCurrent}
			<span class="w-11"></span>
		{:else}
			<a
				class="btn-ghost"
				href="?monat={shiftMonth(data.month, 1)}"
				aria-label="Nächster Monat"
				data-sveltekit-replacestate
			>
				›
			</a>
		{/if}
	</div>
	<p class="mt-2 text-3xl font-bold" data-testid="money-total">{euro(sum.totalCents)}</p>
	{#if sum.budgetCents}
		<div
			class="mt-2 h-3 overflow-hidden rounded-full bg-raised"
			role="meter"
			aria-label="Budget verbraucht"
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={share}
		>
			<div
				class={['h-full', (sum.leftCents ?? 0) < 0 ? 'bg-danger' : 'bg-accent']}
				style="width: {share}%"
			></div>
		</div>
		<p class="mt-1 text-sm" data-testid="money-left">
			{#if (sum.leftCents ?? 0) >= 0}
				Noch {euro(sum.leftCents ?? 0)} von {euro(sum.budgetCents)} übrig{#if sum.perDayCents}
					· etwa {euro(sum.perDayCents)} pro Tag{/if}
			{:else}
				<span class="font-semibold text-danger">
					{euro(-(sum.leftCents ?? 0))} über dem Budget von {euro(sum.budgetCents)}
				</span>
			{/if}
		</p>
	{/if}
	{#if sum.byCategory.length}
		<ul class="mt-3 grid gap-1 text-sm sm:grid-cols-2">
			{#each sum.byCategory as c (c.key)}
				<li class="flex justify-between gap-2" data-testid="money-category">
					<span>{EXPENSE_CATEGORIES.find((x) => x.key === c.key)?.icon ?? '📦'} {c.label}</span>
					<span class="font-semibold tabular-nums">{euro(c.cents)}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<details class="mt-3">
		<summary
			class="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent"
		>
			Monatsbudget {data.budgetCents ? 'ändern' : 'festlegen'}
		</summary>
		<form
			method="POST"
			action="?/budget"
			class="mt-2 space-y-2"
			{@attach enhanced(from('budget', false))}
		>
			<label class="label" for="budget">Budget pro Monat in Euro (leer = keins)</label>
			<div class="flex gap-2">
				<input
					class="input"
					id="budget"
					name="budget"
					inputmode="decimal"
					value={data.budgetCents ? String(data.budgetCents / 100).replace('.', ',') : ''}
					placeholder="z. B. 900"
				/>
				<button class="btn-primary">Speichern</button>
			</div>
			{#if at === 'budget'}{@render feedback(['budget'])}{/if}
		</form>
	</details>
</section>

{#if at === null}{@render feedback()}{/if}

<section class="card" aria-labelledby="neu-titel">
	<h2 id="neu-titel" class="mb-3 text-lg font-bold">Ausgabe eintragen</h2>
	<form method="POST" action="?/expense" class="space-y-3" {@attach enhanced(from('expense'))}>
		<div class="grid gap-3 sm:grid-cols-3">
			<div>
				<label class="label" for="store">Wo?</label>
				<input
					class="input"
					id="store"
					name="store"
					required
					maxlength="40"
					placeholder="z. B. Rewe"
				/>
				{#if at === 'expense'}<FieldError {form} name="store" />{/if}
			</div>
			<div>
				<label class="label" for="amount">Betrag</label>
				<input
					class="input"
					id="amount"
					name="amount"
					required
					inputmode="decimal"
					placeholder="34,20"
				/>
				{#if at === 'expense'}<FieldError {form} name="amount" />{/if}
			</div>
			<div>
				<label class="label" for="day">Am</label>
				<input class="input" id="day" name="day" type="date" value={data.today} max={data.today} />
			</div>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="category">Wofür?</label>
				<select class="input" id="category" name="category">
					<option value="">Automatisch nach dem Laden</option>
					{#each EXPENSE_CATEGORIES as c (c.key)}
						<option value={c.key}>{c.icon} {c.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="note">Notiz</label>
				<input class="input" id="note" name="note" maxlength="200" placeholder="optional" />
			</div>
		</div>
		{#if at === 'expense'}{@render feedback(['store', 'amount'])}{/if}
		<button class="btn-primary w-full sm:w-auto">
			<Plus class="size-4" aria-hidden="true" />Eintragen
		</button>
	</form>
</section>

<section class="card p-0" aria-labelledby="liste-titel">
	<h2 id="liste-titel" class="px-4 pt-4 text-lg font-bold">Ausgaben im {monthLabel(data.month)}</h2>
	{#if at === 'list'}<div class="px-4 pt-2">{@render feedback()}</div>{/if}
	{#if data.expenses.length === 0}
		<p class="p-4 text-sm text-muted">
			Noch nichts eingetragen. Am Tablet reicht „Rewe 34,20“ – mit Elternrechten.
		</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.expenses as e (e.id)}
				<li class="flex items-center gap-3 px-4 py-2" data-testid="expense">
					<span class="text-xl" aria-hidden="true">
						{EXPENSE_CATEGORIES.find((x) => x.key === e.category)?.icon ?? '📦'}
					</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold break-words">{e.store}</span>
						<span class="block text-sm text-muted">
							{[dayLabel(e.day), categoryLabel(e.category), SOURCES[e.source], e.by, e.note]
								.filter(Boolean)
								.join(' · ')}
						</span>
					</span>
					<span class="font-semibold tabular-nums">{euro(e.amountCents)}</span>
					<form
						method="POST"
						action="?/removeExpense"
						{@attach enhanced(from('list', true, 'Diese Ausgabe löschen?'))}
					>
						<input type="hidden" name="id" value={e.id} />
						<button
							class="btn-ghost text-danger"
							formaction="?/removeExpense"
							aria-label="{e.store} {euro(e.amountCents)} löschen"
						>
							<Trash class="size-4" aria-hidden="true" />
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section class="card p-0" aria-labelledby="rechnungen-titel" data-testid="bills">
	<h2 id="rechnungen-titel" class="px-4 pt-4 text-lg font-bold">Rechnungen</h2>
	{#if at === 'bills'}<div class="px-4 pt-2">{@render feedback()}</div>{/if}
	{#if openBills.length === 0}
		<p class="p-4 text-sm text-muted">
			Keine offenen Rechnungen. Fotografiert ihr eine Rechnung unter „Elternbrief lesen“, schlägt
			FamHub sie hier vor.
		</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each openBills as b (b.id)}
				<li class="flex flex-wrap items-center gap-3 px-4 py-3" data-testid="bill">
					<span class="text-2xl" aria-hidden="true">🧾</span>
					<span class="min-w-0 grow">
						<span class="block font-semibold break-words">{b.payee}</span>
						<span class="block text-sm text-muted">
							{euro(b.amountCents)}{b.dueOn ? ` · fällig ${dayLabel(b.dueOn)}` : ''}{b.note
								? ` · ${b.note}`
								: ''}
						</span>
					</span>
					<form method="POST" action="?/paid" {@attach enhanced(from('bills'))}>
						<input type="hidden" name="id" value={b.id} />
						<button class="btn-secondary" aria-label="{b.payee} bezahlt">
							<Check class="size-4" aria-hidden="true" />Bezahlt
						</button>
					</form>
					<form
						method="POST"
						action="?/removeBill"
						{@attach enhanced(from('bills', true, 'Diese Rechnung löschen?'))}
					>
						<input type="hidden" name="id" value={b.id} />
						<button
							class="btn-ghost text-danger"
							formaction="?/removeBill"
							aria-label="Rechnung {b.payee} löschen"
						>
							<Trash class="size-4" aria-hidden="true" />
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	<details class="border-t border-line px-4 py-2">
		<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
			Rechnung eintragen
		</summary>
		<form method="POST" action="?/bill" class="space-y-3 pb-2" {@attach enhanced(from('bill'))}>
			<div class="grid gap-3 sm:grid-cols-3">
				<div>
					<label class="label" for="payee">Von wem?</label>
					<input
						class="input"
						id="payee"
						name="payee"
						required
						maxlength="60"
						placeholder="z. B. Stadtwerke"
					/>
				</div>
				<div>
					<label class="label" for="bill-amount">Betrag</label>
					<input
						class="input"
						id="bill-amount"
						name="amount"
						required
						inputmode="decimal"
						placeholder="89,00"
					/>
					{#if at === 'bill'}<FieldError {form} name="amount" />{/if}
				</div>
				<div>
					<label class="label" for="dueOn">Fällig am</label>
					<input class="input" id="dueOn" name="dueOn" type="date" />
				</div>
			</div>
			<div>
				<label class="label" for="bill-note">Notiz</label>
				<input
					class="input"
					id="bill-note"
					name="note"
					maxlength="200"
					placeholder="z. B. Kundennummer"
				/>
			</div>
			{#if at === 'bill'}{@render feedback(['amount'])}{/if}
			<button class="btn-primary">Eintragen</button>
		</form>
	</details>
	{#if paidBills.length}
		<details class="border-t border-line px-4 py-2">
			<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold">
				Bezahlt ({paidBills.length})
			</summary>
			<ul class="divide-y divide-line pb-2">
				{#each paidBills as b (b.id)}
					<li class="flex justify-between gap-2 py-2 text-sm" data-testid="bill-paid">
						<span class="text-muted">{b.payee}{b.paidBy ? ` · ${b.paidBy}` : ''}</span>
						<span class="tabular-nums">{euro(b.amountCents)}</span>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<section class="card p-0" aria-labelledby="geraete-titel" data-testid="appliances">
	<h2 id="geraete-titel" class="px-4 pt-4 text-lg font-bold">Geräte-Akte</h2>
	<p class="hint px-4 text-sm text-muted">
		Modell, Kaufdatum, Garantie und Kundendienst. Das Tablet kennt die Modelle – fragt einfach „Was
		heißt E15 bei der Spülmaschine?“.
	</p>
	{#if at === 'appliances'}<div class="px-4 pt-2">{@render feedback()}</div>{/if}
	{#if data.appliances.length}
		<ul class="mt-2 divide-y divide-line">
			{#each data.appliances as a (a.id)}
				<li class="px-4 py-3" data-testid="appliance">
					<p class="font-semibold">{a.name}{a.model ? ` · ${a.model}` : ''}</p>
					<p class="text-sm text-muted" data-testid="appliance-info">
						{[
							a.boughtOn ? `gekauft ${dayLabel(a.boughtOn)} ${a.boughtOn.slice(0, 4)}` : null,
							a.warrantyUntil
								? a.warrantyUntil >= data.today
									? `Garantie bis ${dayLabel(a.warrantyUntil)} ${a.warrantyUntil.slice(0, 4)}`
									: 'Garantie abgelaufen'
								: null,
							a.service
						]
							.filter(Boolean)
							.join(' · ')}
					</p>
					<details>
						<summary
							class="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent"
						>
							Ändern
						</summary>
						{@render applianceForm(a, `a-${a.id}`)}
					</details>
				</li>
			{/each}
		</ul>
	{/if}
	<details class="border-t border-line px-4 py-2">
		<summary class="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
			Gerät eintragen
		</summary>
		{@render applianceForm(null, 'neu')}
	</details>
</section>

{#snippet applianceForm(a: Appliance | null, prefix: string)}
	<form
		method="POST"
		action="?/appliance"
		class="space-y-3 pb-2"
		{@attach enhanced(from(a ? a.id : 'appliance', !a, 'Dieses Gerät löschen?', 'appliances'))}
	>
		{#if a}<input type="hidden" name="id" value={a.id} />{/if}
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="{prefix}-name">Gerät</label>
				<input
					class="input"
					id="{prefix}-name"
					name="name"
					required
					maxlength="60"
					value={a?.name ?? ''}
					placeholder="z. B. Spülmaschine"
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-model">Modell</label>
				<input
					class="input"
					id="{prefix}-model"
					name="model"
					maxlength="80"
					value={a?.model ?? ''}
					placeholder="z. B. Bosch SMS4HVI33E"
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-bought">Gekauft am</label>
				<input
					class="input"
					id="{prefix}-bought"
					name="boughtOn"
					type="date"
					value={a?.boughtOn ?? ''}
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-warranty">Garantie bis</label>
				<input
					class="input"
					id="{prefix}-warranty"
					name="warrantyUntil"
					type="date"
					value={a?.warrantyUntil ?? ''}
				/>
			</div>
		</div>
		<div>
			<label class="label" for="{prefix}-service">Kundendienst</label>
			<input
				class="input"
				id="{prefix}-service"
				name="service"
				maxlength="300"
				value={a?.service ?? ''}
				placeholder="Telefon, Website, Kundennummer"
			/>
		</div>
		<div>
			<label class="label" for="{prefix}-note">Notiz</label>
			<input class="input" id="{prefix}-note" name="note" maxlength="500" value={a?.note ?? ''} />
		</div>
		{#if at === (a ? a.id : 'appliance')}{@render feedback(['name'])}{/if}
		<div class="flex flex-wrap gap-2">
			<button class="btn-primary">{a ? 'Speichern' : 'Eintragen'}</button>
			{#if a}
				<button class="btn-ghost text-danger" formaction="?/removeAppliance" formnovalidate>
					Löschen
				</button>
			{/if}
		</div>
	</form>
{/snippet}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
