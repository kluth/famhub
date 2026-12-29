<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { TAX_CATEGORIES } from '#lib/tax-folder.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const money = (c: number) =>
		(c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
	const de = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
	const label = (k: string) => TAX_CATEGORIES.find((c) => c.key === k)?.label ?? k;
	const kb = (b: number) =>
		b > 1_000_000 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} kB`;
</script>

<svelte:head><title>Steuer-Mappe {data.year} · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🧾 Steuer-Mappe {data.year}</h1>
<p class="text-muted">
	Nur für Eltern. Alles fürs Steuerjahr {data.year} an einem Ort – abzugeben ohne Steuerberater bis
	<strong>{de(data.deadline)}</strong>. Mit dem ersten Beleg kommt die Frist in den Fristenwächter.
</p>

<nav class="flex gap-2" aria-label="Steuerjahr">
	<a class="btn-secondary" href="?jahr={data.year - 1}">← {data.year - 1}</a>
	<a class="btn-secondary" href="?jahr={data.year + 1}">{data.year + 1} →</a>
</nav>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="space-y-2 card" aria-labelledby="miss-h" data-testid="tax-missing">
	<h2 id="miss-h" class="text-lg font-bold">Fehlt noch</h2>
	{#if data.missing.length}
		<ul class="space-y-1">
			{#each data.missing as k (k)}
				<li class="flex flex-wrap items-center gap-2">
					<span class="flex-1">⬜ {label(k)}</span>
					<form method="POST" action="?jahr={data.year}&/skip" {@attach enhanced()}>
						<input type="hidden" name="year" value={data.year} />
						<input type="hidden" name="category" value={k} />
						<button class="btn-secondary" aria-label="Brauchen wir nicht: {label(k)}">
							Brauchen wir nicht
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p>✅ Alles beisammen.</p>
	{/if}
	{#if data.childcareCents}
		<p class="text-sm">
			👶 Babysitter laut <a class="underline" href="/app/babysitter-stunden">Stundenkonto</a>
			bezahlt: {money(data.childcareCents)} – Quittungen dort ausdrucken.
		</p>
	{/if}
	{#if data.skipped.length}
		<div class="text-sm text-muted">
			Nicht gebraucht:
			{#each data.skipped as k, i (k)}
				<form method="POST" action="?jahr={data.year}&/skip" class="inline" {@attach enhanced()}>
					<input type="hidden" name="year" value={data.year} />
					<input type="hidden" name="category" value={k} />
					<button class="underline" aria-label="Doch brauchen: {label(k)}">{label(k)}</button>{i <
					data.skipped.length - 1
						? ', '
						: ''}
				</form>
			{/each}
		</div>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="add-h">
	<h2 id="add-h" class="text-lg font-bold">Beleg ablegen</h2>
	<form
		method="POST"
		action="?jahr={data.year}&/add"
		enctype="multipart/form-data"
		class="grid gap-3 sm:grid-cols-3"
		{@attach enhanced()}
	>
		<input type="hidden" name="year" value={data.year} />
		<div>
			<label class="label" for="tx-cat">Kategorie</label>
			<select class="input" id="tx-cat" name="category" required>
				{#each TAX_CATEGORIES as c (c.key)}
					<option value={c.key}>{c.label}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="tx-title">Bezeichnung</label>
			<input
				class="input"
				id="tx-title"
				name="title"
				maxlength="80"
				placeholder="z. B. Kita-Rechnung"
			/>
		</div>
		<div>
			<label class="label" for="tx-file">Datei (PDF oder Foto)</label>
			<input
				class="input"
				id="tx-file"
				name="file"
				type="file"
				required
				accept="application/pdf,image/jpeg,image/png,image/webp"
			/>
		</div>
		<div class="sm:col-span-3">
			<button class="btn-primary" data-testid="tax-add">Ablegen</button>
		</div>
	</form>
	<ul class="text-sm text-muted">
		{#each TAX_CATEGORIES as c (c.key)}
			<li><strong>{c.label}:</strong> {c.hint}</li>
		{/each}
	</ul>
</section>

{#if data.docs.length}
	<section class="space-y-2 card" aria-labelledby="docs-h">
		<h2 id="docs-h" class="text-lg font-bold">In der Mappe ({data.docs.length})</h2>
		<ul class="divide-y divide-line">
			{#each data.docs as d (d.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="tax-doc">
					<span class="flex-1">
						<span class="text-muted">{label(d.category)} ·</span>
						<a class="underline" href="/app/steuer/beleg/{d.id}" target="_blank" rel="noopener">
							{d.title}
						</a>
						<span class="text-muted">· {kb(d.size)}</span>
					</span>
					<form method="POST" action="?jahr={data.year}&/remove" {@attach enhanced()}>
						<input type="hidden" name="id" value={d.id} />
						<button class="btn-secondary" aria-label="Entfernen: {d.title}">✕</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}
