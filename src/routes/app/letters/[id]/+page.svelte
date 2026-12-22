<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { PROPOSAL_LABELS, type LetterProposal } from '#lib/letters.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ICONS = { event: '📅', pack: '🎒', deadline: '✍️' } as const;
	const applied = $derived(data.scan.done || (!!form && 'saved' in form));
</script>

<svelte:head><title>{data.scan.title} · Elternbrief · FamHub</title></svelte:head>

<a href="/app/letters" class="-ml-2 btn-ghost w-fit text-accent">
	<ChevronLeft class="size-4" aria-hidden="true" />Elternbriefe
</a>
<h1 class="text-2xl font-bold break-words">{data.scan.title}</h1>
{#if data.scan.summary}
	<p class="card" data-testid="letter-summary">{data.scan.summary}</p>
{/if}

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status" data-testid="letter-applied">{form.saved}</p>
{/if}

{#if data.scan.proposals.length === 0}
	<p class="card text-sm text-muted">
		Claude hat nichts mit Datum gefunden, das übernommen werden könnte.
	</p>
{:else if applied}
	<p class="text-sm text-muted">
		Schon übernommen. Termine stehen im <a class="font-semibold text-accent" href="/app/calendar">
			Kalender
		</a>, Mitbringsel unter <a class="font-semibold text-accent" href="/app/morning">Morgen</a>,
		Fristen unter <a class="font-semibold text-accent" href="/app/deadlines">Fristen</a>.
	</p>
{:else}
	<form method="POST" action="?/apply" class="space-y-3" {@attach enhanced()}>
		<p class="text-sm text-muted">Prüfen, bei Bedarf ändern, dann übernehmen.</p>
		{#each data.scan.proposals as p (p.id)}
			{@render proposal(p)}
		{/each}
		<div class="flex flex-wrap gap-2">
			<button class="btn-primary" data-testid="letter-apply">Angehakte übernehmen</button>
			<button class="btn-ghost text-danger" formaction="?/remove" formnovalidate>Verwerfen</button>
		</div>
	</form>
{/if}

{#snippet proposal(p: LetterProposal)}
	<fieldset class="space-y-3 card" data-testid="letter-proposal">
		<legend class="sr-only">{PROPOSAL_LABELS[p.kind]}: {p.title}</legend>
		<label class="flex items-center gap-3">
			<input type="checkbox" name="use-{p.id}" class="size-5 accent-accent" checked />
			<span class="text-2xl" aria-hidden="true">{ICONS[p.kind]}</span>
			<span class="eyebrow">{PROPOSAL_LABELS[p.kind]}</span>
		</label>
		<div>
			<label class="label" for="title-{p.id}">
				{p.kind === 'pack' ? 'Was mitbringen?' : p.kind === 'deadline' ? 'Was erledigen?' : 'Titel'}
			</label>
			<input
				class="input"
				id="title-{p.id}"
				name="title-{p.id}"
				value={p.title}
				maxlength="80"
				required
			/>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="date-{p.id}">
					{p.kind === 'deadline' ? 'Bis' : p.kind === 'pack' ? 'Am' : 'Datum'}
				</label>
				<input
					class="input"
					id="date-{p.id}"
					name="date-{p.id}"
					type="date"
					min={data.today}
					value={p.date}
					required
				/>
			</div>
			<div>
				<label class="label" for="member-{p.id}">Für wen?</label>
				<select class="input" id="member-{p.id}" name="member-{p.id}">
					<option value="">{p.kind === 'deadline' ? 'Eltern' : 'Alle'}</option>
					{#each data.people as m (m.id)}
						<option value={m.id} selected={m.id === p.memberId}>{m.displayName}</option>
					{/each}
				</select>
			</div>
			{#if p.kind === 'event'}
				<div>
					<label class="label" for="start-{p.id}">Beginn (leer: ganztägig)</label>
					<input
						class="input"
						id="start-{p.id}"
						name="start-{p.id}"
						type="time"
						value={p.start ?? ''}
					/>
				</div>
				<div>
					<label class="label" for="end-{p.id}">Ende</label>
					<input class="input" id="end-{p.id}" name="end-{p.id}" type="time" value={p.end ?? ''} />
				</div>
			{/if}
		</div>
	</fieldset>
{/snippet}
