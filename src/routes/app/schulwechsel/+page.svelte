<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { enhanced } from '#lib/forms.js';
	import FormError from '#lib/components/FormError.svelte';
	import { CHANGE_CHECKS, NAME_MAX, NOTE_MAX, nextStep, WAY_MAX } from '#lib/schoolchange.js';
	import { shortDate } from '#lib/letters.js';
	import { daysUntil } from '#lib/schoolwork.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let addFor = $state('');
	const VOTES = [
		{ value: '1', label: '👍 Gefällt mir' },
		{ value: '0', label: '🤷 Weiß nicht' },
		{ value: '-1', label: '👎 Eher nicht' }
	];
	const confirmFirst =
		(question: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(question)) cancel();
		};
	const keep: SubmitFunction =
		() =>
		async ({ update }) =>
			update({ reset: false });
	function stepText(o: { openDay: string | null; registerBy: string | null; name: string }) {
		const s = nextStep(o, data.today);
		if (!s) return '';
		const d = daysUntil(s.day, data.today);
		return `${s.label} ${shortDate(s.day)} (${d === 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} Tagen`})`;
	}
</script>

<svelte:head><title>Schulwechsel · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">🏫 Schulwechsel</h1>
<p class="text-muted">
	Schulen zur Auswahl mit Schulweg, Tag der offenen Tür und Anmeldefrist. Das Kind kann eigene
	Notizen und einen Daumen dazugeben – entschieden wird gemeinsam.
</p>

<FormError {form} fields={['name']} />
{#if form && 'saved' in form}<p class="alert-success" role="status">{form.saved}</p>{/if}

{#if !data.kids.length}
	<p class="card text-muted">Legt zuerst ein Kind in der Familie an.</p>
{:else}
	{#each data.kids as k (k.id)}
		<section class="space-y-4 card" aria-labelledby="kid-{k.id}">
			<h2 id="kid-{k.id}" class="text-lg font-bold">{k.name}</h2>

			{#if !k.options.length}
				<p class="text-muted">Noch keine Schule eingetragen.</p>
			{:else}
				<ul class="space-y-3">
					{#each k.options as o (o.id)}
						<li class="rounded-lg border border-line p-3" data-testid="school-option">
							<div class="flex items-start gap-2">
								<div class="min-w-0 grow">
									<p class="font-semibold">{o.name}</p>
									{#if stepText(o)}
										<p class="text-sm text-warn" data-testid="school-next">{stepText(o)}</p>
									{/if}
									{#if o.way || o.wayMinutes}
										<p class="text-sm text-muted">
											🚶 {o.way}{o.way && o.wayMinutes ? ' · ' : ''}{o.wayMinutes
												? `${o.wayMinutes} Min.`
												: ''}
										</p>
									{/if}
									{#if o.parentNote}<p class="text-sm">{o.parentNote}</p>{/if}
									{#if o.inCalendar || o.inDeadlines}
										<p class="text-xs text-muted">
											{o.inCalendar ? '📅 im Kalender' : ''}{o.inCalendar && o.inDeadlines
												? ' · '
												: ''}{o.inDeadlines ? '⏰ im Fristenwächter' : ''}
										</p>
									{/if}
								</div>
								{#if data.isParent}
									<form
										method="POST"
										action="?/remove"
										{@attach enhanced(confirmFirst(`„${o.name}“ löschen?`))}
									>
										<input type="hidden" name="id" value={o.id} />
										<button
											class="btn-ghost min-w-11 px-0 text-danger"
											aria-label="{o.name} löschen"
										>
											<Trash2 class="size-5" aria-hidden="true" />
										</button>
									</form>
								{/if}
							</div>
							<form method="POST" action="?/note" class="mt-2 space-y-2" {@attach enhanced(keep)}>
								<input type="hidden" name="id" value={o.id} />
								<fieldset class="flex flex-wrap gap-2">
									<legend class="label">Wie findet {k.name} die Schule?</legend>
									{#each VOTES as v (v.value)}
										<label class="btn-secondary cursor-pointer has-checked:border-accent">
											<input
												type="radio"
												name="childVote"
												value={v.value}
												checked={String(o.childVote) === v.value}
												class="sr-only"
											/>
											{v.label}
										</label>
									{/each}
								</fieldset>
								<label class="label" for="note-{o.id}">Notiz von {k.name}</label>
								<textarea
									id="note-{o.id}"
									name="childNote"
									class="input"
									rows="2"
									maxlength={NOTE_MAX}
									value={o.childNote}></textarea>
								<button class="btn-secondary">Merken</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}

			{#if data.isParent}
				{#if addFor === k.id}
					<form method="POST" action="?/add" class="space-y-3" {@attach enhanced()}>
						<input type="hidden" name="memberId" value={k.id} />
						<div>
							<label class="label" for="name-{k.id}">Schule</label>
							<input id="name-{k.id}" name="name" class="input" maxlength={NAME_MAX} required />
						</div>
						<div class="grid gap-3 sm:grid-cols-[1fr_8rem]">
							<div>
								<label class="label" for="way-{k.id}">Schulweg</label>
								<input
									id="way-{k.id}"
									name="way"
									class="input"
									maxlength={WAY_MAX}
									placeholder="z. B. Bus 12, 3 Stationen"
								/>
							</div>
							<div>
								<label class="label" for="min-{k.id}">Minuten</label>
								<input
									id="min-{k.id}"
									name="wayMinutes"
									type="number"
									min="1"
									max="180"
									class="input"
								/>
							</div>
						</div>
						<div class="grid gap-3 sm:grid-cols-2">
							<div>
								<label class="label" for="open-{k.id}">Tag der offenen Tür</label>
								<input id="open-{k.id}" name="openDay" type="date" class="input" />
							</div>
							<div>
								<label class="label" for="opent-{k.id}">Uhrzeit</label>
								<input id="opent-{k.id}" name="openTime" type="time" class="input" />
							</div>
						</div>
						<label class="flex min-h-11 items-center gap-2">
							<input type="checkbox" name="toCalendar" checked />
							Tag der offenen Tür in den Kalender
						</label>
						<div>
							<label class="label" for="reg-{k.id}">Anmeldung bis</label>
							<input id="reg-{k.id}" name="registerBy" type="date" class="input" />
						</div>
						<label class="flex min-h-11 items-center gap-2">
							<input type="checkbox" name="toDeadline" checked />
							Anmeldefrist in den Fristenwächter
						</label>
						<div>
							<label class="label" for="pnote-{k.id}">Notiz der Eltern</label>
							<textarea
								id="pnote-{k.id}"
								name="parentNote"
								class="input"
								rows="2"
								maxlength={NOTE_MAX}></textarea>
						</div>
						<div class="flex gap-2">
							<button class="btn-primary">Eintragen</button>
							<button type="button" class="btn-ghost" onclick={() => (addFor = '')}>
								Abbrechen
							</button>
						</div>
					</form>
				{:else}
					<button class="btn-secondary" onclick={() => (addFor = k.id)}>
						+ Schule für {k.name}
					</button>
				{/if}
			{/if}

			<div>
				<h3 class="font-semibold">Checkliste</h3>
				<ul class="mt-1" aria-label="Checkliste Schulwechsel {k.name}">
					{#each CHANGE_CHECKS as c (c.key)}
						<li>
							<form method="POST" action="?/check" {@attach enhanced(keep)}>
								<input type="hidden" name="memberId" value={k.id} />
								<input type="hidden" name="key" value={c.key} />
								<button
									class="flex min-h-11 w-full items-center gap-2 text-left"
									aria-pressed={k.done.includes(c.key)}
									data-testid="school-check"
								>
									<span aria-hidden="true">{k.done.includes(c.key) ? '✅' : '⬜'}</span>
									<span>{c.label}</span>
								</button>
							</form>
						</li>
					{/each}
				</ul>
			</div>
		</section>
	{/each}
{/if}
