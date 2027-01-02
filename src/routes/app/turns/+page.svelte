<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import TurnOrder from '#lib/components/TurnOrder.svelte';
	import {
		TURN_ICONS,
		TURN_MODE_LABELS,
		TURN_MODES,
		TURN_PRESETS,
		TURN_TITLE_MAX
	} from '#lib/motivation/turns.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Turn = (typeof data.turns)[number];

	const isParent = $derived(data.member?.role === 'parent');
	let creating = $state(false);
	let newTitle = $state('');
	let newIcon = $state<string>(TURN_ICONS[0]);
	let formKey = $state(0);

	/** Rückmeldung erscheint an der Karte, an der getippt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, opts: { confirmRemove?: string } = {}): SubmitFunction =>
		({ submitter, cancel }) => {
			const remove = submitter?.getAttribute('formaction') === '?/remove';
			if (remove && opts.confirmRemove && !confirm(opts.confirmRemove)) return cancel();
			at = key;
		};

	function person(id: string | null) {
		return data.people.find((p) => p.id === id) ?? null;
	}
</script>

<svelte:head><title>Wer ist dran? · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Wer ist dran?</h1>
<p class="text-sm text-muted">
	Schluss mit „Ich war aber zuerst!“: Am Tablet steht auf der Startseite, wer dran ist, „Weiter“
	reicht an die/den Nächsten. Auch per Sprache: „Wer ist dran mit vorne sitzen?“
</p>

{#if at === null}{@render feedback()}{/if}

{#if data.turns.length === 0}
	<div class="space-y-3 card">
		<p class="font-semibold">Noch keine Reihenfolge angelegt.</p>
		<p class="hint text-sm text-muted">
			Zum Beispiel: wer vorne sitzt, wer die Gute-Nacht-Geschichte aussucht, wer zuerst baden darf.
			FamHub merkt sich, wer dran ist.
		</p>
		{#if isParent && !creating}{@render createButton()}{/if}
	</div>
{:else}
	<ul class="space-y-3">
		{#each data.turns as turn (turn.id)}
			{@render turnCard(turn, person(turn.current), person(turn.next))}
		{/each}
	</ul>
{/if}

{#if isParent}
	{#if creating}
		<section class="space-y-3 card">
			<h2 class="text-lg font-bold">Neue Reihenfolge</h2>
			<div class="flex flex-wrap gap-2">
				{#each TURN_PRESETS as p (p.title)}
					<button
						type="button"
						class="min-h-11 rounded-full border border-line bg-raised px-3 text-sm hover:border-line-strong"
						onclick={() => {
							newTitle = p.title;
							newIcon = p.icon;
						}}
					>
						{p.icon}
						{p.title}
					</button>
				{/each}
			</div>
			{#key formKey}
				{@render editor(null)}
			{/key}
		</section>
	{:else if data.turns.length}
		{@render createButton()}
	{/if}
{/if}

{#snippet createButton()}
	<button type="button" class="btn-primary w-full sm:w-fit" onclick={() => (creating = true)}>
		<Plus class="size-4" aria-hidden="true" />Neue Reihenfolge
	</button>
{/snippet}

{#snippet feedback()}
	<FormError {form} />
	{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}
{/snippet}

{#snippet turnCard(turn: Turn, current: ReturnType<typeof person>, next: ReturnType<typeof person>)}
	<li class="space-y-2 card" data-testid="turn-card">
		<div class="flex items-start gap-3">
			<span class="text-4xl leading-none" aria-hidden="true">{turn.icon}</span>
			<div class="min-w-0 grow">
				<p class="font-semibold break-words">{turn.title}</p>
				<p class="text-xs text-muted">{TURN_MODE_LABELS[turn.mode]}</p>
			</div>
		</div>
		<p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg" data-testid="turn-who">
			{#if current}
				<Avatar member={current} size="md" /><strong class="text-xl">{current.displayName}</strong>
				ist dran
			{:else}
				<span class="text-muted">Noch niemand in der Reihe.</span>
			{/if}
			{#if next}<span class="basis-full text-sm text-muted">danach {next.displayName}</span>{/if}
			{#if turn.skipped.length}
				<span class="basis-full text-sm text-muted" data-testid="turn-skipped">
					{turn.skipped.map((id) => person(id)?.displayName ?? '').join(', ')} fehlt heute – übersprungen
				</span>
			{/if}
		</p>
		{#if at === turn.id}{@render feedback()}{/if}
		<div
			class="flex flex-wrap items-center justify-between gap-2 has-[details[open]]:[&>form]:order-first"
		>
			<details class="open:basis-full">
				<summary
					class="inline-flex min-h-11 cursor-pointer items-center px-1 text-sm font-semibold text-accent"
				>
					{isParent ? 'Ändern' : 'Jemand anderes ist dran'}
				</summary>
				<form
					method="POST"
					action="?/move"
					class="mt-2 flex flex-wrap items-end gap-2"
					{@attach enhanced(from(turn.id))}
				>
					<input type="hidden" name="id" value={turn.id} />
					<label class="text-sm">
						<span class="mb-0.5 block text-muted">Jetzt dran</span>
						<select class="input" name="to">
							{#each turn.memberIds as id (id)}
								<option value={id} selected={id === turn.current}>{person(id)?.displayName}</option>
							{/each}
						</select>
					</label>
					<button class="btn-secondary">Setzen</button>
				</form>
				{#if isParent}
					<div class="mt-3 border-t border-line pt-3">{@render editor(turn)}</div>
				{/if}
			</details>
			{#if next}
				<form method="POST" action="?/move" {@attach enhanced(from(turn.id))}>
					<input type="hidden" name="id" value={turn.id} />
					<button
						class="btn-primary whitespace-nowrap"
						aria-label="{turn.title}: weiter zu {next.displayName}"
					>
						Weiter →
					</button>
				</form>
			{/if}
		</div>
	</li>
{/snippet}

{#snippet editor(turn: Turn | null)}
	<form
		method="POST"
		action={turn ? '?/update' : '?/create'}
		class="space-y-3"
		{@attach enhanced(
			turn
				? from(turn.id, { confirmRemove: `„${turn.title}“ löschen?` })
				: () =>
						async ({ result, update }) => {
							await update({ reset: false });
							if (result.type === 'success') {
								creating = false;
								newTitle = '';
								formKey++;
							}
						}
		)}
	>
		{#if turn}<input type="hidden" name="id" value={turn.id} />{/if}
		<div>
			<label class="label" for="turn-title-{turn?.id ?? 'new'}">Wobei?</label>
			{#if turn}
				<input
					class="input"
					id="turn-title-{turn.id}"
					name="title"
					maxlength={TURN_TITLE_MAX}
					value={turn.title}
					required
				/>
			{:else}
				<input
					class="input"
					id="turn-title-new"
					name="title"
					maxlength={TURN_TITLE_MAX}
					bind:value={newTitle}
					placeholder="Vorne sitzen"
					enterkeyhint="done"
					required
				/>
			{/if}
		</div>
		<fieldset>
			<legend class="label">Bild</legend>
			<div class="flex flex-wrap gap-1.5">
				{#each TURN_ICONS as icon (icon)}
					<label
						class="flex size-11 cursor-pointer items-center justify-center rounded-control border border-line text-2xl focus-within-ring has-checked:border-accent has-checked:bg-accent-soft"
					>
						{#if turn}
							<input
								type="radio"
								name="icon"
								value={icon}
								class="sr-only"
								checked={icon === turn.icon}
							/>
						{:else}
							<input type="radio" name="icon" value={icon} class="sr-only" bind:group={newIcon} />
						{/if}
						{icon}
					</label>
				{/each}
			</div>
		</fieldset>
		<TurnOrder people={data.people} initial={turn?.memberIds ?? []} />
		<fieldset>
			<legend class="label">Wann ist die/der Nächste dran?</legend>
			<div class="flex flex-wrap gap-2">
				{#each TURN_MODES as mode (mode)}
					<label class="chip px-3">
						<input
							type="radio"
							name="mode"
							value={mode}
							class="sr-only"
							checked={mode === (turn?.mode ?? 'manual')}
						/>
						{TURN_MODE_LABELS[mode]}
					</label>
				{/each}
			</div>
		</fieldset>
		<div class="flex flex-wrap gap-2">
			<button class="btn-primary">{turn ? 'Speichern' : 'Anlegen'}</button>
			{#if turn}
				<button class="btn-ghost text-danger" formaction="?/remove" formnovalidate>Löschen</button>
			{:else}
				<button type="button" class="btn-secondary" onclick={() => (creating = false)}>
					Abbrechen
				</button>
			{/if}
		</div>
	</form>
{/snippet}
