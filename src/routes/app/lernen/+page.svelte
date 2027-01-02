<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { PRACTICE_KINDS } from '#lib/drill.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let kind = $state<'words' | 'times'>('words');
	const scanned = $derived(form && 'scanned' in form ? String(form.scanned) : null);
	const typed = $derived.by(() => {
		const v = form && 'values' in form ? (form.values as Record<string, unknown>)?.words : null;
		return typeof v === 'string' ? v : '';
	});
	const ROWS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
	const confirmFirst =
		(question: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(question)) cancel();
		};
	const keep: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: false });
</script>

<svelte:head><title>Lernen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">📚 Lernen</h1>
<p class="hint text-muted">
	Lernwörter und Einmaleins-Reihen fürs Tablet. Dort sagt ihr „Frag mich das Einmaleins“, „Diktat
	üben“ oder „Lernwörter abfragen“. Was beim letzten Mal schwer war, kommt zuerst dran – mehr wird
	nicht gespeichert.
</p>
<p>
	<a class="text-accent underline" href="/app/hausaufgaben">
		📝 Hausaufgaben & Klassenarbeiten mit Lernplan
	</a>
</p>

<FormError {form} fields={['words']} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
{#if form && 'count' in form}
	<p class="alert-success" role="status">
		{form.count} Wörter vom Foto gelesen – bitte prüfen und dann speichern.
	</p>
{/if}

{#if !data.kids.length}
	<p class="card text-muted">Legt zuerst ein Kind in der Familie an.</p>
{:else}
	{#if data.sets.length}
		<section class="card p-0" aria-labelledby="sets-heading">
			<h2 id="sets-heading" class="px-4 pt-4 text-lg font-bold">Listen</h2>
			<ul class="mt-2 divide-y divide-line">
				{#each data.sets as s (s.id)}
					<li class="space-y-2 px-4 py-3" data-testid="drill-set">
						<div class="flex items-start gap-3">
							<span class="text-2xl" aria-hidden="true">{s.kind === 'times' ? '🧮' : '✏️'}</span>
							<div class="min-w-0 grow">
								<p class="font-semibold">{s.title}</p>
								<p class="text-sm text-muted">
									{s.name} · {PRACTICE_KINDS[s.kind as 'words' | 'times']} ·
									{s.kind === 'times' ? `Reihen ${s.rows.join(', ')}` : `${s.words.length} Wörter`}
								</p>
								{#if s.tricky.length}
									<p class="text-sm" data-testid="drill-tricky">
										Kommt zuerst dran: {s.tricky.slice(0, 6).join(', ')}
									</p>
								{/if}
							</div>
							<form
								method="POST"
								action="?/remove"
								{@attach enhanced(confirmFirst(`„${s.title}“ löschen?`))}
							>
								<input type="hidden" name="id" value={s.id} />
								<button class="btn-ghost min-w-11 px-0 text-danger" aria-label="{s.title} löschen">
									<Trash2 class="size-5" aria-hidden="true" />
								</button>
							</form>
						</div>
						{#if s.kind === 'words'}
							<details>
								<summary class="cursor-pointer text-sm text-accent">Wörter ändern</summary>
								<form method="POST" action="?/save" class="mt-2 space-y-2" {@attach enhanced(keep)}>
									<input type="hidden" name="id" value={s.id} />
									<input type="hidden" name="kind" value="words" />
									<input type="hidden" name="memberId" value={s.memberId} />
									<input type="hidden" name="title" value={s.title} />
									<label class="label" for="w-{s.id}">Wörter von „{s.title}“</label>
									<textarea
										class="input"
										id="w-{s.id}"
										name="words"
										rows="4"
										value={s.words.join('\n')}></textarea>
									<button class="btn-secondary">Wörter speichern</button>
								</form>
							</details>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section class="space-y-3 card" aria-labelledby="new-heading">
		<h2 id="new-heading" class="text-lg font-bold">Neue Liste</h2>
		<form method="POST" action="?/save" class="space-y-3" {@attach enhanced()}>
			<fieldset class="flex flex-wrap gap-4">
				<legend class="label">Was üben?</legend>
				<label class="flex min-h-11 items-center gap-2">
					<input type="radio" name="kind" value="words" bind:group={kind} class="size-5" /> ✏️ Lernwörter
					/ Diktat
				</label>
				<label class="flex min-h-11 items-center gap-2">
					<input type="radio" name="kind" value="times" bind:group={kind} class="size-5" /> 🧮 Einmaleins
				</label>
			</fieldset>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="memberId">Für</label>
					<select class="input" id="memberId" name="memberId">
						{#each data.kids as k (k.id)}<option value={k.id}>{k.name}</option>{/each}
					</select>
				</div>
				<div>
					<label class="label" for="title">Name (optional)</label>
					<input
						class="input"
						id="title"
						name="title"
						maxlength="60"
						placeholder={kind === 'times' ? 'z. B. Einmaleins 7er' : 'z. B. Lernwörter Woche 12'}
					/>
				</div>
			</div>
			{#if kind === 'words'}
				<div>
					<label class="label" for="words">Wörter (eins pro Zeile oder mit Komma)</label>
					<textarea
						class="input"
						id="words"
						name="words"
						rows="5"
						placeholder="Fahrrad&#10;Straße&#10;fröhlich"
						value={scanned ?? typed}
						aria-invalid={form?.field === 'words' || undefined}
						aria-describedby={form?.field === 'words' ? 'words-fehler' : undefined}></textarea>
					<FieldError {form} name="words" />
				</div>
			{:else}
				<fieldset class="flex flex-wrap gap-2">
					<legend class="label">Reihen</legend>
					{#each ROWS as r (r)}
						<label
							class="flex min-h-11 min-w-14 items-center justify-center gap-1 rounded-lg border border-line px-2"
						>
							<input type="checkbox" name="rows" value={r} class="size-5" />
							{r}er
						</label>
					{/each}
				</fieldset>
			{/if}
			<button class="btn-primary">Liste speichern</button>
		</form>
		{#if kind === 'words'}
			<form
				method="POST"
				action="?/scan"
				enctype="multipart/form-data"
				class="flex flex-wrap items-center gap-3 border-t border-line pt-3"
				{@attach enhanced(keep)}
			>
				<label class="btn-secondary inline-flex cursor-pointer items-center gap-2">
					📷 Liste abfotografieren
					<input
						type="file"
						name="photo"
						accept="image/*"
						capture="environment"
						class="sr-only"
						data-testid="wordlist-photo"
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					/>
				</label>
				<span class="text-sm text-muted">
					Mit KI-Schlüssel liest FamHub die Wörter vom Blatt ab.
				</span>
			</form>
		{/if}
	</section>
{/if}
