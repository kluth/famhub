<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Heart from '@lucide/svelte/icons/heart';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { OUTING_SETTINGS, resultText, type OutingSetting } from '#lib/together.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const me = $derived(data.member?.id ?? null);
	const isParent = $derived(data.member?.role === 'parent');
	let planning = $state<string | null>(null);

	const open = $derived(data.polls.filter((p) => p.open));
	const closed = $derived(data.polls.filter((p) => !p.open));
	const personOf = (id: string | null) => data.people.find((p) => p.id === id);
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
	const chose = (p: (typeof data.polls)[number], i: number) =>
		p.votes.find((v) => v.memberId === me)?.choice === i;
	const isFan = (o: { fans: string[] }) => !!me && o.fans.includes(me);
	const percent = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
	const values = $derived(
		(form as { values?: Record<string, string> } | null)?.values ?? { question: '', options: '' }
	);
	const settingIcon: Record<OutingSetting, string> = { outdoor: '🌳', indoor: '🏛️', any: '☂️' };
	const keep =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>Familie · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Familie</h1>
<p class="text-sm text-muted">
	Gemeinsam entscheiden und Ausflüge sammeln. Wunschzettel und Sprachnachrichten findet ihr unter
	<a class="font-semibold text-accent underline" href="/app/wishes">Wünsche</a> und
	<a class="font-semibold text-accent underline" href="/app/messages">Sprachnachrichten</a>.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

