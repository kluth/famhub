<script lang="ts">
	import Pin from '@lucide/svelte/icons/pin';
	import Plus from '@lucide/svelte/icons/plus';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import { specialTitle } from '#lib/special-days.js';
	import { focus } from '#lib/focus.js';
	import {
		personalize,
		simplify,
		startView,
		visibleEvents,
		visibleTurns
	} from '#lib/start-view.js';
	import { pickupLabel, WASTE_TYPES } from '#lib/waste.js';
	import { enhanced } from '#lib/forms.js';
	import { kiosk, kioskSubmit } from '#lib/kiosk.js';
	import Avatar from '#lib/components/Avatar.svelte';
	import Note from '#lib/components/Note.svelte';
	import NoteComposer from '#lib/components/NoteComposer.svelte';
	import WeatherCard from '#lib/components/WeatherCard.svelte';
	import FocusBoard from '#lib/components/FocusBoard.svelte';
	import MorningBoard from '#lib/components/MorningBoard.svelte';
	import EveningBoard from '#lib/components/EveningBoard.svelte';
	import BabysitterBoard from '#lib/components/BabysitterBoard.svelte';
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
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
	let photoBusy = $state(false);
	let composer: { attach: (form: FormData) => void } | undefined = $state();
	let now = $state(new Date());
	/** „Übersicht“ gedrückt: bis morgen nicht wieder in die Morgenansicht */
	let morningClosed = $state<string | null>(null);
	/** Abendansicht weggetippt: heute nicht wieder */
	let eveningClosed = $state<string | null>(null);
	let openPostId = $state<string | null>(null);

	const activeMember = $derived(ctx.activeMember);
	/** Wer angemeldet ist, sieht seine eigene Startseite – sonst die ganze Familie */
	const view = $derived(
		startView(data.members.find((m) => m.id === activeMember?.id) ?? null, data.today)
	);
	const shows = (topic: Parameters<typeof view.topics.has>[0]) => view.topics.has(topic);
	const myEvents = $derived(visibleEvents(data.events, view));
	const myTurns = $derived(visibleTurns(data.turns, view));
	const eventsShown = $derived(shows('events') || shows('familyEvents'));
	const leftColumn = $derived(shows('weather') || eventsShown || myTurns.length > 0);
	const eventsByDay = $derived(
		groupByDay(myEvents, [data.today, addDays(data.today, 1)], data.family.timezone)
	);
	const openPost = $derived(data.posts.find((p) => p.id === openPostId) ?? null);
	/** Angemeldetes Kind: Morgen- und Abendansicht nur mit der eigenen Karte */
	const onlyChild = $derived(activeMember?.role === 'child' ? activeMember.id : null);
	/** Abends die Vorschau auf morgen: der erste Termin */
	const tomorrowFirst = $derived.by(() => {
		const e = eventsByDay.get(addDays(data.today, 1))?.[0];
		if (!e) return null;
		return {
			icon: '🗓️',
			title: e.title,
			time: e.allDay ? null : localTime(new Date(e.startAt), data.family.timezone)
		};
	});

	/** Über den Schnellzugriff gewählt (?show=morning|evening) – auch nach dem Wegtippen */
	const chosen = $derived(page.url.searchParams.get('show'));
	const morningReady = $derived(data.morning.children.some((c) => c.leaveAt));
	const eveningReady = $derived(data.evening.children.length > 0);
	/** Von selbst: Morgen im Fenster, Abend solange ein Kind im Abendfenster ist */
	const morningAuto = $derived(
		morningClosed !== data.morning.day &&
			morningReady &&
			inWindow(data.morning.window, localTime(now, data.family.timezone))
	);
	const eveningAuto = $derived(
		eveningClosed !== data.evening.day && data.evening.children.some((c) => c.active)
	);
	const board = $derived<'babysitter' | 'morning' | 'evening' | null>(
		data.babysitter
			? 'babysitter'
			: chosen === 'morning' && morningReady
				? 'morning'
				: chosen === 'evening' && eveningReady
					? 'evening'
					: morningAuto
						? 'morning'
						: eveningAuto
							? 'evening'
							: null
	);
	$effect(() => {
		ctx.showing(board);
		return () => ctx.showing(null);
	});

	/** „Übersicht“: heute nicht wieder von selbst, und die Wahl im Schnellzugriff vergessen */
	function closeBoard(which: 'morning' | 'evening') {
		if (which === 'morning') morningClosed = data.morning.day;
		else eveningClosed = data.evening.day;
		if (chosen) void goto('/kiosk', { replaceState: true });
	}

	async function toggleEvening(memberId: string, stepId: string) {
		try {
			const res = await fetch('/kiosk/evening', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ memberId, stepId })
			});
			if (!res.ok) return null;
			const body = (await res.json()) as { finished?: boolean; points?: number };
			return body.finished === true ? (body.points ?? 0) : null;
		} catch {
			return null;
		} finally {
			await invalidate(liveKey('together'));
		}
	}

	$effect(() => {
		// gleich nach dem Laden die Uhr des Tablets übernehmen, dann alle 10 Sekunden
		now = new Date();
		const tick = setInterval(() => (now = new Date()), 10_000);
		return () => clearInterval(tick);
	});

	$effect(() => {
		// Im Abfahrts-Zeitfenster jede Minute frische Abfahrten holen
		if (!data.departures.length) return;
		const reload = setInterval(() => void invalidate(liveKey('travel')), 60_000);
		return () => clearInterval(reload);
	});

	/** Das Wichtigste gerade – groß in der Mitte, dahinter bis zu drei weitere */
	const focusedAll = $derived(
		focus(
			personalize(
				{
					now,
					timeZone: data.family.timezone,
					today: data.today,
					tomorrow: addDays(data.today, 1),
					members: data.members,
					events: data.events,
					waste: data.waste && {
						when: data.waste.when,
						icons: data.waste.pickups.map((p) => WASTE_TYPES[p.type].icon).join(''),
						label: data.waste.pickups.map(pickupLabel).join(', ')
					},
					pickups: data.pickupsToday,
					meal: data.meal,
					special: data.special.map((d) => ({
						key: d.key,
						icon: d.icon,
						title: specialTitle(d),
						days: d.days
					})),
					chores: data.chores,
					jar: data.jar,
					delivery: data.delivery,
					pantry: data.pantry,
					school: data.school,
					departures: data.departures,
					parcels: data.parcels,
					doses: data.doses,
					uv: data.uv,
					pollen: data.pollen,
					checkups: data.checkups,
					vaccines: data.vaccines,
					polls: data.polls,
					voice: data.voice,
					outing: data.outing,
					memory: data.memory
				},
				view
			)
		)
	);
	const focused = $derived({
		hero: simplify(focusedAll.hero, view),
		more: focusedAll.more.map((i) => simplify(i, view))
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

{#if data.babysitter}
	<BabysitterBoard
		info={data.babysitter}
		members={data.members}
		slots={data.doses}
		doses={data.doseLog}
		asNeeded={data.asNeeded}
	/>
{:else if board === 'morning'}
	<MorningBoard
		morning={data.morning}
		members={data.members}
		{now}
		only={onlyChild}
		ontoggle={toggleMorning}
		onclose={() => closeBoard('morning')}
	/>
{:else if board === 'evening'}
	<EveningBoard
		children={data.evening.children}
		members={data.members}
		{now}
		timezone={data.family.timezone}
		only={onlyChild}
		tomorrow={tomorrowFirst}
		ontoggle={toggleEvening}
		onclose={() => closeBoard('evening')}
	/>
{:else}
	<div
		class="grid min-h-0 grow grid-rows-[minmax(0,1fr)] gap-5 {leftColumn
			? 'grid-cols-[21rem_minmax(0,1fr)]'
			: 'grid-cols-1'}"
		data-testid="start"
		data-view={view.memberId ?? 'family'}
	>
		{#if leftColumn}
			<section
				class="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface p-5"
				aria-labelledby="today-heading"
			>
				<h2 id="today-heading" class="sr-only">Heute</h2>
				{#if shows('weather')}
					<WeatherCard
						weather={data.weather}
						locationName={data.family.locationName}
						variant="kiosk"
						simple={!shows('details')}
					/>
				{/if}
				{#if eventsShown}
					<a href="/kiosk/calendar" class="block shrink-0" data-testid="today-events">
						{#each [data.today, addDays(data.today, 1)] as day (day)}
							{@render dayEvents(day, eventsByDay.get(day) ?? [])}
						{/each}
					</a>
				{/if}
				{#if myTurns.length}
					<section
						class="mt-auto shrink-0 rounded-control border border-line bg-raised px-3 py-2"
						aria-labelledby="turns-heading"
						data-testid="turns"
					>
						<h3 id="turns-heading" class="text-sm font-bold text-accent">🙋 Wer ist dran?</h3>
						<ul class="divide-y divide-line">
							{#each myTurns.slice(0, 3) as turn (turn.id)}
								{@render turnRow(turn, memberOf(turn.current), memberOf(turn.next))}
							{/each}
						</ul>
					</section>
				{/if}
			</section>
		{/if}

		<div class="flex min-h-0 flex-col gap-5">
			<FocusBoard hero={focused.hero} more={focused.more} members={data.members} />

			{#if shows('board')}
				<section
					class="flex min-h-0 grow flex-col rounded-card border border-line bg-surface p-4"
					aria-labelledby="board-heading"
				>
					<div class="mb-3 flex items-center justify-between">
						<h2 id="board-heading" class="flex items-center gap-2.5 text-xl font-bold">
							<StickyNote class="size-5 text-accent" aria-hidden="true" />Pinnwand
						</h2>
						<button
							type="button"
							class="btn-secondary min-h-12 px-5 text-lg"
							onclick={startCompose}
							aria-label="Neue Notiz"
						>
							<Plus class="size-5" aria-hidden="true" />Notiz
						</button>
					</div>
					{#if data.posts.length === 0}
						<p class="m-auto text-lg text-muted">Noch keine Nachrichten – schreib die erste!</p>
					{:else}
						<div class="grid min-h-0 grid-cols-3 content-start gap-3 overflow-y-auto p-1">
							{#each data.posts as post (post.id)}
								<Note
									{post}
									timezone={data.family.timezone}
									compact
									onclick={() => (openPostId = post.id)}
								/>
							{/each}
						</div>
					{/if}
				</section>
			{/if}
		</div>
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

{#if composing && activeMember}
	<div class="scrim" role="dialog" aria-modal="true" aria-label="Neue Notiz">
		<form
			method="POST"
			action="?/createPost"
			enctype="multipart/form-data"
			class="max-h-full w-[44rem] space-y-5 overflow-y-auto panel p-8"
			{@attach enhanced(({ formData }) => {
				composer?.attach(formData);
				return async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'success') composing = false;
					else if (result.type === 'failure') {
						const error = (result.data as { error?: string } | undefined)?.error;
						ctx.notify(error ?? 'Das hat nicht geklappt.');
					}
				};
			})}
		>
			<div class="flex items-center gap-3">
				<Avatar member={activeMember} size="md" />
				<h2 class="text-2xl font-bold">Neue Notiz von {activeMember.displayName}</h2>
			</div>
			<NoteComposer large camera="live" bind:this={composer} bind:busy={photoBusy} />
			<div class="flex justify-end gap-3">
				<button
					type="button"
					class="btn-ghost min-h-14 px-6 text-xl"
					onclick={() => (composing = false)}
				>
					Abbrechen
				</button>
				<button class="btn-primary min-h-14 px-7 text-xl" disabled={photoBusy}> Anheften </button>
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
