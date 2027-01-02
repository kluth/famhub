<script lang="ts">
	import { enhanced } from '#lib/forms.js';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { PROPOSAL_LABELS, shortDate, type LetterProposal } from '#lib/letters.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ICONS = {
		event: '📅',
		pack: '🎒',
		deadline: '✍️',
		special: '🏫',
		bill: '🧾',
		buy: '🛒',
		choice: '🗳️',
		moved: '🔁',
		money: '💶'
	} as const;
	const applied = $derived(data.scan.done || (!!form && 'saved' in form));

	/** Abgewählte Vorschläge: Felder ruhen und werden nicht geprüft */
	// Zur Auswahl: nur das erste passende Zeitfenster je Thema ist vorgewählt
	function initialSkips(): Record<string, boolean> {
		const out: Record<string, boolean> = {};
		const picked: Record<string, boolean> = {};
		for (const p of data.scan.proposals) {
			if (p.kind !== 'choice') continue;
			if (!picked[p.title] && !p.conflict) picked[p.title] = true;
			else out[p.id] = true;
		}
		return out;
	}
	let skipped = $state<Record<string, boolean>>(initialSkips());
	const chosen = $derived(data.scan.proposals.filter((p) => !skipped[p.id]).length);
</script>

<svelte:head><title>{data.scan.title} · Elternbrief · FamHub</title></svelte:head>

