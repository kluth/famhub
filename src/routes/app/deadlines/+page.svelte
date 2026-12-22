<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import {
		DEADLINE_ICONS,
		LEAD_PRESETS,
		NOTE_MAX,
		REPEAT_OPTIONS,
		TITLE_MAX,
		deadlineTone,
		dueLabel,
		leadValue
	} from '#lib/deadlines.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const isParent = $derived(data.member?.role === 'parent');
	const open = $derived(data.deadlines.filter((d) => !d.done));
	const done = $derived(data.deadlines.filter((d) => d.done));

	type Deadline = (typeof data.deadlines)[number];

	const dateFmt = new Intl.DateTimeFormat('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

	function longDate(date: string) {
		return dateFmt.format(new Date(`${date}T00:00:00Z`));
	}

	function nameOf(id: string | null) {
		return id ? (data.people.find((p) => p.id === id)?.displayName ?? null) : null;
	}

	function repeatLabel(months: number | null) {
		return REPEAT_OPTIONS.find((o) => o.months === (months ?? 0))?.label ?? '';
	}

	const TONE = {
		overdue: 'text-danger',
		soon: 'text-warn',
		later: 'text-muted'
	} as const;
</script>

<svelte:head><title>Fristen · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Fristen</h1>
<p class="text-sm text-muted">
	Ausweis, Reisepass, TÜV, Verträge, „Abschnitt unterschreiben bis Donnerstag“. FamHub erinnert die
	Eltern rechtzeitig am Abend per Mitteilung. Wiederkehrende Fristen rücken beim Erledigen weiter.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section class="card p-0" aria-label="Offene Fristen">
	{#if open.length === 0}
		<p class="p-4 text-sm text-muted">Keine offenen Fristen. 🎉</p>
	{:else}
		<ul class="divide-y divide-line">
			{#each open as d (d.id)}
				{@render row(d)}
			{/each}
		</ul>
	{/if}
</section>

{#if isParent}
	<section class="card">
		<h2 class="mb-3 text-lg font-bold">Neue Frist</h2>
		{@render editor(null, 'new')}
	</section>
{/if}

{#if done.length}
	<details class="card">
		<summary class="cursor-pointer font-semibold">Erledigt ({done.length})</summary>
		<ul class="mt-2 divide-y divide-line">
			{#each done as d (d.id)}
				<li class="flex items-center gap-3 py-2" data-testid="deadline-done">
					<span class="text-2xl opacity-70" aria-hidden="true">{d.icon}</span>
					<span class="min-w-0 grow">
						<span class="block break-words text-muted line-through">{d.title}</span>
						<span class="block text-sm text-muted">{longDate(d.due)}</span>
					</span>
					{#if isParent}
						<form method="POST" action="?/reopen" {@attach enhanced()}>
							<input type="hidden" name="id" value={d.id} />
							<button class="btn-ghost text-accent">Wieder öffnen</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</details>
{/if}

{#snippet row(d: Deadline)}
	<li class="p-4" data-testid="deadline">
		<div class="flex items-start gap-3">
			<span class="text-3xl" aria-hidden="true">{d.icon}</span>
			<div class="min-w-0 grow">
				<p class="font-semibold break-words">
					{d.title}{#if nameOf(d.memberId)}<span class="font-normal text-muted">
							· {nameOf(d.memberId)}
						</span>{/if}
				</p>
				<p class="text-sm">
					<span class="font-semibold {TONE[deadlineTone(data.today, d.due)]}" data-testid="due">
						{dueLabel(data.today, d.due)}
					</span>
					<span class="text-muted">· {longDate(d.due)}</span>
					{#if d.repeatMonths}<span class="text-muted"> · {repeatLabel(d.repeatMonths)}</span>{/if}
				</p>
				{#if d.note}<p class="mt-1 text-sm break-words text-muted">{d.note}</p>{/if}
			</div>
			{#if isParent}
				<form method="POST" action="?/done" {@attach enhanced()}>
					<input type="hidden" name="id" value={d.id} />
					<button class="btn-secondary" aria-label="{d.title} erledigt">
						<Check class="size-4" aria-hidden="true" />Erledigt
					</button>
				</form>
			{/if}
		</div>
		{#if isParent}
			<details class="mt-2">
				<summary
					class="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent"
				>
					Ändern
				</summary>
				<div class="mt-3">{@render editor(d, `d-${d.id}`)}</div>
			</details>
		{/if}
	</li>
{/snippet}

{#snippet editor(d: Deadline | null, prefix: string)}
	<form
		method="POST"
		action={d ? '?/update' : '?/create'}
		class="space-y-3"
		{@attach enhanced(
			d
				? () =>
						({ update }) =>
							update({ reset: false })
				: undefined
		)}
	>
		{#if d}<input type="hidden" name="id" value={d.id} />{/if}
		<div class="grid grid-cols-[auto_1fr] gap-2">
			<div>
				<label class="label" for="{prefix}-icon">Bild</label>
				<select class="input text-xl" id="{prefix}-icon" name="icon">
					{#each DEADLINE_ICONS as icon (icon)}
						<option value={icon} selected={icon === (d?.icon ?? '🪪')}>{icon}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="{prefix}-title">Was?</label>
				<input
					class="input"
					id="{prefix}-title"
					name="title"
					required
					maxlength={TITLE_MAX}
					value={d?.title ?? ''}
					placeholder="z. B. Personalausweis Mama"
				/>
			</div>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label class="label" for="{prefix}-due">Fällig am</label>
				<input
					class="input"
					id="{prefix}-due"
					name="due"
					type="date"
					required
					value={d?.due ?? ''}
				/>
			</div>
			<div>
				<label class="label" for="{prefix}-member">Für wen?</label>
				<select class="input" id="{prefix}-member" name="memberId">
					<option value="">Familie</option>
					{#each data.people as p (p.id)}
						<option value={p.id} selected={p.id === d?.memberId}>{p.displayName}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="{prefix}-lead">Erinnern</label>
				<select class="input" id="{prefix}-lead" name="lead">
					{#each LEAD_PRESETS as p (p.value)}
						<option value={p.value} selected={p.value === (d ? leadValue(d.leadDays) : '30,7,1')}>
							{p.label}
						</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="label" for="{prefix}-repeat">Wiederholen</label>
				<select class="input" id="{prefix}-repeat" name="repeat">
					{#each REPEAT_OPTIONS as o (o.months)}
						<option value={o.months} selected={o.months === (d?.repeatMonths ?? 0)}>
							{o.label}
						</option>
					{/each}
				</select>
			</div>
		</div>
		<div>
			<label class="label" for="{prefix}-note">Notiz (optional)</label>
			<input
				class="input"
				id="{prefix}-note"
				name="note"
				maxlength={NOTE_MAX}
				value={d?.note ?? ''}
				placeholder="z. B. Termin beim Bürgeramt online buchen"
			/>
		</div>
		<div class="flex flex-wrap gap-2">
			{#if d}
				<button class="btn-primary">Speichern</button>
				<button class="btn-ghost text-danger" formaction="?/remove" formnovalidate>Löschen</button>
			{:else}
				<button class="btn-primary"><Plus class="size-4" aria-hidden="true" />Eintragen</button>
			{/if}
		</div>
	</form>
{/snippet}
