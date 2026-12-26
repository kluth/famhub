<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Truck from '@lucide/svelte/icons/truck';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import { PICNIC_COUNTRIES, deliveryText, picnicCount } from '#lib/picnic.js';
	import { formatCents } from '#lib/shopping/offers.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let error = $state<string | null>(null);
	let busy = $state(false);
	let filled = $state<{
		added: string[];
		failed: string[];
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
		<p class="text-sm text-muted">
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
	item: { id: string; name: string; quantity: string | null },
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
