<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Star from '@lucide/svelte/icons/star';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import FieldError from '#lib/components/FieldError.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import { receivedLabel } from '#lib/birthday.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const me = $derived(data.member?.id ?? '');
	const isParent = $derived(data.member?.role === 'parent');

	/** Wessen Zettel ist offen? (?fuer=… oder der eigene) */
	// Nur beim Öffnen aus der Adresse – nach dem Absenden steht dort ?/aktion
	let chosen = $state<string | null>(page.url.searchParams.get('fuer'));
	const current = $derived(data.people.find((p) => p.id === (chosen ?? me)) ?? data.people[0]);
	const own = $derived(current?.id === me);
	const all = $derived(data.wishes.filter((w) => w.memberId === current?.id));
	const wishes = $derived(all.filter((w) => !w.receivedOn));
	/** Geschenke-Verlauf: bekommene Wünsche nach Jahr, neuestes zuerst */
	const history = $derived.by(() => {
		const got = all
			.filter((w) => w.receivedOn)
			.toSorted((a, b) => b.receivedOn!.localeCompare(a.receivedOn!));
		const years: { year: string; gifts: typeof got }[] = [];
		for (const w of got) {
			const year = w.receivedOn!.slice(0, 4);
			const slot = years.find((y) => y.year === year);
			if (slot) slot.gifts.push(w);
			else years.push({ year, gifts: [w] });
		}
		return years;
	});
	const thanks = $derived(current ? (data.thanks[current.id] ?? []) : []);
	const greetings = $derived(current ? data.greetings[current.id] : undefined);
	const dayLabel = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
	const ideas = $derived(data.ideas.filter((i) => i.forMemberId === current?.id));
	const nameOf = (id: string | null) => data.people.find((p) => p.id === id)?.displayName ?? '–';
	/** Rückmeldung erscheint im Abschnitt, in dem getippt wurde */
	let at = $state<string | null>(null);
	const from =
		(key: string, reset = true): SubmitFunction =>
		() => {
			at = key;
			return async ({ update }) => update({ reset });
		};
	const confirmFirst =
		(key: string, question: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(question)) return cancel();
			at = key;
		};
</script>

<svelte:head><title>Wunschzettel · FamHub</title></svelte:head>

<BackLink href="/app/more" label="Mehr" />
<h1 class="text-2xl font-bold">Wunschzettel</h1>
<p class="hint text-sm text-muted">
	Jeder schreibt auf, was er sich wünscht. Wer etwas besorgt, tippt „Ich besorge das“ – das sieht
	nur der Rest der Familie, nie der, der es sich wünscht. Dasselbe gilt für geheime Ideen.
</p>

