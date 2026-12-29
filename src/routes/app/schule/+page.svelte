<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { NOTE_MAX, SCHOOL_TEXT_MAX, parseCosts } from '#lib/prep.js';
	import { euroText } from '#lib/money.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = false): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};
	const FIELDS = [
		{
			key: 'teachers',
			label: 'Lehrkräfte',
			hint: 'Eine Zeile je Person, z. B. „Frau Klein – Klassenlehrerin – klein@schule.de“',
			rows: 3
		},
		{
			key: 'parentReps',
			label: 'Elternvertreter',
			hint: 'Name und Telefon oder Mail',
			rows: 2
		},
		{
			key: 'rules',
			label: 'Regeln der Klasse',
			hint: 'z. B. „Handy bleibt zu Hause“, „Freitags Obsttag“',
			rows: 3
		},
		{
			key: 'costs',
			label: 'Kosten',
			hint: 'Eine Zeile je Posten mit Betrag, z. B. „Klassenkasse 20 €“',
			rows: 3
		}
	] as const;
	let costs = $state<Record<string, string>>({});
	const total = (id: string, initial: string) => parseCosts(costs[id] ?? initial).totalCents;
</script>

<svelte:head><title>Schulakte {data.year} · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Schulakte {data.year}</h1>
<p class="text-sm text-muted">
	Alles zum Schuljahr an einem Ort – nur für euch Eltern. Notizen gehen auch per Sprache am Tablet:
	„Notiz für Linas Schulakte: Klassenfahrt im Mai nach Hamburg“. Fragen für den Elternabend sammelt
	ihr direkt am Termin im Kalender.
</p>
<nav class="flex flex-wrap gap-2 text-sm" aria-label="Schuljahr">
	<a class="btn-secondary" href="?jahr={data.previous}">← {data.previous}</a>
	{#if data.next}<a class="btn-secondary" href="?jahr={data.next}">{data.next} →</a>{/if}
</nav>

{#if data.kids.length === 0}
	<p class="card text-muted">
		Noch keine Kinder angelegt. <a class="text-accent underline" href="/app/members">Familie</a>
	</p>
{/if}

{#each data.kids as kid (kid.id)}
	<section
		class="space-y-4 card"
		aria-labelledby="kid-{kid.id}"
		data-testid="school-{kid.displayName}"
	>
		<h2 id="kid-{kid.id}" class="text-lg font-bold">{kid.displayName}</h2>
		{#if at === kid.id && form}
			<FormError {form} />
			{#if 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
		{/if}

		<form method="POST" action="?/note" class="space-y-2" {@attach enhanced(from(kid.id, true))}>
			<input type="hidden" name="memberId" value={kid.id} />
			<label class="label" for="note-{kid.id}">Neue Notiz (z. B. nach dem Elternabend)</label>
			<div class="flex flex-wrap gap-2">
				<input
					id="note-{kid.id}"
					name="text"
					class="input min-w-0 flex-1"
					maxlength={NOTE_MAX}
					required
				/>
				<button class="btn-primary">Notieren</button>
			</div>
		</form>

		<form method="POST" action="?/save" class="space-y-3" {@attach enhanced(from(kid.id))}>
			<input type="hidden" name="memberId" value={kid.id} />
			<input type="hidden" name="year" value={data.year} />
			<div>
				<label class="label" for="class-{kid.id}">Klasse</label>
				<input
					id="class-{kid.id}"
					name="className"
					class="input w-32"
					maxlength="20"
					value={kid.file?.className ?? ''}
				/>
			</div>
			{#each FIELDS as f (f.key)}
				<div>
					<label class="label" for="{f.key}-{kid.id}">{f.label}</label>
					<textarea
						id="{f.key}-{kid.id}"
						name={f.key}
						class="input"
						rows={f.rows}
						maxlength={SCHOOL_TEXT_MAX}
						aria-describedby="{f.key}-{kid.id}-hint"
						value={kid.file?.[f.key] ?? ''}
						oninput={f.key === 'costs' ? (e) => (costs[kid.id] = e.currentTarget.value) : undefined}
					></textarea>
					<p id="{f.key}-{kid.id}-hint" class="text-xs text-muted">{f.hint}</p>
					{#if f.key === 'costs' && total(kid.id, kid.file?.costs ?? '')}
						<p class="text-sm font-semibold" data-testid="school-costs">
							Zusammen: {euroText(total(kid.id, kid.file?.costs ?? ''))}
						</p>
					{/if}
				</div>
			{/each}
			<div>
				<label class="label" for="notes-{kid.id}">Notizen</label>
				<textarea
					id="notes-{kid.id}"
					name="notes"
					class="input"
					rows="5"
					maxlength={SCHOOL_TEXT_MAX}
					value={kid.file?.notes ?? ''}></textarea>
			</div>
			<button class="btn-primary">Speichern</button>
		</form>
	</section>
{/each}