<section id="abstimmungen" class="card p-0" aria-labelledby="polls-heading">
	<h2 id="polls-heading" class="px-4 pt-4 text-lg font-bold">🗳️ Abstimmungen</h2>
	{#if !open.length}
		<p class="px-4 pt-2 text-sm text-muted">Gerade läuft keine Abstimmung.</p>
	{/if}
	<ul class="divide-y divide-line">
		{#each open as p (p.id)}
			{@render poll(p)}
		{/each}
	</ul>

	<form
		method="POST"
		action="?/poll"
		class="space-y-3 border-t border-line p-4"
		{@attach enhanced()}
	>
		<h3 class="font-semibold">Neue Abstimmung</h3>
		<div>
			<label class="label" for="poll-question">Frage</label>
			<input
				class="input"
				id="poll-question"
				name="question"
				required
				maxlength="120"
				value={values.question ?? ''}
				placeholder="z. B. Was essen wir am Samstag?"
			/>
		</div>
		<div>
			<label class="label" for="poll-options">Antworten (eine je Zeile)</label>
			<textarea
				class="input min-h-28"
				id="poll-options"
				name="options"
				required
				placeholder="z. B. Pizza, Nudeln, Pfannkuchen">{values.options ?? ''}</textarea
			>
		</div>
		<div>
			<label class="label" for="poll-until">Endet am (optional)</label>
			<input class="input w-auto" id="poll-until" name="closesAt" type="datetime-local" />
			<p class="mt-1 text-xs text-muted">
				Ohne Ende ist die Abstimmung vorbei, sobald alle abgestimmt haben – auch die Kinder am
				Tablet.
			</p>
		</div>
		<button class="btn-primary">Abstimmen lassen</button>
	</form>

	{#if closed.length}
		<details class="border-t border-line px-4 py-2">
			<summary class="cursor-pointer py-2 text-sm font-semibold text-muted">
				Ergebnisse ({closed.length})
			</summary>
			<ul class="divide-y divide-line">
				{#each closed as p (p.id)}
					{@render poll(p)}
				{/each}
			</ul>
		</details>
	{/if}
</section>

{#snippet poll(p: (typeof data.polls)[number])}
	<li class="space-y-2 px-4 py-3" data-testid="poll">
		<div class="flex items-start gap-2">
			<p class="grow font-semibold">{p.question}</p>
			<span class="text-xs text-muted">
				{p.votes.length} von {data.people.length} · von {personOf(p.createdBy)?.displayName ?? '–'}
			</span>
		</div>
		{#if !p.open}
			<p class="text-sm font-semibold text-accent" data-testid="poll-result">
				{resultText(p.options, p.tally)}
			</p>
		{/if}
		<ul class="space-y-1.5">
			{#each p.options as option, i (i)}
				<li>
					<form method="POST" action="?/vote" {@attach enhanced(keep)}>
						<input type="hidden" name="pollId" value={p.id} />
						<input type="hidden" name="choice" value={i} />
						<button
							class="relative flex min-h-11 w-full items-center gap-2 overflow-hidden rounded-control border px-3 text-left {chose(
								p,
								i
							)
								? 'border-accent'
								: 'border-line'} disabled:cursor-default"
							disabled={!p.open}
							aria-pressed={chose(p, i)}
							aria-label="{option}: {p.tally.counts[i]} Stimmen{chose(p, i) ? ', deine Wahl' : ''}"
						>
							<span
								class="absolute inset-y-0 left-0 bg-accent/15"
								style="width: {percent(p.tally.counts[i], p.tally.total)}%"
								aria-hidden="true"
							></span>
							<span class="relative grow">{option}</span>
							<span class="relative flex -space-x-1.5">
								{#each p.votes.filter((v) => v.choice === i) as v (v.memberId)}
									{#if personOf(v.memberId)}
										<Avatar member={personOf(v.memberId)!} size="xs" />
									{/if}
								{/each}
							</span>
							{#if chose(p, i)}<Check class="relative size-4 text-accent" aria-hidden="true" />{/if}
						</button>
					</form>
				</li>
			{/each}
		</ul>
		<div class="flex flex-wrap gap-2">
			{#if p.open && p.closesAt}
				<span class="text-xs text-muted">
					Endet {new Date(p.closesAt).toLocaleString('de-DE', {
						weekday: 'short',
						day: 'numeric',
						month: 'numeric',
						hour: '2-digit',
						minute: '2-digit'
					})}
				</span>
			{/if}
			{#if p.createdBy === me || isParent}
				{#if p.open}
					<form method="POST" action="?/closePoll" {@attach enhanced()}>
						<input type="hidden" name="pollId" value={p.id} />
						<button class="btn-ghost min-h-10 px-3 text-sm">Jetzt beenden</button>
					</form>
				{/if}
				<form method="POST" action="?/deletePoll" {@attach enhanced()}>
					<input type="hidden" name="pollId" value={p.id} />
					<button class="btn-ghost min-h-10 px-3 text-sm text-danger">Löschen</button>
				</form>
			{/if}
		</div>
	</li>
{/snippet}

<section id="ausfluege" class="card p-0" aria-labelledby="outings-heading">
	<h2 id="outings-heading" class="px-4 pt-4 text-lg font-bold">🌳 Ausflugsideen</h2>
	<p class="px-4 text-sm text-muted">
		Sammelt, was ihr mal machen wollt – Ideen für jederzeit oder Veranstaltungen mit Zeitraum. Am
		Wochenende schlägt FamHub etwas Passendes vor: bei Regen drinnen, Veranstaltungen, die bald
		enden, zuerst. Freitagabend kommt der Tipp als Mitteilung.
	</p>
	{#if !data.outings.length}
		<p class="px-4 pt-2 text-sm text-muted">Noch keine Ideen.</p>
	{/if}
	<ul class="mt-2 divide-y divide-line">
		{#each data.outings as o (o.id)}
			<li class="space-y-2 px-4 py-3" data-testid="outing">
				<div class="flex items-start gap-3">
					<span class="text-2xl" aria-hidden="true">{settingIcon[o.setting as OutingSetting]}</span>
					<div class="min-w-0 grow">
						<p class="font-semibold">
							{o.title}
							{#if data.tip?.id === o.id}
								<span
									class="ml-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs whitespace-nowrap text-accent"
								>
									Tipp fürs Wochenende
								</span>
							{/if}
						</p>
						<p class="text-sm text-muted">
							{[
								o.place,
								OUTING_SETTINGS[o.setting as OutingSetting],
								o.startOn
									? o.startOn === o.endOn
										? `am ${de(o.startOn)}`
										: `${de(o.startOn)}–${o.endOn ? de(o.endOn) : ''}`
									: null,
								o.doneOn ? `zuletzt am ${de(o.doneOn)}` : null
							]
								.filter(Boolean)
								.join(' · ')}
						</p>
						{#if o.note}<p class="text-sm">{o.note}</p>{/if}
						{#if o.url}
							<a
								class="inline-flex items-center gap-1 text-sm text-accent underline"
								href={o.url}
								rel="noopener noreferrer"
								target="_blank"
							>
								Mehr dazu<ExternalLink class="size-3.5" aria-hidden="true" />
							</a>
						{/if}
					</div>
					<form method="POST" action="?/fan" {@attach enhanced(keep)}>
						<input type="hidden" name="id" value={o.id} />
						<button
							class="btn-ghost flex min-h-11 items-center gap-1 px-2"
							aria-pressed={isFan(o)}
							aria-label="{o.title}: will ich ({o.fans.length})"
						>
							<Heart
								class="size-5 {isFan(o) ? 'fill-danger text-danger' : 'text-muted'}"
								aria-hidden="true"
							/>
							<span class="flex -space-x-1.5">
								{#each o.fans as f (f)}
									{#if personOf(f)}<Avatar member={personOf(f)!} size="xs" />{/if}
								{/each}
							</span>
						</button>
					</form>
				</div>
				<div class="flex flex-wrap gap-2">
					<button
						type="button"
						class="btn-secondary min-h-10 px-3 text-sm"
						aria-expanded={planning === o.id}
						onclick={() => (planning = planning === o.id ? null : o.id)}
					>
						Planen
					</button>
					<form method="POST" action="?/done" {@attach enhanced()}>
						<input type="hidden" name="id" value={o.id} />
						<button class="btn-ghost min-h-10 px-3 text-sm">Gemacht</button>
					</form>
					<form method="POST" action="?/removeOuting" {@attach enhanced()}>
						<input type="hidden" name="id" value={o.id} />
						<button
							class="btn-ghost min-h-10 px-3 text-sm text-danger"
							aria-label="{o.title} löschen"
						>
							Löschen
						</button>
					</form>
				</div>
				{#if planning === o.id}
					<form
						method="POST"
						action="?/plan"
						class="flex flex-wrap items-end gap-2"
						{@attach enhanced(() => async ({ result, update }) => {
							await update();
							if (result.type === 'success') planning = null;
						})}
					>
						<input type="hidden" name="id" value={o.id} />
						<div>
							<label class="label" for="plan-{o.id}">An welchem Tag?</label>
							<input
								class="input w-auto"
								id="plan-{o.id}"
								name="date"
								type="date"
								required
								min={o.startOn && o.startOn > data.today ? o.startOn : data.today}
								max={o.endOn ?? undefined}
								value={o.startOn && o.startOn > data.weekend.from ? o.startOn : data.weekend.from}
							/>
						</div>
						<button class="btn-primary">In den Kalender</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>

	<form
		method="POST"
		action="?/outing"
		class="grid gap-3 border-t border-line p-4 sm:grid-cols-2"
		{@attach enhanced()}
	>
		<h3 class="font-semibold sm:col-span-2">Idee oder Veranstaltung eintragen</h3>
		<div>
			<label class="label" for="o-title">Was?</label>
			<input
				class="input"
				id="o-title"
				name="title"
				required
				maxlength="80"
				placeholder="z. B. Zoo"
			/>
		</div>
		<div>
			<label class="label" for="o-place">Wo? (optional)</label>
			<input class="input" id="o-place" name="place" maxlength="80" />
		</div>
		<div>
			<label class="label" for="o-setting">Wetter</label>
			<select class="input" id="o-setting" name="setting">
				{#each Object.entries(OUTING_SETTINGS) as [key, label] (key)}
					<option value={key} selected={key === 'any'}>{label}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="o-url">Link (optional)</label>
			<input
				class="input"
				id="o-url"
				name="url"
				type="url"
				maxlength="500"
				placeholder="https://"
			/>
		</div>
		<div>
			<label class="label" for="o-start">Veranstaltung ab (optional)</label>
			<input class="input" id="o-start" name="startOn" type="date" />
		</div>
		<div>
			<label class="label" for="o-end">bis</label>
			<input class="input" id="o-end" name="endOn" type="date" />
		</div>
		<div class="sm:col-span-2">
			<label class="label" for="o-note">Hinweis (optional)</label>
			<input
				class="input"
				id="o-note"
				name="note"
				maxlength="300"
				placeholder="z. B. Tickets vorher online, Mo geschlossen"
			/>
		</div>
		<div class="sm:col-span-2"><button class="btn-primary">Speichern</button></div>
	</form>
</section>
