<script lang="ts">
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Heart from '@lucide/svelte/icons/heart';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import KioskEmpty from '#lib/components/KioskEmpty.svelte';
	import MessageRecorder from '#lib/components/MessageRecorder.svelte';
	import VoiceMessageList from '#lib/components/VoiceMessageList.svelte';
	import { resultText, voicePlayableBy, type OutingSetting } from '#lib/together.js';
	import { ABSENCE_REASONS, type AbsenceReason } from '#lib/escort.js';
	import { isoWeekday } from '#lib/chores/schedule.js';
	import type { SubmitFunction } from '$app/forms';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Tab = 'polls' | 'voice' | 'wishes' | 'outings' | 'away';
	const TABS: { id: Tab; label: string }[] = [
		{ id: 'polls', label: '🗳️ Abstimmen' },
		{ id: 'voice', label: '🎙️ Nachrichten' },
		{ id: 'wishes', label: '🎁 Wünsche' },
		{ id: 'outings', label: '🌳 Ausflüge' },
		{ id: 'away', label: '🤒 Fällt aus' }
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
	type VoiceMsg = { fromMemberId: string | null; fromDevice: boolean; toMemberId: string | null };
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
	/** Angetippte Antwort: sofort markiert, bis die Stimme gezählt ist */
	let voting = $state<string | null>(null);
	function choose(pollId: string, choice: number) {
		ctx.withMember(
			() => {
				pending = { pollId, choice };
				voting = `${pollId}:${choice}`;
				void tick().then(() => voteForm?.requestSubmit());
			},
			'Wer stimmt ab? Tippe unten auf dein Bild 👇',
			{ once: true }
		);
	}

	/** Wie `kioskSubmit`, hebt danach aber die Markierung der Antwort auf */
	function voteSubmit(): SubmitFunction {
		const inner = kioskSubmit(ctx, () => ctx.notify('Abgestimmt! ✔'));
		return (input) => {
			const after = inner(input);
			return async (opts) => {
				try {
					if (typeof after === 'function') await after(opts);
				} finally {
					voting = null;
				}
			};
		};
	}

	let fanForm = $state<HTMLFormElement>();
	let fanId = $state('');
	function fan(id: string) {
		ctx.withMember(
			() => {
				fanId = id;
				void tick().then(() => fanForm?.requestSubmit());
			},
			'Wer will mit? Tippe unten auf dein Bild 👇',
			{ once: true }
		);
	}

	// Wunschzettel
	let wishOf = $state<string | null>(null);
	/** Ohne Auswahl: die eigene Liste, sonst die erste mit Wünschen (Kinder zuerst) */
	const firstWithWishes = $derived(
		[...data.members]
			.sort((a, b) => Number(a.role === 'parent') - Number(b.role === 'parent'))
			.find((m) => data.wishes.some((w) => w.memberId === m.id))
	);
	const wishPerson = $derived(
		memberOf(wishOf ?? me?.id ?? null) ?? firstWithWishes ?? data.members[0]
	);
	const wishCount = (id: string) => data.wishes.filter((w) => w.memberId === id).length;
	const wishes = $derived(data.wishes.filter((w) => w.memberId === wishPerson?.id));
	const ideas = $derived(data.ideas.filter((i) => i.forMemberId === wishPerson?.id));

	// Sprachnachricht: an wen?
	let to = $state('');

	// Fällt aus: Kind und Grund antippen, dann die Dauer – eintragen dürfen nur Eltern
	const children = $derived(data.members.filter((m) => m.role === 'child'));
	const absenceOf = (id: string) => data.absences.find((a) => a.memberId === id) ?? null;
	const reasonOf = (reason: string) =>
		ABSENCE_REASONS[reason as AbsenceReason] ?? ABSENCE_REASONS.off;
	const weekday = $derived(isoWeekday(data.today));
	/** Dauer: bis zu welchem Tag ab heute */
	const spans = $derived([
		{ to: 0, label: 'Nur heute' },
		{ to: 1, label: 'Heute und morgen' },
		// „Bis Freitag“ nur Montag bis Mittwoch – donnerstags ist das „heute und morgen“
		...(weekday <= 3 ? [{ to: 5 - weekday, label: 'Bis Freitag' }] : []),
		{ to: 12 - weekday, label: 'Bis nächsten Freitag' }
	]);
	let awayPick = $state<{ memberId: string; reason: AbsenceReason } | null>(null);
	let awayForm = $state<HTMLFormElement>();
	let awayFields = $state({ memberId: '', reason: '', to: 0, action: '?/absence' });
	function awaySubmit(fields: typeof awayFields, prompt: string) {
		ctx.withMember(
			() => {
				awayFields = fields;
				void tick().then(() => awayForm?.requestSubmit());
			},
			prompt,
			{ once: true }
		);
	}
	const until = (a: { fromDay: string; toDay: string }) =>
		a.toDay === data.today
			? 'heute'
			: a.fromDay > data.today
				? `${de(a.fromDay)}–${de(a.toDay)}`
				: `bis ${de(a.toDay)}`;
</script>

<svelte:head><title>Familie · FamHub</title></svelte:head>

<div class="flex min-h-0 grow flex-col gap-4">
	<div class="flex gap-2">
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
		<a
			href="/kiosk/spiele"
			class="ml-auto flex min-h-14 items-center gap-2 rounded-full bg-tile-purple px-5 text-xl font-bold text-on-tile"
			data-testid="party-open"
		>
			<span aria-hidden="true">🎲</span> Spieleabend
		</a>
	</div>

	<section
		class="min-h-0 grow overflow-y-auto rounded-card border border-line bg-surface p-5"
		role="tabpanel"
	>
		{#if tab === 'away'}
			<p class="mb-4 text-lg text-muted">
				Krank, Urlaub oder Kita zu? Dann muss niemand bringen oder abholen. Eintragen können Mama
				oder Papa.
			</p>
			<ul class="space-y-3" data-testid="kiosk-away">
				{#each children as child (child.id)}
					<li
						class="flex flex-wrap items-center gap-3 rounded-card border border-line bg-raised p-4"
					>
						<Avatar member={child} size="md" />
						<span class="min-w-0 grow text-2xl font-bold">{child.displayName}</span>
						{#if absenceOf(child.id)}
							{@render absentRow(child, absenceOf(child.id)!)}
						{:else}
							{#each Object.entries(ABSENCE_REASONS) as [reason, r] (reason)}
								<button
									type="button"
									class="btn-secondary min-h-14 px-4 text-lg"
									onclick={() =>
										(awayPick = { memberId: child.id, reason: reason as AbsenceReason })}
								>
									{r.icon}
									{r.label}
								</button>
							{/each}
						{/if}
					</li>
				{:else}
					<li><KioskEmpty icon="👶" title="Noch keine Kinder eingetragen" app="Familie" /></li>
				{/each}
			</ul>
		{:else if tab === 'polls'}
			{#if !open.length}
				<KioskEmpty
					icon="🗳️"
					title="Gerade gibt es nichts abzustimmen."
					text="Fragen an alle stellen Mama oder Papa."
					app="Familie › Abstimmen"
					size={closed.length ? 'sm' : 'md'}
				/>
			{/if}
			<div class="space-y-6">
				{#each open as p (p.id)}
					<div class="space-y-3" data-testid="kiosk-poll">
						<h2 class="text-3xl font-bold">{p.question}</h2>
						<div class="grid grid-cols-2 gap-3">
							{#each p.options as option, i (i)}
								<button
									type="button"
									class="relative flex min-h-24 items-center gap-3 overflow-hidden rounded-card border-2 px-5 text-left text-2xl font-bold transition-transform active:scale-[0.98] {p.votes.some(
										(v) => v.memberId === me?.id && v.choice === i
									) || voting === `${p.id}:${i}`
										? 'border-accent'
										: 'border-line'} {voting === `${p.id}:${i}` ? 'animate-pulse' : ''}"
									onclick={() => choose(p.id, i)}
								>
									<span
										class="absolute inset-y-0 left-0 bg-accent/15"
										style="width: {percent(p.tally.counts[i], p.tally.total)}%"
										aria-hidden="true"
									></span>
									<span class="relative grow break-words hyphens-auto">{option}</span>
									<span class="relative flex -space-x-2">
										{#each p.votes.filter((v) => v.choice === i && v.memberId) as v, n (n)}
											{#if memberOf(v.memberId)}<Avatar
													member={memberOf(v.memberId)!}
													size="sm"
												/>{/if}
										{/each}
									</span>
									<!-- Kinderstimmen nur gezählt, nie mit Namen (P18) -->
									{#if p.votes.some((v) => v.choice === i && !v.memberId)}
										<span class="relative text-xl text-muted">
											🧒 {p.votes.filter((v) => v.choice === i && !v.memberId).length}
										</span>
									{/if}
								</button>
							{/each}
						</div>
						<div class="flex items-center gap-3">
							<span class="flex -space-x-2" aria-hidden="true">
								{#each data.members.filter((m) => !p.voters.includes(m.id)) as m (m.id)}
									<Avatar member={m} size="sm" />
								{/each}
							</span>
							<p class="text-xl text-muted">
								Noch nicht abgestimmt:
								{data.members
									.filter((m) => !p.voters.includes(m.id))
									.map((m) => m.displayName)
									.join(', ') || 'niemand'}
							</p>
						</div>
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
						canPlay={(m: VoiceMsg) => voicePlayableBy(m, me ?? null)}
						onlocked={(m: VoiceMsg) => {
							const rcpt = data.members.find((p) => p.id === m.toMemberId);
							ctx.withMember(
								() => {},
								rcpt
									? `Nur für ${rcpt.displayName} – ${rcpt.displayName}, tippe unten auf dein Bild 👇`
									: 'Nur für Mama und Papa – bitte unten aufs Bild tippen 👇'
							);
						}}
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
						{#if wishCount(m.id)}<span class="count">{wishCount(m.id)}</span>{/if}
					</button>
				{/each}
			</div>
			{#if wishPerson}
				<h2 class="mb-3 text-2xl font-bold">🎁 Wünsche von {wishPerson.displayName}</h2>
				{#if !wishes.length}
					<KioskEmpty
						icon="🎁"
						title="Noch keine Wünsche."
						text={me?.id === wishPerson.id
							? 'Schreib unten auf, was du dir wünschst.'
							: `${wishPerson.displayName} kann sich am Tablet oder in der App etwas wünschen.`}
						size="sm"
					/>
				{/if}
				<ul class="grid grid-cols-2 gap-3">
					{#each wishes as w (w.id)}
						<li
							class="flex items-center gap-3 rounded-card border border-line p-4"
							data-testid="kiosk-wish"
						>
							<span class="text-2xl" aria-hidden="true">{w.favorite ? '⭐' : '🎁'}</span>
							<span class="min-w-0 grow">
								<span class="block text-xl font-bold break-words hyphens-auto">{w.title}</span>
								{#if w.note}<span class="text-lg text-muted">{w.note}</span>{/if}
							</span>
							{#if me && me.id !== w.memberId && (!w.reserved || w.mine)}
								<form method="POST" action="?/reserve" {@attach enhanced(kioskSubmit(ctx))}>
									<input type="hidden" name="id" value={w.id} />
									<button class="btn-secondary min-h-14 px-4 text-lg">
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
							class="input min-h-14 grow text-xl"
							id="kiosk-wish"
							name="title"
							required
							maxlength="100"
							placeholder="Ich wünsche mir …"
						/>
						<button class="btn-primary min-h-14 px-7 text-xl">
							<span aria-hidden="true">⭐</span>Dazu
						</button>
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
					<p class="mt-4 text-lg text-muted">
						<span aria-hidden="true">👇</span> Wer sich unten anmeldet, kann Wünsche dazuschreiben oder
						besorgen.
					</p>
				{/if}
			{/if}
		{:else}
			{#if !data.outings.length}
				<KioskEmpty
					icon="🌳"
					title="Noch keine Ausflugsideen."
					text="Ideen fürs Wochenende sammeln Mama oder Papa – hier tippt ihr dann auf ♥."
					app="Familie › Ausflüge"
				/>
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
							<span class="block text-xl font-bold break-words hyphens-auto">{o.title}</span>
							<span class="text-lg text-muted">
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

{#snippet absentRow(child: (typeof data.members)[number], a: (typeof data.absences)[number])}
	<span class="text-xl font-semibold" data-testid="away-status">
		{#if me || a.reason !== 'sick'}
			{reasonOf(a.reason).icon}
			{reasonOf(a.reason).label} · {until(a)}
		{:else}
			<!-- Krank ist privat: ohne Anmeldung nur „nicht da“ -->
			🏠 nicht da · {until(a)}
		{/if}
	</span>
	<button
		type="button"
		class="btn-secondary min-h-14 px-4 text-lg"
		onclick={() =>
			awaySubmit(
				{ memberId: child.id, reason: '', to: 0, action: '?/present' },
				'Mama oder Papa: tippt unten auf euer Bild 👇'
			)}
	>
		Wieder da
	</button>
{/snippet}

{#if awayPick}
	{@render awayDialog(awayPick)}
{/if}

{#snippet awayDialog(pick: { memberId: string; reason: AbsenceReason })}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Wie lange?">
		<div class="w-[34rem] space-y-6 panel p-8 text-center">
			<p class="text-7xl" aria-hidden="true">{reasonOf(pick.reason).icon}</p>
			<p class="text-2xl font-semibold">
				{memberOf(pick.memberId)?.displayName} – {reasonOf(pick.reason).label}. Wie lange?
			</p>
			<div class="grid gap-3">
				{#each spans as span (span.to)}
					<button
						type="button"
						class="btn-primary min-h-14 text-xl"
						onclick={() => {
							// Erst merken, dann schließen – `pick` hängt am Dialog
							const fields = {
								memberId: pick.memberId,
								reason: pick.reason,
								to: span.to,
								action: '?/absence'
							};
							awayPick = null;
							awaySubmit(fields, 'Mama oder Papa: tippt unten auf euer Bild 👇');
						}}
					>
						{span.label}
					</button>
				{/each}
				<button type="button" class="btn-ghost min-h-14 text-xl" onclick={() => (awayPick = null)}>
					Abbrechen
				</button>
			</div>
		</div>
	</div>
{/snippet}

<form
	method="POST"
	action={awayFields.action}
	class="hidden"
	bind:this={awayForm}
	{@attach enhanced(
		kioskSubmit(ctx, (result) =>
			ctx.notify(
				result?.present
					? 'Schön, wieder da! ✔'
					: 'Eingetragen – niemand muss bringen oder abholen. ✔'
			)
		)
	)}
>
	<input type="hidden" name="memberId" value={awayFields.memberId} />
	<input type="hidden" name="reason" value={awayFields.reason} />
	<input type="hidden" name="to" value={awayFields.to} />
</form>

<form
	method="POST"
	action="?/vote"
	class="hidden"
	bind:this={voteForm}
	{@attach enhanced(voteSubmit())}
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
