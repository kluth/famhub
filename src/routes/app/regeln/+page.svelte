<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};

	const dayFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
	const day = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
	const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone: 'UTC' });
	const short = (d: string) => weekday.format(new Date(`${d}T00:00:00Z`));
	/** Regeln nach Thema */
	const grouped = $derived(
		data.topics
			.map((t) => ({ ...t, rules: data.active.filter((r) => r.topic === t.key) }))
			.filter((t) => t.rules.length)
	);
</script>

<svelte:head><title>Regeln · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Familienregeln</h1>
<p class="hint text-sm text-muted">
	Was bei euch gilt – das Tablet zitiert es wörtlich, für Kinder, Oma und Babysitter. Neue Regeln
	gelten, wenn beide Eltern einverstanden sind; Kinder dürfen Änderungen vorschlagen.
</p>

{#if data.proposed.length}
	<section class="space-y-3 card" aria-labelledby="proposed-heading" data-testid="rules-proposed">
		<h2 id="proposed-heading" class="text-lg font-bold">Warten auf Zustimmung</h2>
		<ul class="space-y-3">
			{#each data.proposed as r (r.id)}
				<li class="space-y-2 rounded-control bg-raised p-3" data-testid="rule-proposal">
					<p class="text-sm text-muted">
						{r.topicLabel}{#if r.who.length}
							· für {r.who.join(', ')}{/if} · von {r.author ?? 'unbekannt'}
						{#if r.waitingFor}· wartet auf {r.waitingFor}{/if}
					</p>
					<p class="font-semibold">„{r.text}“</p>
					{#each r.conflicts as c (c)}
						<p class="text-sm text-warn" data-testid="rule-conflict">
							Widerspricht vielleicht: „{c}“
						</p>
					{/each}
					<div class="flex flex-wrap gap-2">
						{#if r.canApprove}
							<form method="POST" action="?/approve" {@attach enhanced(from('proposed'))}>
								<input type="hidden" name="id" value={r.id} />
								<button class="btn-primary">👍 Passt</button>
							</form>
						{/if}
						{#if r.canDrop}
							<form method="POST" action="?/drop" {@attach enhanced(from('proposed'))}>
								<input type="hidden" name="id" value={r.id} />
								<button class="btn-ghost">{data.isParent ? 'Ablehnen' : 'Zurückziehen'}</button>
							</form>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
		{#if at === 'proposed'}{@render feedback()}{/if}
	</section>
{:else if at === 'proposed'}
	{@render feedback()}
{/if}

<section class="space-y-4 card" aria-labelledby="rules-heading" data-testid="rules-active">
	<h2 id="rules-heading" class="text-lg font-bold">Was gilt</h2>
	{#if grouped.length === 0}
		<p class="text-muted">Noch keine Regeln. Schreibt unten die erste auf.</p>
	{/if}
	{#each grouped as t (t.key)}
		<div class="space-y-2">
			<h3 class="font-semibold">{t.label}</h3>
			<ul class="space-y-2">
				{#each t.rules as r (r.id)}
					<li class="rounded-control bg-raised p-3" data-testid="rule">
						<p>„{r.text}“</p>
						<p class="text-sm text-muted">
							{#if r.who.length}für {r.who.join(', ')} ·{/if}
							{r.author ?? 'unbekannt'}{#if r.approvedBy}, bestätigt von {r.approvedBy}{/if}
							{#if r.validFrom}· {r.future ? 'gilt ab' : 'seit'} {day(r.validFrom)}{/if}
							{#if r.reviewOn}· Wiedervorlage {day(r.reviewOn)}{/if}
						</p>
						{#if data.isParent}
							<div class="mt-2 flex flex-wrap gap-2">
								{#if r.reviewDue}
									<form
										method="POST"
										action="?/reviewed"
										class="flex flex-wrap items-end gap-2"
										{@attach enhanced(from('active'))}
									>
										<input type="hidden" name="id" value={r.id} />
										<label class="text-sm">
											Nächste Wiedervorlage
											<input class="input" type="date" name="next" />
										</label>
										<button class="btn-secondary">Passt noch</button>
									</form>
								{/if}
								<form method="POST" action="?/retire" {@attach enhanced(from('active'))}>
									<input type="hidden" name="id" value={r.id} />
									<button class="btn-ghost text-sm">Gilt nicht mehr</button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/each}
	{#if at === 'active'}{@render feedback()}{/if}
</section>

<section class="space-y-4 card" aria-labelledby="add-heading">
	<h2 id="add-heading" class="text-lg font-bold">
		{data.isParent ? 'Neue Regel' : 'Regel vorschlagen'}
	</h2>
	<form method="POST" action="?/add" class="space-y-3" {@attach enhanced(from('add'))}>
		<div>
			<label class="label" for="rule-text">Regel</label>
			<textarea
				class="input"
				id="rule-text"
				name="text"
				rows="2"
				maxlength="300"
				required
				placeholder="Süßes gibt es nur nach dem Mittagessen."></textarea>
		</div>
		<div class="flex flex-wrap gap-3">
			<div>
				<label class="label" for="rule-topic">Thema</label>
				<select class="input" id="rule-topic" name="topic">
					<option value="">von selbst erkennen</option>
					{#each data.topics as t (t.key)}
						<option value={t.key}>{t.label}</option>
					{/each}
				</select>
			</div>
			{#if data.isParent}
				<div>
					<label class="label" for="rule-from">Gilt ab (optional)</label>
					<input class="input" type="date" id="rule-from" name="validFrom" />
				</div>
				<div>
					<label class="label" for="rule-review">Wiedervorlage (optional)</label>
					<input class="input" type="date" id="rule-review" name="reviewOn" />
				</div>
			{/if}
		</div>
		{#if data.children.length}
			<fieldset>
				<legend class="label">Für wen? (nichts angekreuzt: alle Kinder)</legend>
				<div class="flex flex-wrap gap-x-4 gap-y-2">
					{#each data.children as c (c.id)}
						<label class="flex min-h-11 items-center gap-2">
							<input type="checkbox" name="members" value={c.id} class="size-5 rounded" />
							{c.name}
						</label>
					{/each}
				</div>
			</fieldset>
		{/if}
		<button class="btn-primary">{data.isParent ? 'Regel speichern' : 'Vorschlagen'}</button>
	</form>
	{#if at === 'add'}{@render feedback()}{/if}
</section>

<section class="space-y-3 card" aria-labelledby="tally-heading" data-testid="rules-tally">
	<h2 id="tally-heading" class="text-lg font-bold">Strichliste dieser Woche</h2>
	<p class="hint text-sm text-muted">
		Am Tablet sagen: „Ben hatte ein Eis“ – dann steht hier ein Strich.
	</p>
	{#if data.tallies.length === 0}
		<p class="text-muted">Diese Woche noch keine Striche.</p>
	{/if}
	{#each data.tallies as child (child.name)}
		<div>
			<h3 class="font-semibold">{child.name}</h3>
			<ul class="space-y-1">
				{#each child.items as item (item.label)}
					<li class="flex flex-wrap items-center gap-2" data-testid="tally">
						<span>{item.label}: {item.entries.length}×</span>
						<span class="text-sm text-muted">
							({item.entries.map((e) => short(e.day)).join(', ')})
						</span>
						{#if data.isParent}
							<form method="POST" action="?/untally" {@attach enhanced(from('tally'))}>
								<input type="hidden" name="id" value={item.entries[item.entries.length - 1].id} />
								<button
									class="btn-ghost text-sm"
									aria-label="Letzten Strich bei {item.label} entfernen"
								>
									− 1
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/each}
	{#if at === 'tally'}{@render feedback()}{/if}
</section>

{#if data.retired.length && data.isParent}
	<details class="card">
		<summary class="cursor-pointer font-semibold">Frühere Regeln</summary>
		<ul class="mt-2 space-y-1 text-sm text-muted">
			{#each data.retired as r (r.id)}
				<li>{r.topicLabel}: „{r.text}“ ({r.author ?? 'unbekannt'})</li>
			{/each}
		</ul>
	</details>
{/if}

{#snippet feedback()}
	<FormError {form} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
