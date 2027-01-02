<script lang="ts">
	import type { PageProps } from './$types';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { LEARN_KINDS } from '#lib/learn.js';

	let { data, form }: PageProps = $props();
	const values = $derived((form && 'values' in form ? form.values : undefined) ?? {});
	let kind = $state('grade');
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
	const avg = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
</script>

<svelte:head><title>Lernheft · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">📒 Lernheft</h1>
<p class="hint text-muted">
	Noten und Lernnotizen – nur für dich. Teilen kannst du einzelne Einträge selbst. Am Tablet und in
	KI-Antworten erscheint davon nichts.
</p>

<FormError {form} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

<section class="space-y-3 card" aria-labelledby="new-heading">
	<h2 id="new-heading" class="text-lg font-bold">Neuer Eintrag</h2>
	<form method="POST" action="?/add" class="grid gap-3 sm:grid-cols-2" {@attach enhanced()}>
		<fieldset class="sm:col-span-2">
			<legend class="label">Art</legend>
			<div class="flex gap-4">
				{#each LEARN_KINDS as k (k.value)}
					<label class="flex items-center gap-2">
						<input type="radio" name="kind" value={k.value} bind:group={kind} />
						{k.label}
					</label>
				{/each}
			</div>
		</fieldset>
		<label class="label">
			Fach
			<input class="input" name="subject" required maxlength="40" value={values.subject ?? ''} />
		</label>
		<label class="label">
			Worum ging es?
			<input class="input" name="title" required maxlength="80" value={values.title ?? ''} />
		</label>
		{#if kind === 'grade'}
			<label class="label">
				Note
				<input
					class="input"
					name="grade"
					maxlength="12"
					placeholder="z. B. 2-, 2,5 oder 13 P"
					value={values.grade ?? ''}
				/>
			</label>
		{/if}
		<label class="label">
			Datum
			<input class="input" type="date" name="day" value={values.day ?? data.today} />
		</label>
		<label class="label sm:col-span-2">
			Notiz
			<textarea class="input" name="note" rows="2" maxlength="1000" value={values.note ?? ''}
			></textarea>
		</label>
		<label class="flex items-center gap-2 sm:col-span-2">
			<input type="checkbox" name="shared" value="1" />
			Mit den Eltern teilen
		</label>
		<div class="sm:col-span-2"><button class="btn-primary">Eintragen</button></div>
	</form>
</section>

{#if data.averages.length}
	<section class="space-y-2 card" aria-labelledby="avg-heading" data-testid="learn-averages">
		<h2 id="avg-heading" class="text-lg font-bold">Schnitt je Fach</h2>
		<ul class="divide-y divide-line">
			{#each data.averages as a (a.subject + a.scale)}
				<li class="flex justify-between py-2">
					<span>{a.subject}</span>
					<span class="font-semibold tabular-nums">
						{avg(a.average)}{a.scale === 'points' ? ' P' : ''}
						<span class="text-sm font-normal text-muted">({a.count})</span>
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="space-y-2 card" aria-labelledby="mine-heading">
	<h2 id="mine-heading" class="text-lg font-bold">Meine Einträge</h2>
	{#if data.mine.length === 0}
		<p class="text-sm text-muted">Noch nichts eingetragen.</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each data.mine as e (e.id)}
				<li class="flex flex-wrap items-center gap-2 py-2" data-testid="learn-entry">
					<span class="grow">
						<span class="font-semibold">{e.subject}: {e.title}</span>
						{#if e.grade}<span class="ml-1 font-bold text-accent">{e.grade}</span>{/if}
						<span class="block text-sm text-muted">
							{de(e.day)} · {e.shared ? 'mit den Eltern geteilt' : 'nur für dich'}
						</span>
						{#if e.note}<span class="block text-sm">{e.note}</span>{/if}
					</span>
					<form method="POST" action="?/share" {@attach enhanced()}>
						<input type="hidden" name="id" value={e.id} />
						<input type="hidden" name="shared" value={e.shared ? '0' : '1'} />
						<button class="btn-ghost">{e.shared ? 'Nicht mehr teilen' : 'Teilen'}</button>
					</form>
					<form method="POST" action="?/delete" {@attach enhanced()}>
						<input type="hidden" name="id" value={e.id} />
						<button class="btn-ghost text-danger" aria-label="{e.subject}: {e.title} löschen">
							Löschen
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#if data.shared.length}
	<section class="space-y-2 card" aria-labelledby="shared-heading" data-testid="learn-shared">
		<h2 id="shared-heading" class="text-lg font-bold">Von den Kindern geteilt</h2>
		<ul class="divide-y divide-line">
			{#each data.shared as e (e.id)}
				<li class="py-2">
					<span class="font-semibold">{e.name} · {e.subject}: {e.title}</span>
					{#if e.grade}<span class="ml-1 font-bold text-accent">{e.grade}</span>{/if}
					<span class="block text-sm text-muted">{de(e.day)}</span>
					{#if e.note}<span class="block text-sm">{e.note}</span>{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
