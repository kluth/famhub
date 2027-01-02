<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Truck from '@lucide/svelte/icons/truck';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import { PICNIC_COUNTRIES, deliveryText, picnicCount } from '#lib/picnic.js';
	import { formatCents } from '#lib/shopping/offers.js';
	import { shortDay } from '#lib/delivery-plan.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let error = $state<string | null>(null);
	let busy = $state(false);
	let checked = $state<{ missing: string[]; stored: string[]; total: number } | null>(null);
	let filled = $state<{
		added: string[];
		failed: string[];
		skipped: string[];
		cart: { totalCount: number; totalPrice: number } | null;
	} | null>(null);

	function submit(onSuccess?: (data: Record<string, unknown> | undefined) => void): SubmitFunction {
		return () => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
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
		};
	}
</script>

<svelte:head><title>Picnic · FamHub</title></svelte:head>

<div class="flex items-center gap-2">
	<a href="/app/shopping" class="btn-ghost size-11 p-0" aria-label="Zurück zur Einkaufsliste">
		<ArrowLeft class="size-5" aria-hidden="true" />
	</a>
	<h1 class="text-2xl font-bold">Bei Picnic bestellen</h1>
</div>

{#if error}
	<p class="alert-error" role="alert">{error}</p>
{/if}

{#if !data.allowed}
	<p class="card text-muted">Bei Picnic bestellen nur Eltern.</p>
{:else if !data.status || data.status.lastError}
	<section class="space-y-4 card" aria-labelledby="picnic-connect">
		<h2 id="picnic-connect" class="text-lg font-bold">
			{data.status ? 'Neu verbinden' : 'Picnic-Konto verbinden'}
		</h2>
		{#if data.status?.lastError}
			<p
				class="rounded-control border border-warn/30 bg-warn-soft px-4 py-2 text-warn"
				role="status"
			>
				{data.status.lastError}
			</p>
		{/if}
		<p class="hint text-sm text-muted">
			FamHub legt die Artikel eurer Einkaufsliste in den Picnic-Warenkorb. Lieferzeit wählen und
			bezahlen macht ihr wie gewohnt in der Picnic-App. Picnic hat keine offizielle Schnittstelle –
			FamHub nutzt die der App. Das Passwort wird nicht gespeichert, nur der Anmeldeschlüssel
			(verschlüsselt). Ändert Picnic etwas, kann es zeitweise hängen.
		</p>
		<form method="POST" action="?/connect" class="space-y-3" {@attach enhanced(submit())}>
			<label class="block">
				<span class="label">Land</span>
				<select class="input" name="country">
					{#each PICNIC_COUNTRIES as c (c.code)}
						<option value={c.code} selected={c.code === (data.status?.country ?? 'DE')}>
							{c.label}
						</option>
					{/each}
				</select>
			</label>
			<label class="block">
				<span class="label">E-Mail bei Picnic</span>
				<input
					class="input"
					type="email"
					name="email"
					autocomplete="off"
					required
					maxlength="200"
					value={data.status?.email ?? ''}
				/>
			</label>
			<label class="block">
				<span class="label">Passwort bei Picnic</span>
				<input
					class="input"
					type="password"
					name="password"
					autocomplete="off"
					required
					maxlength="200"
				/>
			</label>
			<button class="btn-primary" disabled={busy}>{busy ? 'Verbinde …' : 'Verbinden'}</button>
		</form>
	</section>
{:else if data.status.pending2fa}
	<section class="space-y-4 card" aria-labelledby="picnic-code">
		<h2 id="picnic-code" class="text-lg font-bold">Code aus der SMS</h2>
		<p class="text-muted">
			Picnic hat eine SMS an die Handynummer des Kontos {data.status.email} geschickt.
		</p>
		<form method="POST" action="?/verify" class="flex gap-2" {@attach enhanced(submit())}>
			<input
				class="input grow"
				name="code"
				inputmode="numeric"
				autocomplete="one-time-code"
				maxlength="10"
				required
				aria-label="Code aus der SMS"
			/>
			<button class="btn-primary" disabled={busy}>Bestätigen</button>
		</form>
		<div class="flex flex-wrap gap-2">
			<form method="POST" action="?/resend" {@attach enhanced(submit())}>
				<button class="btn-secondary">Neuen Code schicken</button>
			</form>
			<form method="POST" action="?/disconnect" {@attach enhanced(submit())}>
				<button class="btn-ghost">Abbrechen</button>
			</form>
		</div>
		{#if form && 'resent' in form && form.resent}
			<p class="text-sm text-muted" role="status">Neuer Code ist unterwegs.</p>
		{/if}
	</section>
{:else}
	{#if data.delivery}
		<p
			class="flex items-center gap-2 rounded-control border border-accent/40 bg-accent-soft px-4 py-3 font-semibold"
			data-testid="picnic-delivery"
		>
			<Truck class="size-5 shrink-0 text-accent" aria-hidden="true" />
			Picnic kommt {deliveryText(
				new Date(data.delivery.start),
				new Date(data.delivery.end),
				data.timeZone,
				data.today
			)}
		</p>
	{/if}

	{#if checked}
		<section class="space-y-1 card" role="status" data-testid="picnic-checked">
			<h2 class="text-lg font-bold">Lieferung abgeglichen</h2>
			<p class="text-muted">
				Bezahlte Preise sind gemerkt ({formatCents(checked.total)} insgesamt).
			</p>
			{#if checked.stored.length}
				<p>Im Vorrat: {checked.stored.join(', ')}</p>
			{/if}
			{#if checked.missing.length}
				<p class="text-warn">Wieder auf der Liste: {checked.missing.join(', ')}</p>
			{/if}
		</section>
	{:else if data.check}
		{#await data.check then check}
			{#if check}
				<form
					method="POST"
					action="?/check"
					class="space-y-3 card"
					data-testid="picnic-check"
					{@attach enhanced(submit((r) => (checked = r?.checked as typeof checked)))}
				>
					<h2 class="text-lg font-bold">Lieferung prüfen</h2>
					<p class="hint text-sm text-muted">
						Was fehlt, kommt wieder auf die Liste. Mit Datum kommt es in den Vorrat.
					</p>
					<input type="hidden" name="deliveryId" value={check.id} />
					<ul class="divide-y divide-line">
						{#each check.lines as line (line.productId)}
							<li class="space-y-2 py-2" data-testid="picnic-check-row">
								<input type="hidden" name="productId" value={line.productId} />
								<div class="flex items-baseline justify-between gap-2">
									<span class="font-semibold">
										{line.quantity > 1 ? `${line.quantity}× ` : ''}{line.listName}
									</span>
									<span class="text-sm text-muted">{formatCents(line.priceCents)}</span>
								</div>
								{#if line.warnings.length}
									<p class="text-sm text-warn" data-testid="picnic-allergy">
										⚠️ Allergie: {line.warnings.join('; ')}
									</p>
								{/if}
								<div class="flex flex-wrap items-center gap-3">
									<label class="flex min-h-11 items-center gap-2">
										<input type="checkbox" class="size-5" name="missing:{line.productId}" />
										Fehlt
									</label>
									<label class="flex items-center gap-2 text-sm">
										Haltbar bis
										<input
											class="input w-40"
											type="date"
											name="expires:{line.productId}"
											aria-label="Haltbar bis {line.listName}"
										/>
									</label>
								</div>
							</li>
						{/each}
					</ul>
					<button class="btn-primary" disabled={busy}>Abgleichen</button>
				</form>
			{/if}
		{/await}
	{/if}

	{#if data.basket}
		{#await data.basket then result}
			{#if result.basket && result.basket.lines.length}
				<details class="card" data-testid="picnic-basket">
					<summary class="cursor-pointer font-semibold">
						Im Korb: {result.basket.lines.reduce((n, l) => n + l.quantity, 0)} Produkte · {formatCents(
							result.basket.totalCents
						)}{result.basket.gapCents
							? ` · noch ${formatCents(result.basket.gapCents)} bis zum Mindestbestellwert`
							: ''}
					</summary>
					<ul class="mt-2 space-y-1">
						{#each result.basket.lines as line (line.productId)}
							<li data-testid="picnic-basket-line">
								<span class={line.unavailable ? 'line-through' : ''}>
									{line.quantity > 1 ? `${line.quantity}× ` : ''}{line.name}
								</span>
								<span class="text-sm text-muted">· {formatCents(line.priceCents)}</span>
								{#if line.unavailable}<span class="text-sm text-warn">· nicht lieferbar</span>{/if}
								{#if line.warnings.length}
									<span class="text-sm text-warn" data-testid="picnic-allergy">
										· ⚠️ {line.warnings.join('; ')}
									</span>
								{/if}
								{#each line.replacements.filter((r) => r.warnings.length) as r (r.name)}
									<p class="text-sm text-warn">
										Ersatz {r.name}: ⚠️ {r.warnings.join('; ')}
									</p>
								{/each}
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		{/await}
	{/if}

	{#if data.plan}
		{#await data.plan then plan}
			{#if plan}
				{#if plan.rush}
					<section class="space-y-2 alert-warn" data-testid="picnic-rush" aria-label="Feiertage">
						<p class="font-semibold">🎄 {plan.rush.text}</p>
						{#if plan.split && (plan.split.early.length || plan.split.late.length)}
							<div class="grid gap-2 sm:grid-cols-2" data-testid="picnic-split">
								<div>
									<p class="text-sm font-semibold">Jetzt bestellen (hält):</p>
									<p class="text-sm">
										{plan.split.early.map((i) => i.name).join(', ') || '–'}
									</p>
								</div>
								<div>
									<p class="text-sm font-semibold">Für die letzte Lieferung vorher (frisch):</p>
									<p class="text-sm">{plan.split.late.map((i) => i.name).join(', ') || '–'}</p>
								</div>
							</div>
						{/if}
					</section>
				{/if}
				{#if plan.coverage}
					<p class="card" data-testid="picnic-coverage">🍽️ {plan.coverage.text}</p>
				{/if}
				{#if plan.slots.length}
					<details class="card" data-testid="picnic-slots">
						<summary class="cursor-pointer font-semibold">Lieferfenster bei Picnic</summary>
						<ul class="mt-2 space-y-1 text-sm">
							{#each plan.slots as slot, i (i)}
								<li class={slot.available ? '' : 'text-muted line-through'}>
									{shortDay(slot.day)}
									{slot.from}–{slot.to}
									· bestellen bis {slot.cutOff}{slot.minimumCents
										? ` · ab ${formatCents(slot.minimumCents)}`
										: ''}{slot.selected ? ' · gewählt' : ''}
								</li>
							{/each}
						</ul>
					</details>
				{/if}
			{/if}
		{/await}
	{/if}

	{#if filled}
		<section class="space-y-2 card" role="status" data-testid="picnic-filled">
			<h2 class="text-lg font-bold">
				{filled.added.length === 1 ? '1 Artikel' : `${filled.added.length} Artikel`} im Picnic-Warenkorb
			</h2>
			{#if filled.cart}
				<p class="text-muted">
					Warenkorb jetzt: {filled.cart.totalCount} Produkte · {formatCents(filled.cart.totalPrice)}
				</p>
			{/if}
			{#if filled.skipped.length}
				<p class="text-muted" data-testid="picnic-skipped">
					Lag schon im Korb (nicht doppelt): {filled.skipped.join(', ')}
				</p>
			{/if}
			{#if filled.failed.length}
				<p class="text-warn">Nicht geklappt: {filled.failed.join(', ')}</p>
			{/if}
			<p>Jetzt in der Picnic-App Lieferzeit wählen und bestellen.</p>
			<button type="button" class="btn-secondary" onclick={() => (filled = null)}>
				Weitere Artikel
			</button>
		</section>
	{:else}
		<nav class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Welche Liste?">
			{#each data.lists as l (l.id)}
				<a
					href="?list={l.id}"
					class="flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold {l.id ===
					data.list.id
						? 'border-accent bg-accent text-on-accent'
						: 'border-line bg-surface text-muted'}"
					aria-current={l.id === data.list.id ? 'page' : undefined}
				>
					<span aria-hidden="true">{l.icon}</span>{l.name}
				</a>
			{/each}
		</nav>

		{#if data.items.length === 0}
			<p class="card text-muted">Auf „{data.list.name}“ steht gerade nichts.</p>
		{:else if data.matches}
			{#await data.matches}
				<p class="card text-muted" role="status">Suche passende Produkte bei Picnic …</p>
			{:then result}
				{#if result.error}
					<p class="alert-error" role="alert">{result.error}</p>
				{:else}
					<form
						method="POST"
						action="?/fill"
						class="space-y-3"
						{@attach enhanced(submit((r) => (filled = r?.filled as typeof filled)))}
					>
						<input type="hidden" name="listId" value={data.list.id} />
						<ul class="divide-y divide-line rounded-card border border-line bg-surface">
							{#each data.items as item (item.id)}
								{@render row(
									item,
									result.rows.find((r) => r.itemId === item.id)
								)}
							{/each}
						</ul>
						<label class="flex min-h-11 items-center gap-3">
							<input type="checkbox" name="checkOff" checked class="size-5" />
							Übertragene Artikel auf der Liste abhaken
						</label>
						<button class="btn-primary w-full" disabled={busy}>
							{busy ? 'Lege in den Warenkorb …' : 'In den Picnic-Warenkorb'}
						</button>
					</form>
				{/if}
			{/await}
		{/if}
	{/if}

	<details class="card">
		<summary class="cursor-pointer font-semibold">
			Verbunden{data.status.customerName ? ` als ${data.status.customerName}` : ''}
		</summary>
		<p class="mt-2 text-sm text-muted">{data.status.email} · Picnic {data.status.country}</p>
		<form method="POST" action="?/disconnect" class="mt-3" {@attach enhanced(submit())}>
			<button class="btn-danger">Picnic trennen</button>
		</form>
	</details>
{/if}

{#snippet row(
	item: { id: string; name: string; quantity: string | null; wishBy: string | null },
	match:
		| {
				chosen: string | null;
				options: {
					id: string;
					name: string;
					unitQuantity: string | null;
					priceCents: number | null;
				}[];
				searchedAs: string[];
				error: string | null;
		  }
		| undefined
)}
	<li class="space-y-2 px-4 py-3" data-testid="picnic-row">
		<div class="flex items-baseline justify-between gap-2">
			<span class="font-semibold">{item.name}</span>
			{#if item.quantity}<span class="text-sm text-muted">{item.quantity}</span>{/if}
		</div>
		{#if item.wishBy}
			<label class="flex min-h-11 items-center gap-2 text-sm text-accent" data-testid="picnic-wish">
				<input type="checkbox" class="size-5" name="wish:{item.id}" />
				Wunsch von {item.wishBy} – mitbestellen
			</label>
		{/if}
		{#if match?.searchedAs.length}
			<p class="text-sm text-muted" data-testid="picnic-searched-as">
				Gesucht auch als: {match.searchedAs.join(', ')}
			</p>
		{/if}
		{#if match?.error}<p class="text-sm text-warn">{match.error}</p>{/if}
		<div class="flex gap-2">
			<select class="input grow" name="pick:{item.id}" aria-label="Picnic-Produkt für {item.name}">
				{#each match?.options ?? [] as o (o.id)}
					<option value={o.id} selected={o.id === match?.chosen}>
						{o.name}{o.unitQuantity ? ` · ${o.unitQuantity}` : ''}{o.priceCents !== null
							? ` · ${formatCents(o.priceCents)}`
							: ''}
					</option>
				{/each}
				<option value="" selected={!match?.chosen}>– nicht bei Picnic –</option>
			</select>
			<input
				class="input w-20"
				type="number"
				min="1"
				max="20"
				name="count:{item.id}"
				value={picnicCount(item.quantity)}
				aria-label="Anzahl {item.name}"
			/>
		</div>
	</li>
{/snippet}
