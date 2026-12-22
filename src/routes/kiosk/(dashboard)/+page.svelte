<script lang="ts">
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Pin from '@lucide/svelte/icons/pin';
	import Plus from '@lucide/svelte/icons/plus';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import { sleepLabel, specialTitle } from '#lib/special-days.js';
	import { SLOT_LABELS } from '#lib/meals.js';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Note from '#lib/components/Note.svelte';
	import NoteComposer from '#lib/components/NoteComposer.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import WastePanel from '#lib/components/WastePanel.svelte';
	import MorningBoard from '#lib/components/MorningBoard.svelte';
	import { invalidate } from '$app/navigation';
	import { inWindow } from '#lib/morning.js';
	import { localTime } from '#lib/time.js';
	import { liveKey } from '#lib/live-topics.js';
	import { addDays } from '#lib/chores/schedule.js';
	import { eventColor, groupByDay, timeLabel } from '#lib/calendar/view.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ctx = kiosk();

	type Post = (typeof data.posts)[number];

	let composing = $state(false);
	let now = $state(new Date());
	/** „Übersicht“ gedrückt: bis morgen nicht wieder in die Morgenansicht */
	let morningClosed = $state<string | null>(null);
	let openPostId = $state<string | null>(null);

	const activeMember = $derived(ctx.activeMember);
	const eventsByDay = $derived(
		groupByDay(data.events, [data.today, addDays(data.today, 1)], data.family.timezone)
	);
	const openPost = $derived(data.posts.find((p) => p.id === openPostId) ?? null);

	const showMorning = $derived(
		morningClosed !== data.morning.day &&
			inWindow(data.morning.window, localTime(now, data.family.timezone)) &&
			data.morning.children.some((c) => c.leaveAt)
	);

	$effect(() => {
		const tick = setInterval(() => (now = new Date()), 10_000);
		return () => clearInterval(tick);
	});

	async function toggleMorning(memberId: string, kind: 'steps' | 'packed', key: string) {
		try {
			await fetch('/kiosk/morning', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ toggle: kind, memberId, key })
			});
		} finally {
			await invalidate(liveKey('morning'));
		}
	}

	// Bei automatischer Abmeldung offene Dialoge schließen
	$effect(() => {
		if (!activeMember) composing = false;
	});

	function startCompose() {
		ctx.withMember(() => (composing = true), 'Wer schreibt? Tippe unten auf dein Bild 👇');
	}

	function memberOf(id: string | null) {
		return data.members.find((m) => m.id === id) ?? null;
	}

	function canDelete(post: Post) {
		return (
			!!activeMember && (activeMember.role === 'parent' || post.author?.id === activeMember.id)
		);
	}
</script>

