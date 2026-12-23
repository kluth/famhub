<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Star from '@lucide/svelte/icons/star';
	import { page } from '$app/state';
	import { enhanced } from '#lib/forms.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import FormError from '#lib/components/FormError.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const me = $derived(data.member?.id ?? '');
	const isParent = $derived(data.member?.role === 'parent');

	/** Wessen Zettel ist offen? (?fuer=… oder der eigene) */
	// Nur beim Öffnen aus der Adresse – nach dem Absenden steht dort ?/aktion
	let chosen = $state<string | null>(page.url.searchParams.get('fuer'));
	const current = $derived(data.people.find((p) => p.id === (chosen ?? me)) ?? data.people[0]);
	const own = $derived(current?.id === me);
	const wishes = $derived(data.wishes.filter((w) => w.memberId === current?.id));
	const ideas = $derived(data.ideas.filter((i) => i.forMemberId === current?.id));
	const nameOf = (id: string | null) => data.people.find((p) => p.id === id)?.displayName ?? '–';
	const keep =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<svelte:head><title>Wünsche · FamHub</title></svelte:head>

<h1 class="text-2xl font-bold">Wunschzettel</h1>
<p class="text-sm text-muted">
	Jeder schreibt auf, was er sich wünscht. Wer etwas besorgt, tippt „Ich besorge das“ – das sieht
	nur der Rest der Familie, nie der, der es sich wünscht. Geheime Geschenkideen sieht ebenfalls
	jeder außer der Person, für die sie sind.
</p>

<FormError {form} />
{#if form && 'saved' in form}
	<p class="alert-success" role="status">{form.saved}</p>
{/if}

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
			onclick={() => (chosen = p.id)}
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
		{#if !wishes.length}
			<p class="px-4 pt-2 text-sm text-muted">Noch keine Wünsche.</p>
		{/if}
		<ul class="mt-2 divide-y divide-line">
			{#each wishes as w (w.id)}
				<li class="flex items-start gap-3 px-4 py-3" data-testid="wish">
					{#if own || isParent}
						<form method="POST" action="?/favorite" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={w.id} />
							<button
								class="btn-ghost min-h-10 px-1.5"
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
						<Star class="mt-2 size-5 fill-warn text-warn" aria-label="Herzenswunsch" />
					{/if}
					<div class="min-w-0 grow">
						<p class="font-semibold">{w.title}</p>
						{#if w.note}<p class="text-sm text-muted">{w.note}</p>{/if}
						{#if w.url}
							<a
								class="inline-flex items-center gap-1 text-sm text-accent underline"
								href={w.url}
								rel="noopener noreferrer"
								target="_blank"
							>
								Ansehen<ExternalLink class="size-3.5" aria-hidden="true" />
							</a>
						{/if}
						{#if !own && w.reserved}
							<p class="text-sm font-semibold text-success" data-testid="reserved">
								{w.mine ? 'Besorgst du' : `Besorgt ${nameOf(w.reservedBy)}`}
							</p>
						{/if}
					</div>
					{#if !own && (!w.reserved || w.mine)}
						<form method="POST" action="?/reserve" {@attach enhanced()}>
							<input type="hidden" name="id" value={w.id} />
							<button class="{w.mine ? 'btn-ghost' : 'btn-secondary'} min-h-10 px-3 text-sm">
								{w.mine ? 'Doch nicht' : 'Ich besorge das'}
							</button>
						</form>
					{/if}
					{#if own || isParent}
						<form method="POST" action="?/removeWish" {@attach enhanced()}>
							<input type="hidden" name="id" value={w.id} />
							<button
								class="btn-ghost min-h-10 px-2 text-sm text-danger"
								aria-label="{w.title} löschen"
							>
								Löschen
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
				class="grid gap-3 border-t border-line p-4 sm:grid-cols-2"
				{@attach enhanced()}
			>
				<input type="hidden" name="memberId" value={current.id} />
				<div class="sm:col-span-2">
					<label class="label" for="w-title">
						{own ? 'Ich wünsche mir' : `${current.displayName} wünscht sich`}
					</label>
					<input class="input" id="w-title" name="title" required maxlength="100" />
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
					/>
				</div>
				<div>
					<label class="label" for="w-note">Hinweis (optional)</label>
					<input
						class="input"
						id="w-note"
						name="note"
						maxlength="300"
						placeholder="z. B. Größe 128, in Blau"
					/>
				</div>
				<label class="flex items-center gap-2 sm:col-span-2">
					<input type="checkbox" name="favorite" class="size-5 rounded" />
					Herzenswunsch (steht ganz oben)
				</label>
				<div class="sm:col-span-2"><button class="btn-primary">Auf den Zettel</button></div>
			</form>
		{/if}
	</section>

	{#if !own}
		<section class="card p-0" aria-labelledby="ideas-heading" data-testid="gift-ideas">
			<h2 id="ideas-heading" class="px-4 pt-4 text-lg font-bold">
				🤫 Geheime Ideen für {current.displayName}
			</h2>
			<p class="px-4 text-sm text-muted">
				Sieht {current.displayName} nicht – auch nicht am Tablet.
			</p>
			<ul class="mt-2 divide-y divide-line">
				{#each ideas as i (i.id)}
					<li class="flex items-center gap-3 px-4 py-2.5" data-testid="gift-idea">
						<form method="POST" action="?/ideaDone" {@attach enhanced(keep)}>
							<input type="hidden" name="id" value={i.id} />
							<button
								class="btn-ghost min-h-10 px-1.5"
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
						<form method="POST" action="?/removeIdea" {@attach enhanced()}>
							<input type="hidden" name="id" value={i.id} />
							<button
								class="btn-ghost min-h-10 px-2 text-sm text-danger"
								aria-label="{i.title} löschen"
							>
								Löschen
							</button>
						</form>
					</li>
				{/each}
			</ul>
			<form
				method="POST"
				action="?/idea"
				class="flex flex-wrap items-end gap-2 border-t border-line p-4"
				{@attach enhanced()}
			>
				<input type="hidden" name="forMemberId" value={current.id} />
				<div class="grow">
					<label class="label" for="i-title">Idee</label>
					<input class="input" id="i-title" name="title" required maxlength="100" />
				</div>
				<div class="grow">
					<label class="label" for="i-note">Hinweis (optional)</label>
					<input class="input" id="i-note" name="note" maxlength="300" />
				</div>
				<button class="btn-secondary">Merken</button>
			</form>
		</section>
	{/if}
{/if}