{#if at === null}{@render feedback()}{/if}

<div class="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Wessen Wunschzettel?">
	{#each data.people as p (p.id)}
		<button
			type="button"
			role="tab"
			aria-selected={current?.id === p.id}
			class="flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-3 {current?.id ===
			p.id
				? 'border-accent bg-accent/10'
				: 'border-line'}"
			onclick={() => {
				chosen = p.id;
				at = null;
			}}
		>
			<Avatar member={p} size="sm" />
			<span class="font-semibold">{p.id === me ? 'Ich' : p.displayName}</span>
		</button>
	{/each}
</div>

{#if current}
	<section class="card p-0" aria-labelledby="wish-heading" data-testid="wishlist">
		<h2 id="wish-heading" class="flex items-baseline justify-between px-4 pt-4 text-lg font-bold">
			<span>🎁 {own ? 'Mein Wunschzettel' : `Wünsche von ${current.displayName}`}</span>
			{#if current.birthdayIn !== null && current.birthdayIn <= 60}
				<span class="text-sm font-normal text-muted">
					{current.birthdayIn === 0
						? 'Heute Geburtstag!'
						: `Geburtstag in ${current.birthdayIn} Tagen`}
				</span>
			{/if}
		</h2>
		{#if at === 'wish'}<div class="px-4 pt-3">{@render feedback(['url'])}</div>{/if}
		{#if !wishes.length}
			<p class="px-4 pt-2 text-sm font-semibold">Noch keine Wünsche.</p>
			<p class="px-4 text-sm text-muted">
				{own
					? 'Schreib auf, was du dir wünschst – mit Link und Größe, wenn es hilft.'
					: `${current.displayName} hat noch nichts aufgeschrieben. Kinder können am Tablet selbst etwas dazuschreiben.`}
			</p>
		{/if}
		<ul class="mt-2 divide-y divide-line">
			{#each wishes as w (w.id)}
				<li class="flex items-start gap-3 px-4 py-3" data-testid="wish">
					{#if own || isParent}
						<form method="POST" action="?/favorite" {@attach enhanced(from('wish', false))}>
							<input type="hidden" name="id" value={w.id} />
							<button
								class="-my-1 btn-ghost min-w-11 px-0"
								aria-pressed={w.favorite}
								aria-label="{w.title}: Herzenswunsch"
							>
								<Star
									class="size-5 {w.favorite ? 'fill-warn text-warn' : 'text-muted'}"
									aria-hidden="true"
								/>
							</button>
						</form>
					{:else if w.favorite}
						<Star class="mt-0.5 size-5 shrink-0 fill-warn text-warn" aria-label="Herzenswunsch" />
					{/if}
					<div class="min-w-0 grow">
						<p class="font-semibold break-words">{w.title}</p>
						{#if w.note}<p class="text-sm text-muted">{w.note}</p>{/if}
						<div class="flex flex-wrap items-center gap-x-3 empty:hidden">
							{#if w.url}
								<a
									class="inline-flex min-h-11 items-center gap-1 text-sm text-accent underline"
									href={w.url}
									rel="noopener noreferrer"
									target="_blank"
								>
									Ansehen<ExternalLink class="size-3.5" aria-hidden="true" />
								</a>
							{/if}
							{#if !own && w.reserved}
								<p class="text-sm font-semibold text-success" data-testid="reserved">
									{w.mine
										? 'Besorgst du'
										: w.reservedName
											? `Besorgt ${w.reservedName} (über den Link)`
											: `Besorgt ${nameOf(w.reservedBy)}`}
								</p>
							{/if}
						</div>
					</div>
					{#if own || isParent}
						<details class="shrink-0" data-testid="wish-received">
							<summary class="btn-ghost min-h-11 cursor-pointer px-3 text-sm">Bekommen?</summary>
							<form
								method="POST"
								action="?/received"
								class="mt-2 flex flex-col gap-2"
								{@attach enhanced(from('wish'))}
							>
								<input type="hidden" name="id" value={w.id} />
								<label class="text-sm">
									Von wem? (optional)
									<input
										class="input"
										name="from"
										maxlength="40"
										placeholder={w.reservedName ?? 'z. B. Oma Hilde'}
									/>
								</label>
								<button class="btn-secondary">Als bekommen markieren</button>
							</form>
						</details>
					{/if}
					{#if !own && (!w.reserved || w.mine)}
						<form method="POST" action="?/reserve" {@attach enhanced(from('wish'))}>
							<input type="hidden" name="id" value={w.id} />
							<button class="{w.mine ? 'btn-ghost' : 'btn-secondary'} px-3">
								{w.mine ? 'Doch nicht' : 'Ich besorge das'}
							</button>
						</form>
					{/if}
					{#if own || isParent}
						<form
							method="POST"
							action="?/removeWish"
							{@attach enhanced(confirmFirst('wish', `„${w.title}“ vom Zettel streichen?`))}
						>
							<input type="hidden" name="id" value={w.id} />
							<button
								class="-my-1 btn-ghost min-w-11 px-0 text-danger"
								aria-label="{w.title} löschen"
							>
								<Trash2 class="size-5" aria-hidden="true" />
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		{#if own || isParent}
			<form
				method="POST"
				action="?/wish"
				class="mt-2 grid gap-3 border-t border-line p-4 sm:grid-cols-2"
				{@attach enhanced(from('wish'))}
			>
				<input type="hidden" name="memberId" value={current.id} />
				<div class="sm:col-span-2">
					<label class="label" for="w-title">
						{own ? 'Ich wünsche mir' : `${current.displayName} wünscht sich`}
					</label>
					<input
						class="input"
						id="w-title"
						name="title"
						required
						maxlength="100"
						placeholder="z. B. Fahrrad"
						enterkeyhint="next"
					/>
				</div>
				<div>
					<label class="label" for="w-url">Link (optional)</label>
					<input
						class="input"
						id="w-url"
						name="url"
						type="url"
						maxlength="500"
						placeholder="https://"
						autocomplete="url"
						enterkeyhint="next"
						aria-invalid={(at === 'wish' && form?.field === 'url') || undefined}
						aria-describedby={at === 'wish' && form?.field === 'url' ? 'url-fehler' : undefined}
					/>
					{#if at === 'wish'}<FieldError {form} name="url" />{/if}
				</div>
				<div>
					<label class="label" for="w-note">Hinweis (optional)</label>
					<input
						class="input"
						id="w-note"
						name="note"
						maxlength="300"
						placeholder="z. B. Größe 128, in Blau"
						enterkeyhint="done"
					/>
				</div>
				<label class="flex min-h-11 items-center gap-3 sm:col-span-2">
					<input type="checkbox" name="favorite" class="size-5 rounded" />
					Herzenswunsch (steht ganz oben)
				</label>
				<div class="sm:col-span-2">
					<button class="btn-primary w-full sm:w-auto">Auf den Zettel</button>
				</div>
			</form>
		{/if}
	</section>

	{#if history.length}
		<section class="card p-0" aria-labelledby="gifts-heading" data-testid="gift-history">
			<h2 id="gifts-heading" class="px-4 pt-4 text-lg font-bold">
				🎉 {own ? 'Das hast du bekommen' : `Das hat ${current.displayName} bekommen`}
			</h2>
			{#if at === 'gifts'}<div class="px-4 pt-3">{@render feedback()}</div>{/if}
			{#each history as y (y.year)}
				<h3 class="px-4 pt-3 text-sm font-bold text-muted">{y.year}</h3>
				<ul class="divide-y divide-line">
					{#each y.gifts as g (g.id)}
						<li class="flex items-center gap-3 px-4 py-2.5" data-testid="gift">
							<span class="min-w-0 grow">
								<span class="block font-semibold">{g.title}</span>
								<span class="text-sm text-success" data-testid="gift-from">
									{receivedLabel(g.receivedFrom)} · {dayLabel(g.receivedOn!)}
								</span>
							</span>
							{#if own || isParent}
								<form method="POST" action="?/thanked" {@attach enhanced(from('gifts', false))}>
									<input type="hidden" name="id" value={g.id} />
									<button class="btn-ghost min-h-11 px-3 text-sm" aria-pressed={g.thanked}>
										{g.thanked ? '💌 bedankt' : 'Bedankt?'}
									</button>
								</form>
								<form method="POST" action="?/received" {@attach enhanced(from('gifts', false))}>
									<input type="hidden" name="id" value={g.id} />
									<button
										class="btn-ghost min-w-11 px-0 text-muted"
										aria-label="{g.title}: doch nicht bekommen"
										title="Doch nicht bekommen"
									>
										↩
									</button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/each}
			{#if thanks.length}
				<div class="border-t border-line p-4" data-testid="thanks-list">
					<p class="text-sm font-semibold">
						Noch Danke sagen: {thanks.map((t) => t.from).join(', ')}
					</p>
					{#if isParent && !own}
						<form
							method="POST"
							action="?/thanksChore"
							class="mt-2"
							{@attach enhanced(from('gifts'))}
						>
							<input type="hidden" name="memberId" value={current.id} />
							<button class="btn-secondary">
								💌 Danke-Liste als Aufgabe für {current.displayName}
							</button>
						</form>
					{/if}
				</div>
			{/if}
		</section>
	{/if}

	{#if greetings && current.birthdayIn !== null && current.birthdayIn <= 60}
		<section class="card p-0" aria-labelledby="greet-heading" data-testid="greetings">
			<h2 id="greet-heading" class="px-4 pt-4 text-lg font-bold">
				💬 Glückwünsche für {current.displayName}
			</h2>
			<p class="px-4 text-sm text-muted">
				Erscheinen am Geburtstag am Tablet – vorher sieht {current.displayName} sie nicht.
			</p>
			{#if at === 'greet'}<div class="px-4 pt-3">{@render feedback(['text'])}</div>{/if}
			<ul class="mt-2 divide-y divide-line">
				{#each greetings as g (g.id)}
					<li class="flex items-start gap-3 px-4 py-2.5" data-testid="greeting">
						<span class="min-w-0 grow">
							<span class="block break-words">„{g.text}“</span>
							<span class="text-sm text-muted">– {g.fromName}</span>
						</span>
						{#if isParent}
							<form
								method="POST"
								action="?/removeGreeting"
								{@attach enhanced(confirmFirst('greet', 'Diesen Glückwunsch löschen?'))}
							>
								<input type="hidden" name="id" value={g.id} />
								<button
									class="btn-ghost min-w-11 px-0 text-danger"
									aria-label="Glückwunsch von {g.fromName} löschen"
								>
									<Trash2 class="size-5" aria-hidden="true" />
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			<form
				method="POST"
				action="?/greet"
				class="flex flex-col gap-2 border-t border-line p-4"
				{@attach enhanced(from('greet'))}
			>
				<input type="hidden" name="memberId" value={current.id} />
				<label class="label" for="g-text">Dein Glückwunsch</label>
				<textarea
					class="input"
					id="g-text"
					name="text"
					required
					maxlength="280"
					rows="2"
					placeholder="Alles Liebe zum Geburtstag!"></textarea>
				<div><button class="btn-secondary">Glückwunsch speichern</button></div>
			</form>
		</section>
	{/if}

	{#if !own}
		<section class="card p-0" aria-labelledby="ideas-heading" data-testid="gift-ideas">
			<h2 id="ideas-heading" class="px-4 pt-4 text-lg font-bold">
				🤫 Geheime Ideen für {current.displayName}
			</h2>
			<p class="px-4 text-sm text-muted">
				Sieht {current.displayName} nicht – auch nicht am Tablet.
			</p>
			{#if at === 'ideas'}<div class="px-4 pt-3">{@render feedback()}</div>{/if}
			{#if !ideas.length}
				<p class="px-4 pt-2 text-sm text-muted">Noch keine Ideen. Was fällt euch ein?</p>
			{/if}
			<ul class="mt-2 divide-y divide-line">
				{#each ideas as i (i.id)}
					<li class="flex items-center gap-3 px-4 py-2.5" data-testid="gift-idea">
						<form method="POST" action="?/ideaDone" {@attach enhanced(from('ideas', false))}>
							<input type="hidden" name="id" value={i.id} />
							<button
								class="btn-ghost min-w-11 px-0"
								aria-pressed={i.done}
								aria-label="{i.title}: besorgt"
							>
								<span
									class="flex size-6 items-center justify-center rounded border-2 {i.done
										? 'border-success bg-success text-black'
										: 'border-line'}"
									aria-hidden="true"
								>
									{i.done ? '✓' : ''}
								</span>
							</button>
						</form>
						<span class="min-w-0 grow">
							<span class="block {i.done ? 'text-muted line-through' : 'font-semibold'}">
								{i.title}
							</span>
							<span class="text-sm text-muted">
								{i.note ? `${i.note} · ` : ''}von {nameOf(i.byMemberId)}
							</span>
						</span>
						<form
							method="POST"
							action="?/removeIdea"
							{@attach enhanced(confirmFirst('ideas', `Idee „${i.title}“ löschen?`))}
						>
							<input type="hidden" name="id" value={i.id} />
							<button class="btn-ghost min-w-11 px-0 text-danger" aria-label="{i.title} löschen">
								<Trash2 class="size-5" aria-hidden="true" />
							</button>
						</form>
					</li>
				{/each}
			</ul>
			<form
				method="POST"
				action="?/idea"
				class="flex flex-wrap items-end gap-2 border-t border-line p-4"
				{@attach enhanced(from('ideas'))}
			>
				<input type="hidden" name="forMemberId" value={current.id} />
				<div class="grow">
					<label class="label" for="i-title">Idee</label>
					<input
						class="input"
						id="i-title"
						name="title"
						required
						maxlength="100"
						placeholder="z. B. Puzzle"
						enterkeyhint="next"
					/>
				</div>
				<div class="grow">
					<label class="label" for="i-note">Hinweis (optional)</label>
					<input
						class="input"
						id="i-note"
						name="note"
						maxlength="300"
						placeholder="z. B. gesehen bei Spielwaren Kühn"
						enterkeyhint="done"
					/>
				</div>
				<button class="btn-secondary">Merken</button>
			</form>
		</section>
	{/if}
{/if}

{#snippet feedback(fields: string[] = [])}
	<FormError {form} {fields} />
	{#if form && 'saved' in form}
		<p class="alert-success" role="status">{form.saved}</p>
	{/if}
{/snippet}