{#if showMorning}
	<MorningBoard
		morning={data.morning}
		members={data.members}
		{now}
		ontoggle={toggleMorning}
		onclose={() => (morningClosed = data.morning.day)}
	/>
{:else}
	<div class="grid min-h-0 grow grid-cols-3 grid-rows-[minmax(0,1fr)] gap-5">
		<section
			class="flex min-h-0 flex-col gap-4 overflow-y-auto rounded-card border border-line bg-surface p-5"
			aria-labelledby="today-heading"
		>
			<h2 id="today-heading" class="sr-only">Heute</h2>
			<WeatherCard weather={data.weather} locationName={data.family.locationName} variant="kiosk" />
			<a href="/kiosk/calendar" class="block shrink-0" data-testid="today-events">
				{#each [data.today, addDays(data.today, 1)] as day (day)}
					{@render dayEvents(day, eventsByDay.get(day) ?? [])}
				{/each}
			</a>
			{#if data.pickupDays.length}
				<section
					class="shrink-0 rounded-control border-2 px-4 py-3 {data.waste
						? 'border-warn bg-warn-soft'
						: 'border-line bg-raised'}"
					data-testid="waste-card"
				>
					<WastePanel hint={data.waste} days={data.pickupDays} today={data.today} variant="kiosk" />
				</section>
			{/if}
			{#if data.pickupsToday.length}
				<section
					class="shrink-0 rounded-control border border-line bg-raised px-3 py-2"
					aria-label="Heute abholen"
					data-testid="today-pickups"
				>
					<p class="text-sm font-bold text-accent">🏠 Heute abholen</p>
					<ul>
						{#each data.pickupsToday as p (p.memberId)}
							<li class="text-lg {p.status === 'open' ? 'font-semibold text-danger' : ''}">
								{memberOf(p.memberId)?.displayName}:
								{p.status === 'open' ? 'noch offen!' : memberOf(p.escortId)?.displayName}{p.time
									? ` · ${p.time}`
									: ''}
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			{#if data.meal}
				<a
					href="/kiosk/meals"
					class="flex shrink-0 items-center gap-3 rounded-control border border-line bg-raised px-3 py-2 active:bg-overlay"
					data-testid="today-meal"
				>
					<span class="text-2xl" aria-hidden="true">{data.meal.icon}</span>
					<span class="min-w-0 grow">
						<span class="block text-sm font-bold text-accent">
							Heute {SLOT_LABELS[data.meal.slot]}:
						</span>
						<span class="block text-lg font-semibold break-words hyphens-auto">
							{data.meal.title}
						</span>
					</span>
				</a>
			{/if}
			{#if data.special.length > 0}
				<ul class="shrink-0 space-y-2" aria-label="Bald">
					{#each data.special as day (day.key)}
						<li
							class="flex items-center gap-3 rounded-control border px-3 py-2 {day.days === 0
								? 'border-warn/50 bg-warn-soft'
								: 'border-line bg-raised'}"
							data-testid="special-chip"
						>
							<span class="text-2xl" aria-hidden="true">{day.icon}</span>
							<span class="min-w-0 grow font-semibold break-words hyphens-auto">
								{specialTitle(day)}
							</span>
							<span class="shrink-0 text-muted">{sleepLabel(day.days)}</span>
						</li>
					{/each}
				</ul>
			{/if}
			{#if data.turns.length}
				<section
					class="shrink-0 rounded-control border border-line bg-raised px-3 py-2"
					aria-labelledby="turns-heading"
					data-testid="turns"
				>
					<h3 id="turns-heading" class="text-sm font-bold text-accent">🙋 Wer ist dran?</h3>
					<ul class="divide-y divide-line">
						{#each data.turns.slice(0, 4) as turn (turn.id)}
							{@render turnRow(turn, memberOf(turn.current), memberOf(turn.next))}
						{/each}
					</ul>
				</section>
			{/if}
			<a
				href="/kiosk/chores"
				class="mt-auto block shrink-0 rounded-control border border-line bg-raised p-4 active:bg-overlay"
				data-testid="chores-summary"
			>
				<p class="mb-2 flex items-center gap-2 text-lg font-bold">
					<ListChecks class="size-5 text-accent" aria-hidden="true" />Aufgaben
				</p>
				{#if data.chores.total === 0}
					<p class="text-muted">Heute nichts zu tun.</p>
				{:else if data.chores.open.length === 0}
					<p class="text-lg font-bold text-success">Alles erledigt!</p>
				{:else}
					<ul class="flex flex-wrap gap-3">
						{#each data.chores.open as entry (entry.memberId)}
							{@render openEntry(entry.count, memberOf(entry.memberId))}
						{/each}
					</ul>
				{/if}
				{#if data.jar}
					<p class="mt-2 text-sm text-muted tabular-nums" data-testid="home-jar">
						🫙 Familien-Glas {data.jar.icon}: {data.jar.full
							? 'voll! 🎉'
							: `${data.jar.progress} / ${data.jar.goal}`}
					</p>
				{/if}
			</a>
		</section>

		<section
			class="col-span-2 flex min-h-0 flex-col rounded-card border border-line bg-surface p-5"
			aria-labelledby="board-heading"
		>
			<div class="mb-4 flex items-center justify-between">
				<h2 id="board-heading" class="flex items-center gap-2.5 text-2xl font-bold">
					<StickyNote class="size-6 text-accent" aria-hidden="true" />Pinnwand
				</h2>
				<button
					type="button"
					class="btn-primary min-h-14 px-6 text-xl"
					onclick={startCompose}
					aria-label="Neue Notiz"
				>
					<Plus class="size-6" aria-hidden="true" />Notiz
				</button>
			</div>
			{#if data.posts.length === 0}
				<p class="m-auto text-xl text-muted">Noch keine Nachrichten – schreib die erste!</p>
			{:else}
				<div class="grid min-h-0 grid-cols-2 content-start gap-4 overflow-y-auto p-1">
					{#each data.posts as post (post.id)}
						<Note
							{post}
							timezone={data.family.timezone}
							size="lg"
							onclick={() => (openPostId = post.id)}
						/>
					{/each}
				</div>
			{/if}
		</section>
	</div>
{/if}

{#snippet turnRow(
	turn: (typeof data.turns)[number],
	current: ReturnType<typeof memberOf>,
	next: ReturnType<typeof memberOf>
)}
	<li class="flex items-center gap-2 py-1.5" data-testid="turn">
		<span class="text-2xl" aria-hidden="true">{turn.icon}</span>
		<span class="min-w-0 grow">
			<span class="block text-sm leading-tight text-muted">{turn.title}</span>
			<span class="flex items-center gap-1.5 text-lg font-bold">
				{#if current}<Avatar member={current} size="sm" />{/if}
				<span data-testid="turn-current">{current?.displayName ?? '–'}</span>
			</span>
		</span>
		{#if turn.canUndo}
			<form method="POST" action="?/undoTurn" {@attach enhanced(kioskSubmit(ctx))}>
				<input type="hidden" name="id" value={turn.id} />
				<button
					class="btn-ghost min-h-12 px-3"
					aria-label="{turn.title}: zurücknehmen"
					title="Zurücknehmen"
				>
					<Undo2 class="size-5" aria-hidden="true" />
				</button>
			</form>
		{/if}
		{#if next && turn.mode === 'manual'}
			<form method="POST" action="?/turn" {@attach enhanced(kioskSubmit(ctx))}>
				<input type="hidden" name="id" value={turn.id} />
				<input type="hidden" name="expect" value={turn.current ?? ''} />
				<button
					class="btn-secondary min-h-12 px-3"
					aria-label="{turn.title}: weiter zu {next.displayName}"
				>
					Weiter <span aria-hidden="true">→</span>
				</button>
			</form>
		{/if}
	</li>
{/snippet}

{#snippet dayEvents(day: string, list: typeof data.events)}
	<p class="mt-3 mb-1.5 eyebrow">{day === data.today ? 'Heute' : 'Morgen'}</p>
	{#if list.length === 0}
		<p class="text-muted">{day === data.today ? 'Keine Termine.' : 'Nichts geplant.'}</p>
	{:else}
		<ul class="space-y-1.5">
			{#each list.slice(0, day === data.today ? 5 : 3) as e (e.id)}
				<li class="flex items-center gap-2">
					<span
						class="size-3 shrink-0 rounded-full"
						style="background: {eventColor(e, data.members)}"
					></span>
					<span class="w-28 shrink-0 text-sm whitespace-nowrap text-muted tabular-nums">
						{timeLabel(e, day, data.family.timezone)}
					</span>
					<span class="min-w-0 text-lg break-words hyphens-auto">{e.title}</span>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet openEntry(count: number, m: ReturnType<typeof memberOf>)}
	<li class="flex items-center gap-2">
		{#if m}
			<Avatar member={m} size="sm" />
		{:else}
			<span
				class="inline-flex size-8 items-center justify-center rounded-full bg-overlay text-sm font-bold"
				aria-hidden="true"
			>
				?
			</span>
		{/if}
		<span class="text-lg">{count} offen</span>
	</li>
{/snippet}

{#if composing && activeMember}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Neue Notiz">
		<form
			method="POST"
			action="?/createPost"
			class="w-[44rem] space-y-5 panel p-8"
			{@attach enhanced(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') composing = false;
			})}
		>
			<div class="flex items-center gap-3">
				<Avatar member={activeMember} size="md" />
				<h2 class="text-2xl font-bold">Neue Notiz von {activeMember.displayName}</h2>
			</div>
			<NoteComposer large />
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (composing = false)}
				>
					Abbrechen
				</button>
				<button class="btn-primary min-h-14 px-7 text-xl"> Anheften </button>
			</div>
		</form>
	</div>
{/if}

{#if openPost}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Notiz">
		<div class="w-[40rem] space-y-5 panel p-8">
			<Note post={openPost} timezone={data.family.timezone} size="lg" />
			<div class="flex flex-wrap justify-end gap-3">
				{#if activeMember?.role === 'parent'}
					<form method="POST" action="?/pinPost" {@attach enhanced(kioskSubmit(ctx))}>
						<input type="hidden" name="id" value={openPost.id} />
						<input type="hidden" name="pinned" value={String(!openPost.pinned)} />
						<button class="btn-secondary min-h-14 px-6 text-xl">
							<Pin class="size-5" aria-hidden="true" />{openPost.pinned ? 'Lösen' : 'Anheften'}
						</button>
					</form>
				{/if}
				{#if canDelete(openPost)}
					<form
						method="POST"
						action="?/deletePost"
						{@attach enhanced(kioskSubmit(ctx, () => (openPostId = null)))}
					>
						<input type="hidden" name="id" value={openPost.id} />
						<button class="btn-danger min-h-14 px-6 text-xl">
							<Trash2 class="size-5" aria-hidden="true" />Löschen
						</button>
					</form>
				{:else if !activeMember}
					<p class="mr-auto self-center text-muted">Zum Löschen zuerst unten anmelden.</p>
				{/if}
				<button
					type="button"
					class="btn-primary min-h-14 px-7 text-xl"
					onclick={() => (openPostId = null)}
				>
					Schließen
				</button>
			</div>
		</div>
	</div>
{/if}
