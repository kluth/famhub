<script lang="ts">
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Heart from '@lucide/svelte/icons/heart';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import MessageRecorder from '#lib/components/MessageRecorder.svelte';
	import VoiceMessageList from '#lib/components/VoiceMessageList.svelte';
	import { resultText, type OutingSetting } from '#lib/together.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Tab = 'polls' | 'voice' | 'wishes' | 'outings';
	const TABS: { id: Tab; label: string }[] = [
		{ id: 'polls', label: '🗳️ Abstimmen' },
		{ id: 'voice', label: '🎙️ Nachrichten' },
		{ id: 'wishes', label: '🎁 Wünsche' },
		{ id: 'outings', label: '🌳 Ausflüge' }
	];
	const fromUrl = page.url.searchParams.get('tab') as Tab | null;
	// Nur der Einstieg: danach wählt man selbst
	// svelte-ignore state_referenced_locally
	let tab = $state<Tab>(
		fromUrl && TABS.some((t) => t.id === fromUrl)
			? fromUrl
			: data.messages.some((m) => !m.fromDevice && !m.listenedAt)
				? 'voice'
				: data.polls.some((p) => p.open)
					? 'polls'
					: 'outings'
	);

	const me = $derived(ctx.activeMember);
	const memberOf = (id: string | null) => data.members.find((m) => m.id === id);
	const parents = $derived(data.members.filter((m) => m.role === 'parent'));
	const open = $derived(data.polls.filter((p) => p.open));
	const closed = $derived(data.polls.filter((p) => !p.open).slice(0, 3));
	const percent = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
	const icon: Record<OutingSetting, string> = { outdoor: '🌳', indoor: '🏛️', any: '☂️' };
	const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;

	// Abstimmen: erst wählen, dann (falls nötig) anmelden, dann abschicken
	let voteForm = $state<HTMLFormElement>();
	let pending = $state({ pollId: '', choice: 0 });
	function choose(pollId: string, choice: number) {
		ctx.withMember(() => {
			pending = { pollId, choice };
			void tick().then(() => voteForm?.requestSubmit());
		}, 'Wer stimmt ab? Tippe unten auf dein Bild 👇');
	}

	let fanForm = $state<HTMLFormElement>();
	let fanId = $state('');
	function fan(id: string) {
		ctx.withMember(() => {
			fanId = id;
			void tick().then(() => fanForm?.requestSubmit());
		}, 'Wer will mit? Tippe unten auf dein Bild 👇');
	}

	// Wunschzettel
	let wishOf = $state<string | null>(null);
	const wishPerson = $derived(memberOf(wishOf ?? me?.id ?? null) ?? data.members[0]);
	const wishes = $derived(data.wishes.filter((w) => w.memberId === wishPerson?.id));
	const ideas = $derived(data.ideas.filter((i) => i.forMemberId === wishPerson?.id));

	// Sprachnachricht: an wen?
	let to = $state('');
</script>

