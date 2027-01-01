<script lang="ts">
	import Bus from '@lucide/svelte/icons/bus';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Gift from '@lucide/svelte/icons/gift';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Pin from '@lucide/svelte/icons/pin';
	import Repeat from '@lucide/svelte/icons/repeat';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import Sprout from '@lucide/svelte/icons/sprout';
	import UsersRound from '@lucide/svelte/icons/users-round';
	import Utensils from '@lucide/svelte/icons/utensils';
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
	import KioskTile from '#lib/components/KioskTile.svelte';
	import WelcomeCard from '#lib/components/WelcomeCard.svelte';
	import { paginate, TILE_BG, type TileColor, type TileShape } from '#lib/tiles.js';
	import MorningBoard from '#lib/components/MorningBoard.svelte';
	import EveningBoard from '#lib/components/EveningBoard.svelte';
	import BabysitterBoard from '#lib/components/BabysitterBoard.svelte';
	import { tick } from 'svelte';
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
	let composer: { attach: (form: FormData) => void; startCamera: () => void } | undefined =
		$state();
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
	type TileKey =
		| 'focus'
		| 'board'
		| 'events'
		| 'chores'
		| 'shopping'
		| 'meals'
		| 'turns'
		| 'weather'
		| 'rewards'
		| 'family'
		| 'garden'
		| 'health'
		| 'school'
		| 'unterwegs';
	/**
	 * Kacheln in fester Reihenfolge: das Wichtigste gerade (breit), die Pinnwand (hoch), dann was
	 * heute zählt, dann die übrigen Bereiche. Geblättert wird in Seiten zu sechs Feldern.
	 */
	const tiles = $derived.by(() => {
		const list: { key: TileKey; shape?: TileShape }[] = [{ key: 'focus', shape: 'wide' }];
		// Besuch: keine Nachrichten, Punkte, Abwesenheiten (Familie) und Medizin
		const company = data.visitors;
		if (shows('board') && !company) list.push({ key: 'board', shape: 'tall' });
		if (eventsShown) list.push({ key: 'events' });
		list.push({ key: 'chores' }, { key: 'shopping' }, { key: 'meals' });
		if (myTurns.length) list.push({ key: 'turns' });
		if (shows('weather')) list.push({ key: 'weather' });
		if (!company) list.push({ key: 'rewards' }, { key: 'family' });
		list.push({ key: 'garden' });
		if (data.health && !company) list.push({ key: 'health' });
		if (data.travel.school) list.push({ key: 'school' });
		if (data.travel.unterwegs) list.push({ key: 'unterwegs' });
		// Geräteprofil (P14): nur die Bereiche dieses Tablets – die Fokus-Karte bleibt
		const areas = data.deviceProfile.areas;
		return areas.length ? list.filter((t) => t.key === 'focus' || areas.includes(t.key)) : list;
	});
	const pages = $derived(paginate(tiles));
	/** Die Seite folgt ihrer ersten Kachel: Anmelden für eine Aktion lässt sie stehen */
	let anchor = $state<TileKey | null>(null);
	const current = $derived.by(() => {
		if (!anchor) return 0;
		const found = pages.findIndex((p) => p.some((t) => t.key === anchor));
		return Math.max(0, found);
	});
	// Abmelden (auch von selbst) beginnt wieder auf der ersten Seite. Nur der Wechsel zählt:
	// neue Daten (Live-Update) bauen `view` neu, die Person bleibt aber dieselbe
	const viewMember = $derived(view.memberId);
	$effect(() => {
		if (!viewMember) anchor = null;
	});
	function flip(step: number) {
		if (pages.length < 2) return;
		const next = (current + step + pages.length) % pages.length;
		anchor = next === 0 ? null : pages[next][0].key;
	}
	$effect(() => {
		ctx.pager(
			board || pages.length < 2
				? null
				: {
						label: `Seite ${current + 1}/${pages.length}`,
						next: () => flip(1)
					}
		);
		return () => ctx.pager(null);
	});
	/** Wischen nach links/rechts blättert */
	let swipeX: number | null = null;
	function swipeStart(e: PointerEvent) {
		swipeX = e.clientX;
	}
	function swipeEnd(e: PointerEvent) {
		if (swipeX === null) return;
		const dx = e.clientX - swipeX;
		swipeX = null;
		if (Math.abs(dx) > 120) flip(dx < 0 ? 1 : -1);
	}

	/** Erkannt: Karte der Person, die die Kamera gerade begrüßt hat */
	const WELCOME_MS = 30_000;
	const WELCOME_COLORS: TileColor[] = ['yellow', 'orange', 'green', 'blue', 'pink', 'purple'];
	const welcomeMember = $derived(
		ctx.recognized ? (data.members.find((m) => m.id === ctx.recognized) ?? null) : null
	);
	// `board` steht weiter unten; erst beim Auswerten gebraucht
	const welcomeShown = $derived.by(() => !!welcomeMember && !board);
	$effect(() => {
		if (!welcomeShown) return;
		const timer = setTimeout(() => ctx.clearRecognized(), WELCOME_MS);
		return () => clearTimeout(timer);
	});
	const welcomeChores = $derived(
		welcomeMember
			? [
					...data.openChores.filter((c) => c.memberId === welcomeMember.id),
					...data.openChores.filter((c) => c.memberId === null)
				]
			: []
	);
	// Kinder sammeln Sterne, auch wenn es noch keine gibt
	const welcomePoints = $derived(
		welcomeMember
			? welcomeMember.hidePoints
				? null
				: (data.points[welcomeMember.id] ?? (welcomeMember.role === 'child' ? 0 : null))
			: null
	);
	const welcomeNext = $derived(data.rewards.find((r) => r.cost > (welcomePoints ?? 0)) ?? null);
	const welcomeHint = $derived.by(() => {
		if (!welcomeMember) return null;
		const { hero } = focus(personalize(focusInput, startView(welcomeMember, data.today)));
		if (hero.tone === 'calm') return null;
		return [hero.eyebrow, hero.title, hero.detail].filter(Boolean).join(' · ');
	});
	let doneForm: HTMLFormElement | undefined = $state();
	let doneChoreId = $state('');
	function welcomeDone(chore: { choreId: string }) {
		const name = welcomeMember?.displayName ?? '';
		doneChoreId = chore.choreId;
		ctx.withMember(
			() => void tick().then(() => doneForm?.requestSubmit()),
			`${name}, tippe unten auf dein Bild 👇`
		);
	}

	const choresOpen = $derived(data.chores.open.reduce((sum, o) => sum + o.count, 0));
	const choresSub = $derived(
		choresOpen === 0
			? data.chores.total
				? 'Alles erledigt ✓'
				: 'Heute nichts zu tun'
			: data.chores.open
					.filter((o) => o.count > 0)
					.map((o) => `${memberOf(o.memberId)?.displayName ?? 'Wer mag'} ${o.count}`)
					.join(' · ')
	);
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
	/** Kinder, deren Abendroutine heute noch nicht läuft (für „Schon müde?“) */
	const earlyKids = $derived(
		data.quick.evening.filter((c) => localTime(now, data.family.timezone) < c.from)
	);
	/** Kinder mit Morgenplan (für „Morgenroutine starten“ zu jeder Zeit) */
	const startKids = $derived(
		data.quick.morningKids.filter((id) => data.members.some((m) => m.id === id))
	);
	const board = $derived<
		'babysitter' | 'morning' | 'morningStart' | 'evening' | 'eveningEarly' | null
	>(
		data.babysitter && chosen !== 'evening-early' && chosen !== 'morning-start'
			? 'babysitter'
			: chosen === 'evening-early' && earlyKids.length
				? 'eveningEarly'
				: chosen === 'morning-start' && startKids.length
					? 'morningStart'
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

	/** Ohne Anmeldung erst fragen, wer es ist – dann das Formular abschicken (Server prüft) */
	function signedFirst(e: MouseEvent, prompt: string) {
		if (ctx.activeMember) return;
		e.preventDefault();
		const form = (e.currentTarget as HTMLButtonElement).form;
		ctx.withMember(() => form?.requestSubmit(), prompt);
	}

	/** Abendroutine früher starten: nur Erwachsene (oder im Babysitter-Modus) */
	/** „Morgenroutine starten“: los in so vielen Minuten (Vorgabe: Vorlauf aus den Einstellungen) */
	let startIn = $state<number | null>(null);
	/** Zur Wahl: 15–60 Minuten und der Vorlauf aus den Einstellungen, aufsteigend */
	const startChoices = $derived(
		[15, 30, 45, 60, data.family.morningLeadMinutes]
			.filter((m, i, all) => all.indexOf(m) === i)
			.sort((a, b) => a - b)
	);
	function startMorningNow(ids: string[]) {
		const me = ctx.activeMember;
		if (data.babysitter || (me && (me.role === 'parent' || me.role === 'guest'))) {
			void sendMorningStart(ids);
			return;
		}
		ctx.withMember(
			() => void sendMorningStart(ids),
			'Mama oder Papa, tippe unten auf dein Bild 👇'
		);
	}

	async function sendMorningStart(ids: string[]) {
		try {
			const res = await fetch('/kiosk/morning', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ start: ids, ...(startIn ? { minutes: startIn } : {}) })
			});
			if (!res.ok) {
				ctx.notify(
					res.status === 403 ? 'Starten können Mama oder Papa.' : 'Das hat nicht geklappt.'
				);
				return;
			}
			morningClosed = null;
			await goto('/kiosk?show=morning', { replaceState: true, invalidateAll: true });
		} catch {
			ctx.notify('Das hat nicht geklappt.');
		}
	}

	function startEarly(ids: string[]) {
		const me = ctx.activeMember;
		if (data.babysitter || (me && (me.role === 'parent' || me.role === 'guest'))) {
			void sendStart(ids);
			return;
		}
		ctx.withMember(() => void sendStart(ids), 'Mama oder Papa, tippe unten auf dein Bild 👇');
	}

	async function sendStart(ids: string[]) {
		try {
			const res = await fetch('/kiosk/evening', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ start: ids })
			});
			if (!res.ok) {
				ctx.notify(
					res.status === 403 ? 'Früher starten können Mama oder Papa.' : 'Das hat nicht geklappt.'
				);
				return;
			}
			eveningClosed = null;
			await goto('/kiosk?show=evening', { replaceState: true, invalidateAll: true });
		} catch {
			ctx.notify('Das hat nicht geklappt.');
		}
	}

	/** Abhaken darf nur das Kind selbst oder ein Elternteil (im Babysitter-Modus alle) */
	function toggleEvening(memberId: string, stepId: string): Promise<number | null> {
		const me = ctx.activeMember;
		if (data.babysitter || (me && (me.id === memberId || me.role === 'parent'))) {
			return sendEvening(memberId, stepId);
		}
		const name = data.members.find((m) => m.id === memberId)?.displayName ?? '';
		ctx.withMember(
			() => void sendEvening(memberId, stepId),
			`${name}, tippe unten auf dein Bild 👇`
		);
		return Promise.resolve(null);
	}

	async function sendEvening(memberId: string, stepId: string) {
		try {
			const res = await fetch('/kiosk/evening', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ memberId, stepId })
			});
			if (!res.ok) {
				if (res.status === 403) ctx.notify('Das darf nur das Kind selbst oder Mama/Papa.');
				return null;
			}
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

	/** Alles, woraus „das Wichtigste gerade“ berechnet wird – für die Familie und für einzelne */
	const focusInput = $derived<Parameters<typeof personalize>[0]>({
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
		notes: (data.morning.notes ?? []).filter((n) => !n.done),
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
		// Besuch: keine Medizin, keine Sprachnachrichten
		doses: data.visitors ? [] : data.doses,
		discreet: data.visitors || (!ctx.activeMember && !data.babysitter),
		uv: data.uv,
		alerts: data.alerts,
		storm: data.storm,
		pollenSteps: data.pollenSteps,
		pets: data.visitors ? [] : data.pets,
		heatSteps: data.heatSteps,
		pollen: data.pollen,
		checkups: data.checkups,
		vaccines: data.vaccines,
		polls: data.polls,
		voice: data.visitors ? null : data.voice,
		outing: data.outing,
		memory: data.memory,
		packRules: data.packRules,
		away: data.awayAdults,
		welcome: data.trip.welcome,
		selfcare: data.selfcare,
		sleep: data.sleep,
		quiet: data.quiet,
		signatures: data.visitors ? [] : data.signatures
	});
	/** Das Wichtigste gerade – groß in der Mitte, dahinter bis zu drei weitere */
	const focusedAll = $derived(focus(personalize(focusInput, view)));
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

	async function toggleNote(id: string, done: boolean) {
		try {
			await fetch('/kiosk/morning', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ note: id, done })
			});
		} finally {
			await invalidate(liveKey('morning'));
		}
	}

	// Bei automatischer Abmeldung offene Dialoge schließen
	$effect(() => {
		if (!activeMember) composing = false;
	});

	/** Sprachbefehl „Mach ein Foto für die Pinnwand“ kommt als /kiosk?notiz=foto */
	const photoWanted = $derived(page.url.searchParams.get('notiz') === 'foto');
	let cameraNext = $state(false);
	$effect(() => {
		if (!photoWanted || !activeMember) return;
		composing = true;
		cameraNext = true;
		void goto('/kiosk', { replaceState: true });
	});
	$effect(() => {
		if (!cameraNext || !composer) return;
		cameraNext = false;
		composer.startCamera();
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
		ontogglenote={toggleNote}
		onclose={() => closeBoard('morning')}
	/>
{:else if board === 'morningStart'}
	<section
		class="flex min-h-0 grow flex-col items-center justify-center gap-6 text-center"
		data-testid="morning-start"
		aria-labelledby="morning-start-heading"
	>
		<h2 id="morning-start-heading" class="text-4xl font-bold">🚀 Morgenroutine jetzt</h2>
		<p class="max-w-2xl text-2xl text-muted">
			Für Wochenende, Ausflug oder Sport am Nachmittag: Fahrplan, Schritte und Mitbringliste wie
			morgens. Starten können Mama oder Papa.
		</p>
		<div class="flex flex-wrap justify-center gap-3" role="radiogroup" aria-label="Los in">
			{#each startChoices as m (m)}
				<button
					type="button"
					role="radio"
					aria-checked={(startIn ?? data.family.morningLeadMinutes) === m}
					class="min-h-14 rounded-full px-6 text-xl {(startIn ?? data.family.morningLeadMinutes) ===
					m
						? 'btn-primary'
						: 'btn-secondary'}"
					onclick={() => (startIn = m)}
				>
					Los in {m} Min.
				</button>
			{/each}
		</div>
		<div class="flex flex-wrap justify-center gap-4">
			{#each startKids as id (id)}
				<button
					type="button"
					class="btn-primary min-h-16 px-8 text-2xl"
					data-testid="morning-start-{id}"
					onclick={() => startMorningNow([id])}
				>
					{data.members.find((m) => m.id === id)?.displayName ?? 'Kind'} jetzt
				</button>
			{/each}
			{#if startKids.length > 1}
				<button
					type="button"
					class="btn-secondary min-h-16 px-8 text-2xl"
					onclick={() => startMorningNow(startKids)}
				>
					Alle jetzt
				</button>
			{/if}
		</div>
		<button
			type="button"
			class="btn-ghost min-h-14 px-6 text-xl"
			onclick={() => void goto('/kiosk', { replaceState: true })}
		>
			Doch nicht
		</button>
	</section>
{:else if board === 'eveningEarly'}
	<section
		class="flex min-h-0 grow flex-col items-center justify-center gap-6 text-center"
		data-testid="evening-early"
		aria-labelledby="early-heading"
	>
		<h2 id="early-heading" class="text-4xl font-bold">😴 Schon müde?</h2>
		<p class="max-w-2xl text-2xl text-muted">
			Dann fangen wir jetzt mit der Abendroutine an. Starten können Mama oder Papa.
		</p>
		<div class="flex flex-wrap justify-center gap-4">
			{#each earlyKids as c (c.memberId)}
				<button
					type="button"
					class="btn-primary min-h-16 px-8 text-2xl"
					data-testid="early-{c.memberId}"
					onclick={() => startEarly([c.memberId])}
				>
					{data.members.find((m) => m.id === c.memberId)?.displayName ?? 'Kind'} jetzt
					<span class="text-lg font-normal">(sonst {c.from})</span>
				</button>
			{/each}
			{#if earlyKids.length > 1}
				<button
					type="button"
					class="btn-secondary min-h-16 px-8 text-2xl"
					onclick={() => startEarly(earlyKids.map((c) => c.memberId))}
				>
					Alle jetzt
				</button>
			{/if}
		</div>
		<button
			type="button"
			class="btn-ghost min-h-14 px-6 text-xl"
			onclick={() => void goto('/kiosk', { replaceState: true })}
		>
			Doch nicht
		</button>
	</section>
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
		class="flex min-h-0 grow flex-col"
		data-testid="start"
		data-view={view.memberId ?? 'family'}
		onpointerdown={swipeStart}
		onpointerup={swipeEnd}
		role="presentation"
	>
		<div
			class="grid min-h-0 grow grid-flow-dense grid-cols-3 grid-rows-2 gap-4"
			data-testid="tiles"
			data-page={current + 1}
		>
			{#each pages[current] ?? [] as t (t.key)}
				{@render tile(t.key)}
			{/each}
		</div>
	</div>
{/if}

{#snippet tile(key: TileKey)}
	{#if key === 'focus'}
		<FocusBoard hero={focused.hero} more={focused.more} members={data.members} />
	{:else if key === 'board'}
		<section class="tile row-span-2 gap-3 {TILE_BG.yellow}" aria-labelledby="board-heading">
			<div class="flex shrink-0 items-center gap-3">
				<span class="tile-icon size-11">
					<StickyNote class="size-6" strokeWidth={2} aria-hidden="true" />
				</span>
				<h2 id="board-heading" class="min-w-0 grow text-2xl font-black">Pinnwand</h2>
				<button
					type="button"
					class="flex min-h-12 items-center gap-1.5 rounded-full bg-on-tile px-4 text-lg font-black text-white active:scale-95"
					onclick={startCompose}
					aria-label="Neue Notiz"
				>
					<Plus class="size-5" aria-hidden="true" />Notiz
				</button>
			</div>
			{#if data.posts.length === 0}
				<p class="m-auto text-center text-xl font-bold text-muted">
					Noch keine Nachrichten – schreib die erste!
				</p>
			{:else}
				<div class="flex min-h-0 flex-col gap-2.5 overflow-y-auto p-0.5">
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
	{:else if key === 'events'}
		<KioskTile
			color="orange"
			icon={CalendarDays}
			title="Termine"
			href="/kiosk/calendar"
			testid="today-events"
		>
			<span class="flex min-h-0 flex-col overflow-hidden">
				{#each [data.today, addDays(data.today, 1)] as day (day)}
					{@render dayEvents(day, eventsByDay.get(day) ?? [])}
				{/each}
			</span>
		</KioskTile>
	{:else if key === 'chores'}
		<KioskTile
			color="green"
			icon={ListChecks}
			title="Aufgaben"
			sub={choresSub}
			badge={choresOpen || null}
			href="/kiosk/chores"
			testid="tile-chores"
			badgeTestid="badge-chores"
		/>
	{:else if key === 'shopping'}
		<KioskTile
			color="blue"
			icon={ShoppingCart}
			title="Einkauf"
			sub={data.shopping.length ? data.shopping.join(', ') : 'Die Liste ist leer.'}
			badge={data.badges.shopping || null}
			href="/kiosk/shopping"
			testid="tile-shopping"
			badgeTestid="badge-shopping"
		/>
	{:else if key === 'meals'}
		<KioskTile
			color="pink"
			icon={Utensils}
			title={data.meal?.title ?? 'Essen'}
			area={data.meal ? 'Essen' : undefined}
			sub={data.meal
				? data.meal.slot === 'lunch'
					? 'Heute Mittag'
					: 'Heute Abend'
				: 'Noch nichts geplant'}
			href="/kiosk/meals"
			testid="tile-meals"
		/>
	{:else if key === 'turns'}
		<KioskTile color="purple" icon={Repeat} title="Wer ist dran?">
			<ul class="flex min-h-0 flex-col gap-1.5 overflow-hidden" data-testid="turns">
				{#each myTurns.slice(0, 3) as turn (turn.id)}
					{@render turnRow(turn, memberOf(turn.current), memberOf(turn.next))}
				{/each}
			</ul>
		</KioskTile>
	{:else if key === 'weather'}
		<section class="tile justify-center {TILE_BG.blue}" aria-label="Wetter">
			<WeatherCard
				weather={data.weather}
				locationName={data.family.locationName}
				variant="kiosk"
				simple={!shows('details')}
			/>
		</section>
	{:else if key === 'rewards'}
		<KioskTile
			color="purple"
			icon={Gift}
			title="Belohnungen"
			sub={data.jar ? `${data.jar.icon} ${data.jar.title}` : 'Sterne einlösen'}
			href="/kiosk/rewards"
			testid="tile-rewards"
		/>
	{:else if key === 'family'}
		<KioskTile
			color="pink"
			icon={UsersRound}
			title="Familie"
			sub="Abstimmen, Wünsche, Ausflüge"
			badge={data.badges.family || null}
			href="/kiosk/family"
			testid="tile-family"
			badgeTestid="badge-family"
		/>
	{:else if key === 'garden'}
		<KioskTile
			color="green"
			icon={Sprout}
			title="Garten"
			sub="Gewohnheiten wachsen lassen"
			href="/kiosk/garden"
			testid="tile-garden"
		/>
	{:else if key === 'health'}
		<KioskTile
			color="orange"
			icon={HeartPulse}
			title="Gesundheit"
			sub="Pollen, Medizin, Vorsorge"
			href="/kiosk/health"
			testid="tile-health"
		/>
	{:else if key === 'school'}
		<KioskTile
			color="blue"
			icon={GraduationCap}
			title="Schule"
			sub="Stundenplan"
			href="/kiosk/school"
			testid="tile-school"
		/>
	{:else if key === 'unterwegs'}
		<KioskTile
			color="yellow"
			icon={Bus}
			title="Unterwegs"
			sub={data.departures.length
				? `Abfahrten ab ${data.departures[0].name}`
				: 'Abfahrten & Pakete'}
			href="/kiosk/unterwegs"
			testid="tile-unterwegs"
		/>
	{/if}
{/snippet}

{#snippet turnRow(
	turn: (typeof data.turns)[number],
	current: ReturnType<typeof memberOf>,
	next: ReturnType<typeof memberOf>
)}
	<li
		class="flex items-center gap-2 rounded-[1.1rem] bg-white/45 py-1 pr-1 pl-2.5"
		data-testid="turn"
	>
		<span class="text-2xl" aria-hidden="true">{turn.icon}</span>
		<span class="min-w-0 grow">
			<span class="block truncate text-sm leading-tight font-bold text-muted">{turn.title}</span>
			<span class="flex items-center gap-1.5 text-lg font-bold">
				{#if current}<Avatar member={current} size="sm" />{/if}
				<span data-testid="turn-current">{current?.displayName ?? '–'}</span>
				{#if turn.skipped.length}
					<span class="truncate text-sm font-normal text-muted" data-testid="turn-skipped">
						statt {turn.skipped.map((id) => memberOf(id)?.displayName ?? '').join(', ')}
					</span>
				{/if}
			</span>
		</span>
		{#if turn.canUndo}
			<form method="POST" action="?/undoTurn" {@attach enhanced(kioskSubmit(ctx))}>
				<input type="hidden" name="id" value={turn.id} />
				<button
					class="flex min-h-11 items-center rounded-full px-2.5 active:bg-white/60"
					aria-label="{turn.title}: zurücknehmen"
					title="Zurücknehmen"
					onclick={(e) => signedFirst(e, 'Wer nimmt das zurück? Tippe unten auf dein Bild 👇')}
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
					class="flex min-h-11 items-center gap-1 rounded-full bg-on-tile px-3.5 font-black text-white active:scale-95"
					aria-label="{turn.title}: weiter zu {next.displayName}"
					onclick={(e) =>
						signedFirst(e, `${current?.displayName ?? 'Du'}, tippe unten auf dein Bild 👇`)}
				>
					Weiter <span aria-hidden="true">→</span>
				</button>
			</form>
		{/if}
	</li>
{/snippet}

{#snippet dayEvents(day: string, list: typeof data.events)}
	<span class="mt-1 block text-sm font-black text-muted uppercase">
		{day === data.today ? 'Heute' : 'Morgen'}
	</span>
	{#if list.length === 0}
		<span class="block text-lg font-bold">
			{day === data.today ? 'Keine Termine.' : 'Nichts geplant.'}
		</span>
	{:else}
		{#each list.slice(0, day === data.today ? 3 : 1) as e (e.id)}
			<span class="flex items-baseline gap-2 text-lg leading-snug font-bold">
				<span
					class="size-2.5 shrink-0 translate-y-[-0.1rem] rounded-full ring-1 ring-on-tile/40"
					style="background: {eventColor(e, data.members)}"
				></span>
				<span class="shrink-0 tabular-nums">{timeLabel(e, day, data.family.timezone)}</span>
				<span class="min-w-0 truncate">{e.title}</span>
			</span>
		{/each}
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

{#if welcomeShown && welcomeMember}
	<WelcomeCard
		member={welcomeMember}
		color={WELCOME_COLORS[data.members.indexOf(welcomeMember) % WELCOME_COLORS.length]}
		points={welcomePoints}
		next={welcomeNext}
		chores={welcomeChores}
		hint={welcomeHint}
		ondone={welcomeDone}
		onclose={() => ctx.clearRecognized()}
	/>
	<form
		method="POST"
		action="/kiosk/chores?/complete"
		class="hidden"
		bind:this={doneForm}
		{@attach enhanced(
			kioskSubmit(ctx, (result) => {
				ctx.notify(`Super! +${Number(result?.completed ?? 0)} ★`);
				ctx.clearRecognized();
			})
		)}
	>
		<input type="hidden" name="choreId" value={doneChoreId} />
		<input type="hidden" name="forMemberId" value={welcomeMember.id} />
	</form>
{/if}
