<script lang="ts">
	import BackLink from '#lib/components/BackLink.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import EventPlace from '#lib/components/EventPlace.svelte';
	import PlaceRecheck from '#lib/components/PlaceRecheck.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import SecretPicker from '#lib/components/SecretPicker.svelte';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const name = (id: string) => data.members.find((m) => m.id === id)?.displayName ?? '?';
	const isParent = $derived(data.members.find((m) => m.id === data.me)?.role === 'parent');
	const canSkip = (id: string) => isParent || id === data.me;
	const kids = $derived(data.members.filter((m) => m.role === 'child'));
	let prepForm = $state(false);
	let resultForm = $state(false);
	const mark: SubmitFunction = () => {
		prepForm = true;
		resultForm = false;
		return async ({ update }) => update();
	};
	const markResult: SubmitFunction = () => {
		prepForm = false;
		resultForm = true;
		return async ({ update }) => update({ reset: false });
	};
</script>

<svelte:head><title>{data.event.title} · FamHub</title></svelte:head>

<BackLink href="/app/calendar" label="Kalender" />
<h1 class="text-2xl font-bold">{data.event.title}</h1>

{#if !form?.field && !prepForm && !resultForm}<FormError {form} />{/if}

{#if !data.event.writable}
	<p class="alert-error">
		Dieser Termin stammt aus einem Kalender, in den FamHub nicht schreiben darf.
	</p>
{/if}
{#if data.event.recurring}
	<p class="rounded-control bg-warn-soft p-3 text-sm text-warn">
		Teil einer Terminserie: Änderungen gelten nur für diesen einen Termin.
	</p>
{/if}

{#if data.map}
	<EventPlace
		title={data.event.title}
		location={data.map.location}
		place={data.map.place}
		home={data.map.home}
		attribution={data.map.attribution}
		canFix={isParent}
	/>
	<PlaceRecheck active={data.map.searching} />
{/if}

{#if data.event.memberIds.length}
	<section class="space-y-2 card" aria-labelledby="away-heading" data-testid="event-away">
		<h2 id="away-heading" class="font-bold">Wer ist dabei?</h2>
		{#if form && 'saved' in form && form.saved}<p class="text-ok text-sm" role="status">
				{form.saved}
			</p>{/if}
		<ul class="divide-y divide-line">
			{#each data.event.memberIds as id (id)}
				<li class="flex min-h-11 items-center justify-between gap-3 py-1">
					<span class={[data.event.away.includes(id) && 'text-muted line-through']}>
						{name(id)}
					</span>
					{#if data.event.skipped.includes(id)}
						<form method="POST" action="?/skip" {@attach enhanced()}>
							<input type="hidden" name="memberId" value={id} />
							<input type="hidden" name="skip" value="0" />
							<button class="btn-secondary">Doch dabei</button>
						</form>
					{:else if data.event.away.includes(id)}
						<span class="text-sm text-muted">fehlt (krank/verreist eingetragen)</span>
					{:else if canSkip(id)}
						<form method="POST" action="?/skip" {@attach enhanced()}>
							<input type="hidden" name="memberId" value={id} />
							<input type="hidden" name="skip" value="1" />
							<button class="btn-secondary" aria-label="{name(id)} fällt aus">Fällt aus</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="space-y-3 card" aria-labelledby="prep-heading" data-testid="event-prep">
	<h2 id="prep-heading" class="font-bold">Vorbereiten</h2>
	{#if form && 'prepSaved' in form}<p class="alert-success" role="status">{form.prepSaved}</p>{/if}
	{#if form && 'error' in form && prepForm}<FormError {form} />{/if}
	{#if data.prep.questions.length}
		<ol class="space-y-1" data-testid="prep-questions">
			{#each data.prep.questions as q, i (q)}
				<li class="flex min-h-11 items-center justify-between gap-3">
					<span>{i + 1}. {q}</span>
					<form method="POST" action="?/unask" {@attach enhanced(mark)}>
						<input type="hidden" name="index" value={i} />
						<button class="btn-secondary" aria-label="Frage {i + 1} streichen">Streichen</button>
					</form>
				</li>
			{/each}
		</ol>
	{:else}
		<p class="text-sm text-muted">
			Noch keine Fragen. Geht auch per Sprache am Tablet: „Frage für den {data.event.title}: …“
		</p>
	{/if}
	<form
		method="POST"
		action="?/ask"
		class="flex flex-wrap items-end gap-2"
		{@attach enhanced(mark)}
	>
		<div class="min-w-0 flex-1">
			<label class="label" for="prep-question">Frage notieren</label>
			<input id="prep-question" name="question" class="input" maxlength="200" required />
		</div>
		<button class="btn-primary">Notieren</button>
	</form>
</section>

{#if isParent && (data.prep.started || data.prep.result)}
	<section class="space-y-3 card" aria-labelledby="result-heading" data-testid="event-result">
		<h2 id="result-heading" class="font-bold">Nachbereiten</h2>
		{#if form && 'resultSaved' in form}<p class="alert-success" role="status">
				{form.resultSaved}
			</p>{/if}
		{#if data.prep.result}
			<p data-testid="prep-result">
				<span class="font-semibold">Ergebnis:</span>
				{data.prep.result}
				{#if data.prep.doneBy}<span class="text-sm text-muted">
						– {name(data.prep.doneBy)}
					</span>{/if}
			</p>
		{/if}
		<form method="POST" action="?/done" class="space-y-3" {@attach enhanced(markResult)}>
			{#if form && 'error' in form && resultForm}<FormError {form} />{/if}
			<div>
				<label class="label" for="prep-result-text">Was ist herausgekommen?</label>
				<textarea
					id="prep-result-text"
					name="result"
					class="input"
					rows="3"
					maxlength="1500"
					required
					value={data.prep.result ?? ''}></textarea>
			</div>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label" for="prep-follow">Was ist danach zu tun? (optional)</label>
					<input id="prep-follow" name="followTitle" class="input" maxlength="120" />
				</div>
				<div>
					<label class="label" for="prep-due">Bis wann?</label>
					<input id="prep-due" name="followDue" type="date" class="input" />
				</div>
			</div>
			{#if data.prep.questions.length}
				<fieldset class="space-y-1">
					<legend class="label">Noch offen geblieben</legend>
					{#each data.prep.questions as q, i (q)}
						<label class="flex min-h-11 items-center gap-2">
							<input type="checkbox" name="open" value={q} />
							<span>{i + 1}. {q}</span>
						</label>
					{/each}
				</fieldset>
			{/if}
			{#if kids.length}
				<div>
					<label class="label" for="prep-school">Auch in die Schulakte</label>
					<select id="prep-school" name="schoolFor" class="input">
						<option value="">Nein</option>
						{#each kids as k (k.id)}
							<option value={k.id} selected={data.event.memberIds.includes(k.id)}>
								{k.displayName}
							</option>
						{/each}
					</select>
				</div>
			{/if}
			<button class="btn-primary">Festhalten und Bescheid geben</button>
		</form>
	</section>
{/if}

<form method="POST" action="?/update" class="space-y-4 card">
	<fieldset disabled={!data.event.writable} class="space-y-4">
		<EventForm
			calendars={data.calendars}
			members={data.members}
			initial={data.initial}
			lockCalendar
			error={form}
		/>
		<SecretPicker
			members={data.members}
			me={data.me}
			hiddenFrom={data.secret.hiddenFrom}
			privateTo={data.secret.privateTo}
			allowPrivate={data.allowPrivate}
		/>
	</fieldset>
	{#if data.event.writable}
		<button class="btn-primary w-full sm:w-auto">Speichern</button>
	{/if}
</form>

{#if data.event.writable}
	<form
		method="POST"
		action="?/delete"
		class="flex items-center justify-between gap-3 card"
		onsubmit={(e) => {
			if (!confirm(`„${data.event.title}“ löschen?`)) e.preventDefault();
		}}
	>
		<p class="text-sm text-muted">
			Termin löschen{data.event.recurring ? ' (nur diesen)' : ''}
		</p>
		<button class="btn-danger">Löschen</button>
	</form>
{/if}