<svelte:head><title>Familie · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex gap-2" role="tablist" aria-label="Familie">
		{#each TABS as t (t.id)}
			<button
				type="button"
				role="tab"
				aria-selected={tab === t.id}
				class="min-h-14 rounded-full border px-5 text-xl font-bold {tab === t.id
					? 'border-accent bg-accent-soft text-accent'
					: 'border-line text-muted'}"
				onclick={() => (tab = t.id)}
			>
				{t.label}
			</button>
		{/each}
	</div>

	<section
		class="min-h-0 grow overflow-y-auto rounded-card border border-line bg-surface p-5"
		role="tabpanel"
	>
		{#if tab === 'polls'}
			{#if !open.length}
				<p class="text-xl text-muted">Gerade gibt es nichts abzustimmen.</p>
			{/if}
			<div class="space-y-6">
				{#each open as p (p.id)}
					<div class="space-y-3" data-testid="kiosk-poll">
						<h2 class="text-3xl font-bold">{p.question}</h2>
						<div class="grid grid-cols-2 gap-3">
							{#each p.options as option, i (i)}
								<button
									type="button"
									class="relative flex min-h-20 items-center gap-3 overflow-hidden rounded-card border-2 px-5 text-left text-2xl font-bold {p.votes.some(
										(v) => v.memberId === me?.id && v.choice === i
									)
										? 'border-accent'
										: 'border-line'}"
									onclick={() => choose(p.id, i)}
								>
									<span
										class="absolute inset-y-0 left-0 bg-accent/15"
										style="width: {percent(p.tally.counts[i], p.tally.total)}%"
										aria-hidden="true"
									></span>
									<span class="relative grow">{option}</span>
									<span class="relative flex -space-x-2">
										{#each p.votes.filter((v) => v.choice === i) as v (v.memberId)}
											{#if memberOf(v.memberId)}<Avatar
													member={memberOf(v.memberId)!}
													size="sm"
												/>{/if}
										{/each}
									</span>
								</button>
							{/each}
						</div>
						<p class="text-lg text-muted">
							Noch nicht abgestimmt:
							{data.members
								.filter((m) => !p.votes.some((v) => v.memberId === m.id))
								.map((m) => m.displayName)
								.join(', ') || 'niemand'}
						</p>
					</div>
				{/each}
				{#if closed.length}
					<div class="space-y-2 border-t border-line pt-4">
						<h2 class="text-xl font-bold text-muted">Ergebnisse</h2>
						{#each closed as p (p.id)}
							<p class="text-xl" data-testid="kiosk-poll-result">
								<span class="text-muted">{p.question}</span> – {resultText(p.options, p.tally)}
							</p>
						{/each}
					</div>
				{/if}
			</div>
		{:else if tab === 'voice'}
			<div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6">
				<div class="space-y-4">
					<h2 class="text-2xl font-bold">Nachricht schicken</h2>
					<div class="flex flex-wrap gap-2" role="radiogroup" aria-label="An wen?">
						<button
							type="button"
							role="radio"
							aria-checked={to === ''}
							class="min-h-14 rounded-full border px-4 text-lg font-bold {to === ''
								? 'border-accent bg-accent-soft'
								: 'border-line'}"
							onclick={() => (to = '')}
						>
							An alle Eltern
						</button>
						{#each parents as p (p.id)}
							<button
								type="button"
								role="radio"
								aria-checked={to === p.id}
								class="flex min-h-14 items-center gap-2 rounded-full border px-3 text-lg font-bold {to ===
								p.id
									? 'border-accent bg-accent-soft'
									: 'border-line'}"
								onclick={() => (to = p.id)}
							>
								<Avatar member={p} size="sm" />{p.displayName}
							</button>
						{/each}
					</div>
					{#if me}
						<MessageRecorder
							endpoint="/kiosk/messages/send"
							{to}
							big
							label="{me.displayName} spricht"
							onsent={async () => {
								ctx.notify('Geschickt! 📨');
								await invalidateAll();
							}}
							onfail={(text: string) => ctx.notify(text)}
						/>
					{:else}
						<button
							type="button"
							class="btn-primary min-h-16 px-6 text-xl"
							onclick={() => ctx.withMember(() => {}, 'Wer spricht? Tippe unten auf dein Bild 👇')}
						>
							Wer spricht?
						</button>
					{/if}
					<p class="text-muted">Antippen, sprechen, nochmal antippen. Höchstens 2 Minuten.</p>
				</div>
				<div class="space-y-3">
					<h2 class="text-2xl font-bold">Nachrichten</h2>
					<VoiceMessageList
						messages={data.messages}
						people={data.members}
						timezone={data.family.timezone}
						viewerId={me?.id ?? null}
						big
					/>
				</div>
			</div>
		{:else if tab === 'wishes'}
			<div class="mb-4 flex flex-wrap gap-2">
				{#each data.members as m (m.id)}
					<button
						type="button"
						class="flex min-h-14 items-center gap-2 rounded-full border px-3 text-lg font-bold {wishPerson?.id ===
						m.id
							? 'border-accent bg-accent-soft'
							: 'border-line'}"
						aria-pressed={wishPerson?.id === m.id}
						onclick={() => (wishOf = m.id)}
						data-testid="wish-person-{m.displayName}"
					>
						<Avatar member={m} size="sm" />{m.displayName}
					</button>
				{/each}
			</div>
			{#if wishPerson}
				<h2 class="mb-3 text-2xl font-bold">🎁 Wünsche von {wishPerson.displayName}</h2>
				{#if !wishes.length}<p class="text-xl text-muted">Noch keine Wünsche.</p>{/if}
				<ul class="grid grid-cols-2 gap-3">
					{#each wishes as w (w.id)}
						<li
							class="flex items-center gap-3 rounded-card border border-line p-4"
							data-testid="kiosk-wish"
						>
							<span class="text-2xl" aria-hidden="true">{w.favorite ? '⭐' : '🎁'}</span>
							<span class="min-w-0 grow">
								<span class="block text-xl font-bold">{w.title}</span>
								{#if w.note}<span class="text-muted">{w.note}</span>{/if}
							</span>
							{#if me && me.id !== w.memberId && (!w.reserved || w.mine)}
								<form method="POST" action="?/reserve" {@attach enhanced(kioskSubmit(ctx))}>
									<input type="hidden" name="id" value={w.id} />
									<button class="btn-secondary min-h-12 px-3">
										{w.mine ? 'Doch nicht' : 'Ich besorge das'}
									</button>
								</form>
							{:else if me && me.id !== w.memberId && w.reserved}
								<span class="font-semibold text-success">wird besorgt</span>
							{/if}
						</li>
					{/each}
				</ul>
				{#if me && me.id === wishPerson.id}
					<form
						method="POST"
						action="?/wish"
						class="mt-4 flex gap-2"
						{@attach enhanced(kioskSubmit(ctx, () => ctx.notify('Auf deinem Wunschzettel! ⭐')))}
					>
						<label class="sr-only" for="kiosk-wish">Ich wünsche mir</label>
						<input
							class="input grow text-xl"
							id="kiosk-wish"
							name="title"
							required
							maxlength="100"
							placeholder="Ich wünsche mir …"
						/>
						<button class="btn-primary px-6 text-xl">Dazu</button>
					</form>
				{/if}
				{#if me && me.id !== wishPerson.id && ideas.length}
					<h3 class="mt-6 mb-2 text-xl font-bold">🤫 Geheime Ideen</h3>
					<ul class="space-y-1 text-xl">
						{#each ideas as i (i.id)}
							<li class={i.done ? 'text-muted line-through' : ''}>{i.title}</li>
						{/each}
					</ul>
				{/if}
				{#if !me}
					<p class="mt-4 text-muted">
						Wer sich anmeldet, kann Wünsche dazuschreiben oder besorgen.
					</p>
				{/if}
			{/if}
		{:else}
			{#if !data.outings.length}
				<p class="text-xl text-muted">Noch keine Ausflugsideen – die kommen in der App dazu.</p>
			{/if}
			<ul class="grid grid-cols-2 gap-3">
				{#each data.outings as o (o.id)}
					<li
						class="flex items-center gap-3 rounded-card border p-4 {data.tip?.id === o.id
							? 'border-accent bg-accent-soft'
							: 'border-line'}"
						data-testid="kiosk-outing"
					>
						<span class="text-4xl" aria-hidden="true">{icon[o.setting as OutingSetting]}</span>
						<span class="min-w-0 grow">
							<span class="block text-xl font-bold">{o.title}</span>
							<span class="text-muted">
								{[
									data.tip?.id === o.id
										? `Tipp fürs Wochenende${data.tip.weather ? ` ${data.tip.weather.icon}` : ''}`
										: null,
									o.place,
									o.endOn ? `bis ${de(o.endOn)}` : null
								]
									.filter(Boolean)
									.join(' · ')}
							</span>
						</span>
						<button
							type="button"
							class="flex min-h-14 items-center gap-1 rounded-full border border-line px-3"
							aria-label="{o.title}: will ich ({o.fans.length})"
							aria-pressed={!!me && o.fans.includes(me.id)}
							onclick={() => fan(o.id)}
						>
							<Heart
								class="size-6 {me && o.fans.includes(me.id)
									? 'fill-danger text-danger'
									: 'text-muted'}"
								aria-hidden="true"
							/>
							<span class="flex -space-x-2">
								{#each o.fans as f (f)}
									{#if memberOf(f)}<Avatar member={memberOf(f)!} size="sm" />{/if}
								{/each}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<form
	method="POST"
	action="?/vote"
	class="hidden"
	bind:this={voteForm}
	{@attach enhanced(kioskSubmit(ctx, () => ctx.notify('Abgestimmt! ✔')))}
>
	<input type="hidden" name="pollId" value={pending.pollId} />
	<input type="hidden" name="choice" value={pending.choice} />
</form>
<form
	method="POST"
	action="?/fan"
	class="hidden"
	bind:this={fanForm}
	{@attach enhanced(kioskSubmit(ctx))}
>
	<input type="hidden" name="id" value={fanId} />
</form>