<BackLink href="/app/letters" label="Elternbriefe" />
<h1 class="text-2xl font-bold break-words">{data.scan.title}</h1>
{#if data.scan.sensitive}
	<p class="alert-warn text-sm" data-testid="letter-sensitive">
		🔒 Vertraulich – Termine daraus sehen die Kinder nicht, auch nicht am Tablet.
	</p>
{/if}
{#if data.scan.summary}
	<p class="card" data-testid="letter-summary">{data.scan.summary}</p>
{/if}

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status" data-testid="letter-applied">{form.saved}</p>
{/if}

{#if data.scan.proposals.length === 0}
	<div class="space-y-3 card">
		<p class="font-semibold">Nichts zum Übernehmen gefunden.</p>
		<p class="hint text-sm text-muted">
			Claude hat keinen Termin, kein Mitbringsel und keine Frist mit Datum erkannt. Ist das Foto
			unscharf oder abgeschnitten, hilft ein neues.
		</p>
		<a class="btn-secondary" href="/app/letters">Neues Foto</a>
	</div>
{:else if applied}
	<p class="text-sm text-muted">
		Schon übernommen. Termine stehen im <a class="font-semibold text-accent" href="/app/calendar">
			Kalender
		</a>, Mitbringsel unter <a class="font-semibold text-accent" href="/app/morning">Morgen</a>,
		Fristen unter <a class="font-semibold text-accent" href="/app/deadlines">Fristen</a>, Sondertage
		unter <a class="font-semibold text-accent" href="/app/escort">Bringen &amp; Abholen</a>.
	</p>
{:else}
	<form
		method="POST"
		action="?/apply"
		class="space-y-3"
		{@attach enhanced(({ submitter, cancel }) => {
			const discard = submitter?.getAttribute('formaction') === '?/remove';
			if (discard && !confirm('Brief verwerfen? Nichts wird übernommen.')) cancel();
		})}
	>
		<p class="text-sm text-muted">
			{data.scan.proposals.length === 1
				? 'Ein Vorschlag'
				: `${data.scan.proposals.length} Vorschläge`}. Prüfen, bei Bedarf ändern, dann übernehmen.
			Was nicht passt, abwählen.
		</p>
		{#each data.scan.proposals as p (p.id)}
			{@render proposal(p)}
		{/each}
		<div class="flex flex-wrap items-center gap-2">
			<button class="btn-primary grow sm:grow-0" data-testid="letter-apply" disabled={!chosen}>
				Angehakte übernehmen{chosen ? ` (${chosen})` : ''}
			</button>
			<button class="btn-ghost text-danger" formaction="?/remove" formnovalidate>Verwerfen</button>
		</div>
	</form>
{/if}

{#snippet proposal(p: LetterProposal)}
	<fieldset
		class="space-y-3 card {skipped[p.id] ? 'border-dashed bg-raised' : ''}"
		data-testid="letter-proposal"
	>
		<legend class="sr-only">{PROPOSAL_LABELS[p.kind]}: {p.title}</legend>
		<label class="flex min-h-11 cursor-pointer items-center gap-3">
			<input
				type="checkbox"
				name="use-{p.id}"
				class="size-5 accent-accent"
				checked={!skipped[p.id]}
				onchange={(e) => (skipped[p.id] = !e.currentTarget.checked)}
			/>
			<span class="text-2xl" aria-hidden="true">{ICONS[p.kind]}</span>
			<span class="eyebrow">{PROPOSAL_LABELS[p.kind]}</span>
			<span class="ml-auto text-sm text-muted">
				{skipped[p.id] ? 'nicht übernehmen' : 'übernehmen'}
			</span>
		</label>
		<div>
			<label class="label" for="title-{p.id}">
				{p.kind === 'pack'
					? 'Was mitbringen?'
					: p.kind === 'money'
						? 'Wofür?'
						: p.kind === 'buy'
							? 'Was kaufen?'
							: p.kind === 'deadline'
								? 'Was erledigen?'
								: p.kind === 'bill'
									? 'An wen?'
									: 'Titel'}
			</label>
			<input
				class="input"
				id="title-{p.id}"
				name="title-{p.id}"
				value={p.title}
				maxlength="80"
				required
				disabled={skipped[p.id]}
			/>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="date-{p.id}">
					{p.kind === 'deadline' || p.kind === 'buy'
						? 'Bis'
						: p.kind === 'bill'
							? 'Fällig am'
							: p.kind === 'pack' || p.kind === 'money'
								? 'Mitgeben am'
								: p.kind === 'moved'
									? 'Neuer Tag'
									: 'Datum'}
				</label>
				<input
					class="input"
					id="date-{p.id}"
					name="date-{p.id}"
					type="date"
					min={data.today}
					value={p.date}
					required
					disabled={skipped[p.id]}
				/>
			</div>
			{#if p.kind === 'bill' || p.kind === 'money'}
				<div>
					<label class="label" for="amount-{p.id}">Betrag in Euro</label>
					<input
						class="input"
						id="amount-{p.id}"
						name="amount-{p.id}"
						inputmode="decimal"
						value={(p.amountCents / 100).toFixed(2).replace('.', ',')}
						required
						disabled={skipped[p.id]}
					/>
				</div>
			{:else if p.kind === 'buy'}
				<div>
					<label class="label" for="list-{p.id}">Auf welche Liste?</label>
					<select class="input" id="list-{p.id}" name="list-{p.id}" disabled={skipped[p.id]}>
						{#each data.lists as l (l.id)}
							<option value={l.id}>{l.icon} {l.name}</option>
						{/each}
					</select>
				</div>
			{:else}
				<div>
					<label class="label" for="member-{p.id}">Für wen?</label>
					<select class="input" id="member-{p.id}" name="member-{p.id}" disabled={skipped[p.id]}>
						<option value="">{p.kind === 'deadline' ? 'Eltern' : 'Alle'}</option>
						{#each data.people as m (m.id)}
							<option value={m.id} selected={m.id === p.memberId}>{m.displayName}</option>
						{/each}
					</select>
				</div>
			{/if}
			{#if p.kind === 'special'}
				<div>
					<label class="label" for="end-{p.id}">Abholen um (leer: ganz geschlossen)</label>
					<input
						class="input"
						id="end-{p.id}"
						name="end-{p.id}"
						type="time"
						value={p.end ?? ''}
						disabled={skipped[p.id]}
					/>
				</div>
			{/if}
			{#if p.kind === 'choice'}
				<p
					class="text-sm sm:col-span-2 {p.conflict ? 'alert-warn' : 'alert-success'}"
					data-testid="choice-fit"
				>
					{p.conflict ? `⚠️ ${p.conflict}` : '✓ Passt – nichts im Kalender, Eltern frei'}
				</p>
			{/if}
			{#if p.kind === 'money'}
				<div>
					<label class="label" for="member-{p.id}">Für wen?</label>
					<select class="input" id="member-{p.id}" name="member-{p.id}" disabled={skipped[p.id]}>
						<option value="">Alle Kinder</option>
						{#each data.people as m (m.id)}
							<option value={m.id} selected={m.id === p.memberId}>{m.displayName}</option>
						{/each}
					</select>
				</div>
				<p class="hint text-sm text-muted sm:col-span-2">
					Kommt auf die Mitbringliste – am Vorabend erinnert FamHub daran, passend.
				</p>
			{/if}
			{#if p.kind === 'moved'}
				{#if p.existing}
					<label
						class="flex min-h-11 cursor-pointer items-center gap-3 text-sm sm:col-span-2"
						data-testid="moved-replace"
					>
						<input
							type="checkbox"
							name="replace-{p.id}"
							class="size-5 accent-accent"
							checked
							disabled={skipped[p.id]}
						/>
						<span>
							„{p.existing.title}“ am {shortDate(p.from ?? p.date)} ersetzen (kommt in den Papierkorb)
						</span>
					</label>
				{:else}
					<p class="text-sm text-muted sm:col-span-2">
						{p.from
							? `Am ${shortDate(p.from)} habe ich keinen passenden Termin gefunden – es kommt nur der neue dazu.`
							: 'Der neue Termin kommt in den Kalender.'}
					</p>
				{/if}
			{/if}
			{#if p.kind === 'event' || p.kind === 'choice' || p.kind === 'moved'}
				<div>
					<label class="label" for="start-{p.id}">Beginn (leer: ganztägig)</label>
					<input
						class="input"
						id="start-{p.id}"
						name="start-{p.id}"
						type="time"
						value={p.start ?? ''}
						disabled={skipped[p.id]}
					/>
				</div>
				<div>
					<label class="label" for="end-{p.id}">Ende</label>
					<input
						class="input"
						id="end-{p.id}"
						name="end-{p.id}"
						type="time"
						value={p.end ?? ''}
						disabled={skipped[p.id]}
					/>
				</div>
			{/if}
		</div>
	</fieldset>
{/snippet}
