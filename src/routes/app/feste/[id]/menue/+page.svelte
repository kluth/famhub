<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { ALLERGEN_NAMES, COURSE_NAMES } from '#lib/feast.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	type CourseFields = {
		course: string;
		dish: string;
		contains: string[];
		readyAt: string | null;
		cookMinutes: number | null;
		ovenMinutes: number | null;
		ovenTemp: number | null;
	};
	const empty: CourseFields = {
		course: 'Hauptgang',
		dish: '',
		contains: [],
		readyAt: null,
		cookMinutes: null,
		ovenMinutes: null,
		ovenTemp: null
	};
</script>

<svelte:head><title>Festmenü · {data.party.title} · FamHub</title></svelte:head>

<BackLink href="/app/feste/{data.party.id}" label={data.party.title} />
<h1 class="text-2xl font-bold">🍽️ Festmenü</h1>
<p class="text-muted">
	{data.party.label} · {data.eaters} Esser (Familie und Gäste, die nicht abgesagt haben)
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

{#snippet fields(c: CourseFields, p: string)}
	<div class="grid gap-3 sm:grid-cols-2">
		<div>
			<label class="label" for="{p}-course">Gang</label>
			<select class="input" id="{p}-course" name="course" value={c.course}>
				{#each COURSE_NAMES as n (n)}
					<option value={n}>{n}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="{p}-dish">Gericht</label>
			<input class="input" id="{p}-dish" name="dish" required maxlength="80" value={c.dish} />
		</div>
	</div>
	<fieldset>
		<legend class="label">Enthält außerdem</legend>
		<div class="flex flex-wrap gap-x-4 gap-y-1">
			{#each ALLERGEN_NAMES as a (a)}
				<label class="flex items-center gap-1 text-sm">
					<input type="checkbox" name="contains" value={a} checked={c.contains.includes(a)} />
					{a}
				</label>
			{/each}
		</div>
	</fieldset>
	<div class="grid gap-3 sm:grid-cols-4">
		<div>
			<label class="label" for="{p}-ready">Servieren um</label>
			<input class="input" id="{p}-ready" name="readyAt" type="time" value={c.readyAt ?? ''} />
		</div>
		<div>
			<label class="label" for="{p}-cook">Dauer gesamt (Min.)</label>
			<input
				class="input"
				id="{p}-cook"
				name="cookMinutes"
				type="number"
				min="0"
				max="4320"
				value={c.cookMinutes ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="{p}-oven">davon im Ofen (Min.)</label>
			<input
				class="input"
				id="{p}-oven"
				name="ovenMinutes"
				type="number"
				min="0"
				max="720"
				value={c.ovenMinutes ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="{p}-temp">Ofen °C</label>
			<input
				class="input"
				id="{p}-temp"
				name="ovenTemp"
				type="number"
				min="0"
				max="300"
				value={c.ovenTemp ?? ''}
			/>
		</div>
	</div>
{/snippet}

<section class="space-y-3 card" aria-labelledby="menu-h" data-testid="feast-menu">
	<h2 id="menu-h" class="text-lg font-bold">Gänge</h2>
	{#if data.allergic.length}
		<p class="text-sm text-muted" data-testid="feast-allergic">
			Allergien am Tisch: {data.allergic.join(' · ')}
		</p>
	{/if}
	{#if data.courses.length}
		<ul class="space-y-2">
			{#each data.courses as c (c.id)}
				<li class="rounded-lg border border-line p-3" data-testid="feast-course">
					<p>
						<span class="eyebrow text-subtle">{c.course}</span><br />
						<strong>{c.dish}</strong>
						{#if c.allergens.length}
							<span class="text-sm text-muted">· enthält {c.allergens.join(', ')}</span>
						{/if}
					</p>
					{#if c.warnings.length}
						<p class="text-sm font-semibold text-danger" data-testid="feast-warning">
							⚠️ Nicht für {c.warnings.join(' · ')}
						</p>
					{/if}
					<details class="mt-2">
						<summary class="cursor-pointer text-sm font-semibold text-accent">Bearbeiten</summary>
						<form method="POST" action="?/courseSave" class="mt-2 space-y-3" {@attach enhanced()}>
							<input type="hidden" name="id" value={c.id} />
							{@render fields(c, `c-${c.id}`)}
							<button class="btn-primary">Speichern</button>
						</form>
						<form method="POST" action="?/courseRemove" class="mt-2" {@attach enhanced()}>
							<input type="hidden" name="id" value={c.id} />
							<button class="btn-secondary">Gang entfernen</button>
						</form>
					</details>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">
			Noch keine Gänge. Vorspeise, Hauptgang, Dessert – oder Kaffee & Kuchen.
		</p>
	{/if}
	<div class="border-t border-line pt-3" data-testid="feast-course-new">
		<h3 class="font-semibold">Gang hinzufügen</h3>
		<form method="POST" action="?/course" class="mt-2 space-y-3" {@attach enhanced()}>
			{@render fields(empty, 'new')}
			<button class="btn-primary" data-testid="feast-course-add">Gang hinzufügen</button>
		</form>
	</div>
</section>

<section class="space-y-2 card" aria-labelledby="plan-h" data-testid="feast-plan">
	<h2 id="plan-h" class="text-lg font-bold">⏱️ Garplan rückwärts</h2>
	{#if data.plan.steps.length}
		<ol class="space-y-1">
			{#each data.plan.steps as s, i (i)}
				<li><span class="font-mono text-muted">{s.label}</span> {s.text}</li>
			{/each}
		</ol>
		{#each data.plan.clashes as k, i (i)}
			<p class="text-sm font-semibold text-danger" data-testid="feast-clash">
				🔥 Ofen doppelt belegt {k.from}–{k.to}: {k.a} und {k.b} brauchen verschiedene Temperaturen.
			</p>
		{/each}
	{:else}
		<p class="text-muted">
			Trag bei den Gängen „Servieren um“ und die Dauer ein – FamHub rechnet aus, wann was anfangen
			und in den Ofen muss, auch am Vortag.
		</p>
	{/if}
</section>

<section class="space-y-3 card" aria-labelledby="pre-h" data-testid="feast-orders">
	<h2 id="pre-h" class="text-lg font-bold">🥩 Vorbestellungen</h2>
	{#if data.orders.length}
		<ul class="space-y-2">
			{#each data.orders as o (o.id)}
				<li class="rounded-lg border border-line p-3" data-testid="pre-order">
					<p><strong>{o.shop}</strong>: {o.items}</p>
					<p class="text-sm text-muted">
						{#if o.orderLabel}Bestellen bis {o.orderLabel}{/if}{#if o.pickupLabel}{o.orderLabel
								? ' · '
								: ''}Abholen {o.pickupLabel}{o.pickupFrom
								? ` ${o.pickupFrom}${o.pickupTo ? `–${o.pickupTo}` : ''}`
								: ''}{o.pickupName ? ` (${o.pickupName})` : ''}{/if}
					</p>
					{#if o.pickedUpAt}
						<p class="text-sm text-success">✓ abgeholt</p>
					{:else if o.orderedAt}
						<p class="text-sm text-success">✓ bestellt</p>
					{:else if o.orderLate}
						<p class="text-sm font-semibold text-danger">Bestellfrist ist vorbei!</p>
					{/if}
					<div class="mt-2 flex flex-wrap gap-2">
						{#if !o.orderedAt}
							<form method="POST" action="?/ordered" {@attach enhanced()}>
								<input type="hidden" name="id" value={o.id} />
								<button class="btn-secondary">Bestellt</button>
							</form>
						{/if}
						{#if !o.pickedUpAt}
							<form method="POST" action="?/picked" {@attach enhanced()}>
								<input type="hidden" name="id" value={o.id} />
								<button class="btn-secondary">Abgeholt</button>
							</form>
						{/if}
						<form method="POST" action="?/orderRemove" {@attach enhanced()}>
							<input type="hidden" name="id" value={o.id} />
							<button class="btn-secondary">Entfernen</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="border-t border-line pt-3">
		<h3 class="font-semibold">Vorbestellung eintragen</h3>
		<form method="POST" action="?/order" class="mt-2 space-y-3" {@attach enhanced()}>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="o-shop">Wo</label>
					<input
						class="input"
						id="o-shop"
						name="shop"
						required
						maxlength="60"
						placeholder="Metzger Kraus"
					/>
				</div>
				<div>
					<label class="label" for="o-items">Was</label>
					<input
						class="input"
						id="o-items"
						name="items"
						required
						maxlength="200"
						placeholder="2 kg Rinderbraten"
					/>
				</div>
			</div>
			<div class="grid gap-3 sm:grid-cols-4">
				<div>
					<label class="label" for="o-by">Bestellen bis</label>
					<input class="input" id="o-by" name="orderBy" type="date" />
				</div>
				<div>
					<label class="label" for="o-day">Abholen am</label>
					<input class="input" id="o-day" name="pickupDay" type="date" />
				</div>
				<div>
					<label class="label" for="o-from">ab</label>
					<input class="input" id="o-from" name="pickupFrom" type="time" />
				</div>
				<div>
					<label class="label" for="o-to">bis</label>
					<input class="input" id="o-to" name="pickupTo" type="time" />
				</div>
			</div>
			<div>
				<label class="label" for="o-who">Wer holt ab</label>
				<select class="input" id="o-who" name="pickupMemberId">
					<option value="">noch offen</option>
					{#each data.adults as a (a.id)}
						<option value={a.id}>{a.name}</option>
					{/each}
				</select>
			</div>
			<button class="btn-primary" data-testid="pre-order-add">Vorbestellung eintragen</button>
		</form>
	</div>
</section>
