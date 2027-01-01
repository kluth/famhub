<script lang="ts">
	import { PRIMARY_CHECK_MS, shouldGoLocal } from '#lib/local-url.js';
	import { NO_PROFILE, type A11yProfile } from '#lib/a11y.js';
	import { tick } from 'svelte';
	import Bus from '@lucide/svelte/icons/bus';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import Gift from '@lucide/svelte/icons/gift';
	import House from '@lucide/svelte/icons/house';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import LogOut from '@lucide/svelte/icons/log-out';
	import ScanFace from '@lucide/svelte/icons/scan-face';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import Sprout from '@lucide/svelte/icons/sprout';
	import Utensils from '@lucide/svelte/icons/utensils';
	import UsersRound from '@lucide/svelte/icons/users-round';
	import AmpelLights from '#lib/components/AmpelLights.svelte';
	import { ampelState } from '#lib/together.js';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import { goto, invalidateAll } from '$app/navigation';
	import { page, updated } from '$app/state';
	import Avatar from '#lib/components/Avatar.svelte';
	import Clock from '#lib/components/Clock.svelte';
	import PinPad from '#lib/components/PinPad.svelte';
	import PhoneConfirm from '#lib/components/PhoneConfirm.svelte';
	import CleanMode from '#lib/components/CleanMode.svelte';
	import SprayCan from '@lucide/svelte/icons/spray-can';
	import { reportStatus } from '#lib/device-selftest.js';
	import FaceScan from '#lib/components/FaceScan.svelte';
	import FaceWatch from '#lib/components/FaceWatch.svelte';
	import VoiceScan from '#lib/components/VoiceScan.svelte';
	import AudioLines from '@lucide/svelte/icons/audio-lines';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { AREA_TILE, TILE_BG } from '#lib/tiles.js';
	import Screensaver from '#lib/components/Screensaver.svelte';
	import { saverDue, type SaverData } from '#lib/screensaver.js';
	import { brightnessFor, dayPhase } from '#lib/daypart.js';
	import { inWindow, type MorningView } from '#lib/morning.js';
	import { localTime } from '#lib/time.js';
	import { EMPTY_PRESENCE, PresenceTracker, type Presence } from '#lib/presence.js';
	import type { GestureEvent, GestureKind } from '#lib/gestures.js';
	import { ageOn } from '#lib/start-view.js';
	import PartyPopper from '@lucide/svelte/icons/party-popper';
	import CameraOff from '@lucide/svelte/icons/camera-off';
	import VoiceControl from '#lib/components/VoiceControl.svelte';
	import Tv from '@lucide/svelte/icons/tv';
	import { areaPath, keyAction, untilLabel, type RemoteCommand, type RemoteKey } from '#lib/tv.js';
	import { closeDialog, dialogOpen, moveFocus, openTile, pressOk, typing } from '#lib/tv-nav.js';
	import { sameTimer } from '#lib/timers.js';
	import TimerDisc from '#lib/components/TimerDisc.svelte';
	import QuickFab from '#lib/components/QuickFab.svelte';
	import { labelOf, speakLocal } from '#lib/read-aloud.js';
	import { quickItems, type QuickKey } from '#lib/quick.js';
	import { VOICE_PHRASES } from '#lib/voice/phrases.js';
	import {
		KIOSK_FRESH_MS,
		kioskSession,
		kioskSettled,
		setKioskContext,
		type KioskMember,
		type KioskPager,
		type SessionResult
	} from '#lib/kiosk.js';
	import { LiveConnection } from '#lib/live.svelte.js';
	import { greetingFor, hourIn, localDate } from '#lib/time.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	/** Nach so viel Inaktivität wird das angemeldete Mitglied automatisch abgemeldet. */
	const IDLE_LOGOUT_MS = 60_000;
	/** …und das Tablet kehrt zur Startseite zurück. */
	const IDLE_HOME_MS = 120_000;
	/** Spieleabend läuft: kein Bildschirmschoner, kein Rücksprung zur Startseite */
	const partyOpen = $derived(page.url.pathname.startsWith('/kiosk/spiele'));
	const PING_EVERY_MS = 45_000;
	/** Nachts wird nach so viel Ruhe abgedunkelt */
	const NIGHT_DIM_AFTER_MS = 30_000;
	/** Hinweise und Wetter im Bildschirmschoner auffrischen */
	const SAVER_REFRESH_MS = 10 * 60_000;
	/** Sicherheitsnetz, falls Live-Updates ausfallen */
	const REFRESH_EVERY_MS = 5 * 60_000;
	/** Erst so lange ohne Live-Verbindung melden – kurzes Neuverbinden ist kein Ausfall */
	const OFFLINE_AFTER_MS = 15_000;
	/** Ab dieser Ausfallzeit berichtet das Tablet, was es verpasst hat */
	const REPORT_AFTER_MS = 2 * 60_000;

	type NavItem = {
		href: string;
		label: string;
		icon: typeof House;
		badge?: 'chores' | 'shopping' | 'family';
	};
	const NAV = $derived<NavItem[]>([
		{ href: '/kiosk', label: 'Start', icon: House },
		{ href: '/kiosk/calendar', label: 'Kalender', icon: CalendarDays },
		{ href: '/kiosk/chores', label: 'Aufgaben', icon: ListChecks, badge: 'chores' as const },
		{ href: '/kiosk/rewards', label: 'Belohnung', icon: Gift },
		{ href: '/kiosk/garden', label: 'Garten', icon: Sprout },
		{ href: '/kiosk/shopping', label: 'Einkauf', icon: ShoppingCart, badge: 'shopping' as const },
		{ href: '/kiosk/meals', label: 'Essen', icon: Utensils },
		{ href: '/kiosk/family', label: 'Familie', icon: UsersRound, badge: 'family' as const },
		...(data.travel.school
			? [{ href: '/kiosk/school', label: 'Schule', icon: GraduationCap }]
			: []),
		...(data.travel.unterwegs ? [{ href: '/kiosk/unterwegs', label: 'Unterwegs', icon: Bus }] : []),
		...(data.health ? [{ href: '/kiosk/health', label: 'Gesundheit', icon: HeartPulse }] : [])
	]);
	/** Ab neun Einträgen wird die Leiste enger, damit alles auf 800 px Höhe passt */
	const compactNav = $derived(NAV.length > 8);
	/** Ab 11 Einträgen noch enger, damit alles auf 800 px Höhe passt */
	const denseNav = $derived(NAV.length > 10);
	/** Aufsteh-Ampel im Nachtmodus: je Kind mit Aufstehzeit */
	const ampel = $derived(
		data.ampel.flatMap((a) => {
			const member = data.members.find((m) => m.id === a.memberId);
			const s = ampelState(
				a.wakeTimes,
				a.yellowMinutes,
				localDate(now, data.family.timezone),
				localTime(now, data.family.timezone)
			);
			return member && s ? [{ member, ...s, waitPoints: a.waitPoints }] : [];
		})
	);

	/** Welche große Ansicht die Startseite gerade zeigt (die fehlt dann im Schnellzugriff) */
	let showing = $state<QuickKey | null>(null);
	/** Blättern der Startseite (Knopf ganz rechts in der Leiste) */
	let pager = $state<KioskPager | null>(null);
	/** Von der Kamera erkannt und gerade begrüßt */
	let recognized = $state<string | null>(null);
	const onStart = $derived(page.url.pathname === '/kiosk');
	/** Schnellzugriff unten rechts: was gerade oder vor kurzem dran ist */
	const quick = $derived.by(() => {
		const name = (id: string) => data.members.find((m) => m.id === id)?.displayName ?? '';
		const fresh = data.quick.day === localDate(now, data.family.timezone);
		const items = quickItems({
			now: clock,
			timer:
				timer && timerHidden
					? {
							label: timer.label,
							seconds: Math.max(0, Math.ceil((timer.endsAt - now.getTime()) / 1000))
						}
					: null,
			moreTimers: waiting.map((t) => ({
				label: t.label,
				seconds: Math.max(0, Math.ceil((t.endsAt - now.getTime()) / 1000))
			})),
			doses: fresh
				? data.quick.doses.map((d) => ({ ...d, who: name(d.memberId) })).filter((d) => d.who)
				: [],
			discreet: !activeMember && !data.babysitterUntil,
			babysitter: data.babysitterUntil
				? { until: localTime(new Date(data.babysitterUntil), data.family.timezone) }
				: null,
			morning: fresh ? data.quick.morning : null,
			morningKids: data.quick.morningKids.map(name).filter(Boolean),
			evening: fresh
				? data.quick.evening.map((c) => ({ ...c, name: name(c.memberId) })).filter((c) => c.name)
				: [],
			ampel: ampel.map((a) => ({ name: a.member.displayName, state: a.state, wake: a.wake })),
			party: partyOpen ? null : data.quick.party
		});
		return page.url.pathname === '/kiosk' ? items.filter((i) => i.key !== showing) : items;
	});

	let now = $state(new Date());
	/** Uhrzeit der Familie („HH:MM“) */
	const clock = $derived(localTime(now, data.family.timezone));
	/** Seit wann keine Live-Verbindung (null: verbunden) und wann zuletzt aktuell */
	let offlineSince = $state<number | null>(null);
	let freshAt = $state(Date.now());
	/** Das Gerät selbst hat kein Netz (WLAN) – dann liegt es nicht am Server */
	let deviceOffline = $state(false);
	/** Lokale Ausweichadresse (P14): läuft das Tablet gerade im Heimnetz? Ticket dorthin */
	let onLocal = $state(false);
	let handoffUrl = $state<string | null>(null);
	const HANDOFF_KEY = 'famhub.handoff';
	const HANDOFF_REFRESH_MS = 12 * 60 * 60_000;
	function readHandoff(): { url: string; at: number; local: string } | null {
		try {
			return JSON.parse(localStorage.getItem(HANDOFF_KEY) ?? 'null') as {
				url: string;
				at: number;
				local: string;
			} | null;
		} catch {
			return null;
		}
	}
	/** Durchsage vom Handy (DZ-17): einmal je Tablet abspielen, auch nach Neuladen nicht doppelt */
	const ANNOUNCED_KEY = 'famhub.announced';
	let announcement = $state<{ id: string; text: string; from: string } | null>(null);
	let announceTimer: ReturnType<typeof setTimeout> | null = null;
	function playedAnnouncements(): string[] {
		try {
			const v: unknown = JSON.parse(localStorage.getItem(ANNOUNCED_KEY) ?? '[]');
			return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
		} catch {
			return [];
		}
	}
	function gong() {
		try {
			const ctx = new AudioContext();
			[659, 523].forEach((f, i) => {
				const o = ctx.createOscillator();
				const g = ctx.createGain();
				o.frequency.value = f;
				g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.45);
				g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + i * 0.45 + 0.02);
				g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.45 + 0.9);
				o.connect(g).connect(ctx.destination);
				o.start(ctx.currentTime + i * 0.45);
				o.stop(ctx.currentTime + i * 0.45 + 1);
			});
			setTimeout(() => void ctx.close(), 2000);
		} catch {
			// Kein Ton möglich: dann nur anzeigen
		}
	}
	$effect(() => {
		const list = data.announcements;
		const played = playedAnnouncements();
		const next = list.find((a) => !played.includes(a.id));
		if (!next) return;
		localStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...played, next.id].slice(-20)));
		announcement = { id: next.id, text: next.text || '🔔 Gong', from: next.from };
		wake();
		if (next.gong) gong();
		if (next.text && voiceControl && !data.deviceProfile.night) {
			const say = `Durchsage von ${next.from}: ${next.text}`;
			setTimeout(() => void voiceControl?.announce(say), next.gong ? 1400 : 0);
		}
		if (announceTimer) clearTimeout(announceTimer);
		announceTimer = setTimeout(() => (announcement = null), 60_000);
	});
	async function candlesOut() {
		await fetch('/kiosk/candles', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ on: false })
		}).catch(() => {});
	}
	let pinFor = $state<string | null>(null);
	/** Anmelden per Bestätigung auf dem Handy */
	let phoneFor = $state<string | null>(null);
	/** Putz-Modus: 60 Sekunden kein Tippen */
	let cleaning = $state(false);
	/** Gesicht zeigen: offen; mit memberId nur für diese Person prüfen */
	/** Anmelden per Gesicht oder Stimme (mit memberId: nur diese Person prüfen) */
	let scanFor = $state<{ kind: 'face' | 'voice'; memberId: string | null } | null>(null);
	/** Einlernen am Tablet (vom Handy angestoßen) – bleibt offen, bis es hier geschlossen wird */
	let faceEnroll = $state<{ token: string; name: string; kind: 'face' | 'voice' } | null>(null);
	let enrollSeen: string | null = null;
	let pinAttempt = $state(0);
	let pinError = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let dimmed = $state(false);
	let saver = $state<SaverData | null>(null);
	let saverLoading = false;
	let saverLoadedAt = 0;
	let afterSignIn: (() => void) | null = null;
	/** Wer sich zuletzt hier am Tablet ausgewiesen hat und wann (für persönliche Wahl) */
	const signedIn_: { id: string | null; at: number } = { id: null, at: 0 };
	let lastActivity = Date.now();
	let lastPing = Date.now();
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	let voiceControl = $state<{
		announce: (text: string, quiet?: boolean) => Promise<boolean>;
		ask: (text: string) => Promise<void>;
		asking: () => boolean;
		gesture: (kind: GestureKind) => unknown;
	}>();
	/** Sprach-Timer („zwei Minuten Zähneputzen“) */
	type KioskTimer = {
		/** Endzeit liegt auf dem Server (überlebt Neuladen; bei Ausfall klingeln die Handys) */
		id: string | null;
		total: number;
		endsAt: number;
		label: string;
		rang: boolean;
		/** Groß gezeigt seit; nach TIMER_FOLD_MS einmal von selbst in den Schnellzugriff */
		foldAt: number | null;
	};
	let timer = $state<KioskTimer | null>(null);
	/** Weitere laufende Timer (P10): klingeln auch, stehen bis dahin im Schnellzugriff */
	let waiting = $state<KioskTimer[]>([]);
	/** Ein laufender Timer verdeckt sonst Aufgaben und Listen unten rechts */
	const TIMER_FOLD_MS = 8000;
	/** Timer verkleinert: läuft weiter, steht im Schnellzugriff */
	let timerHidden = $state(false);
	/** Bericht nach Neustart oder Ausfall: was das Tablet verpasst hat */
	let report = $state<{ title: string; lines: string[] } | null>(null);
	let morningTriedAt = 0;

	const live = new LiveConnection();

	const activeMember = $derived(
		(data.members.find((m) => m.id === data.activeMemberId) as KioskMember | undefined) ?? null
	);
	/**
	 * Vorlese-Modus (P12): Wer noch nicht lesen kann, hört, was er antippt – die Aktion läuft
	 * trotzdem. Dazu „Was kommt jetzt?“ unten in der Leiste.
	 */
	const readAloud = $derived(
		!!activeMember &&
			!!(data.members.find((m) => m.id === activeMember.id) as { readAloud?: boolean } | undefined)
				?.readAloud
	);
	/** Barrierefreiheitsprofil (P14) der erkannten Person: Stimme und Antwortkarte */
	const a11y = $derived(
		(data.members.find((m) => m.id === activeMember?.id) as { a11y?: A11yProfile } | undefined)
			?.a11y ?? NO_PROFILE
	);
	$effect(() => {
		if (!readAloud) return;
		const onTap = (e: PointerEvent) => {
			const text = labelOf(e.target);
			if (text) speakLocal(text);
		};
		document.addEventListener('pointerdown', onTap, true);
		return () => document.removeEventListener('pointerdown', onTap, true);
	});
	async function whatNext() {
		const res = await fetch('/kiosk/vorlesen');
		const { say } = (await res.json()) as { say: string };
		notify(say);
		// Nach dem Antippen-Vorlesen („Was kommt jetzt?“) die eigentliche Antwort sagen
		setTimeout(() => speakLocal(say), 900);
	}

	/** Morgenansicht offen: kein Bildschirmschoner, nicht abdunkeln */
	const morningShown = $derived.by(() => {
		const morning = (page.data as { morning?: MorningView }).morning;
		return (
			page.url.pathname === '/kiosk' &&
			!!morning?.children.some((c) => c.leaveAt) &&
			inWindow(morning.window, localTime(now, data.family.timezone))
		);
	});
	/** Tag, Abend (warm, gedimmt) oder Nacht (nur Ampel und Uhr) */
	const daypart = $derived(
		dayPhase({
			now: clock,
			nightStart: data.screensaver.nightStart,
			nightEnd: data.screensaver.nightEnd,
			bedtimes: data.bedtimes,
			ampelWaiting: ampel.some((a) => a.state !== 'green'),
			eveningEarly: data.quick.evening.some((c) => c.early && clock >= c.from && clock < c.until)
		})
	);
	const night = $derived(daypart.phase === 'night' && !morningShown);
	/** Farbpalette des ganzen Kiosk: morgens mit Aufbruch immer die Tagespalette */
	const palette = $derived(night ? 'night' : morningShown ? 'day' : daypart.phase);
	const offlineShown = $derived(
		deviceOffline || (offlineSince !== null && now.getTime() - offlineSince > OFFLINE_AFTER_MS)
	);
	/** Geräteprofil (P14): Wer sich an diesem Tablet anmelden kann */
	const pickable = $derived(
		data.deviceProfile.members.length
			? data.members.filter((m) => data.deviceProfile.members.includes(m.id))
			: data.members
	);
	const pinMember = $derived(data.members.find((m) => m.id === pinFor) ?? null);
	const phoneMember = $derived(data.members.find((m) => m.id === phoneFor) ?? null);
	const faceMember = $derived(data.members.find((m) => m.id === scanFor?.memberId) ?? null);
	$effect(() => {
		const request = data.enroll;
		if (request && request.token !== enrollSeen) {
			enrollSeen = request.token;
			faceEnroll = { token: request.token, name: request.name, kind: request.kind };
		}
	});
	const greeting = $derived(greetingFor(hourIn(now, data.family.timezone)));
	const dateLabel = $derived(
		new Intl.DateTimeFormat('de-DE', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			timeZone: data.family.timezone
		}).format(now)
	);
	/** Hat die angemeldete Person heute Geburtstag? */
	const birthdayToday = $derived(
		!!activeMember &&
			data.special.some(
				(d) => d.days === 0 && d.kind === 'birthday' && d.memberId === activeMember.id
			)
	);

	function notify(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = null), 4000);
	}

	setKioskContext({
		get activeMember() {
			return activeMember;
		},
		withMember(action, prompt = 'Wer bist du? Tippe unten auf dein Bild 👇', opts) {
			if (opts?.once) {
				// Persönliche Wahl: nur für jemanden, der sich gerade eben ausgewiesen hat. Danach
				// muss sich die nächste Person (oder dieselbe) wieder neu melden.
				const fresh =
					!!activeMember &&
					signedIn_.id === activeMember.id &&
					Date.now() - signedIn_.at < KIOSK_FRESH_MS;
				if (fresh) {
					signedIn_.at = 0;
					action();
				} else void askFresh(action, prompt);
				return;
			}
			if (activeMember) action();
			else {
				afterSignIn = action;
				notify(prompt);
			}
		},
		notify,
		say(text) {
			void voiceControl?.announce(text);
		},
		showing(board) {
			showing = board;
		},
		pager(p) {
			pager = p;
		},
		get recognized() {
			return recognized;
		},
		clearRecognized() {
			recognized = null;
		}
	});

	// Handy als Fernbedienung: Befehle liegen bereit → abholen statt alles neu zu laden
	$effect(() => {
		live.onTopic = (topic) => {
			if (topic !== 'remote') return false;
			void pullRemote();
			return true;
		};
		void pullRemote();
		return () => (live.onTopic = null);
	});

	$effect(() => live.start());

	// ---- Fernseher: Fernbedienung und Handy -------------------------------------------
	/** Fernseher: kein Touch, keine Kamera, kein Mikro – Pfeiltasten, OK, Zurück, Farbtasten */
	const tv = $derived(data.deviceProfile.kind === 'tv');
	/** Hilfe mit Tasten und QR-Code zur Handy-Fernbedienung */
	let tvHelp = $state(false);
	/** Antwort auf einen Befehl vom Handy, wenn hier kein Mikro (und keine Sprachsteuerung) läuft */
	let remoteReply = $state<{ said: string; text: string; from: string } | null>(null);
	let remoteReplyTimer: ReturnType<typeof setTimeout> | undefined;
	let pulling = false;

	$effect(() => {
		if (!tv) return;
		// Beim ersten Start einmal zeigen, wie man den Fernseher bedient
		if (sessionStorage.getItem('famhub.tvhelp')) return;
		sessionStorage.setItem('famhub.tvhelp', '1');
		tvHelp = true;
	});

	function goBack() {
		if (tvHelp) {
			tvHelp = false;
			return;
		}
		if (remoteReply) {
			remoteReply = null;
			return;
		}
		if (dialogOpen()) {
			closeDialog();
			return;
		}
		if (page.url.pathname !== '/kiosk') history.back();
	}

	function runKey(key: RemoteKey) {
		wake();
		if (key === 'ok') pressOk();
		else if (key === 'back') goBack();
		else if (key === 'home') void goto('/kiosk');
		else moveFocus(key);
	}

	function onKey(e: KeyboardEvent) {
		wake();
		if (!tv || (typing(e.target) && e.key !== 'Escape')) return;
		const action = keyAction(e.key, e.keyCode);
		if (!action) return;
		e.preventDefault();
		if ('key' in action) runKey(action.key);
		else if ('area' in action) void goto(areaPath(action.area) ?? '/kiosk');
		else if (page.url.pathname === '/kiosk') openTile(action.digit);
	}

	async function pullRemote() {
		if (pulling) return;
		pulling = true;
		try {
			const res = await fetch('/kiosk/remote', { method: 'POST' });
			if (!res.ok) return;
			const { commands } = (await res.json()) as {
				commands: { cmd: RemoteCommand; from: string }[];
			};
			for (const c of commands) await runRemote(c.cmd, c.from);
		} catch {
			// Netz weg: der nächste Befehl holt alles nach
		} finally {
			pulling = false;
		}
	}

	async function runRemote(cmd: RemoteCommand, from: string) {
		wake();
		if (cmd.kind === 'key') runKey(cmd.key);
		else if (cmd.kind === 'go') await goto(areaPath(cmd.area) ?? '/kiosk');
		else await askFromPhone(cmd.text, from);
	}

	type PhoneReply = {
		say?: string;
		show?: string;
		message?: string;
		navigate?: string;
		navigateTo?: string;
		timer?: { seconds: number; label: string; id?: string; endsAt?: number };
	};

	/** Befehl vom Handy wie gesprochen ausführen; ohne Mikro hier: Antwort groß zeigen */
	async function askFromPhone(text: string, from: string) {
		if (voiceControl) return voiceControl.ask(text);
		clearTimeout(remoteReplyTimer);
		remoteReply = { said: text, text: 'Moment …', from };
		let reply: PhoneReply | null;
		try {
			const res = await fetch('/kiosk/voice', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text, via: 'remote' })
			});
			reply = (await res.json()) as PhoneReply;
		} catch {
			reply = null;
		}
		remoteReply = {
			said: text,
			text: reply?.show ?? reply?.say ?? reply?.message ?? 'Das hat gerade nicht geklappt.',
			from
		};
		const target = reply?.navigateTo ?? reply?.navigate;
		if (target?.startsWith('/kiosk')) void goto(target);
		const t = reply?.timer;
		if (t) startTimer(t.seconds, t.label, t.id ?? null, t.endsAt ?? Date.now() + t.seconds * 1000);
		void invalidateAll();
		remoteReplyTimer = setTimeout(() => (remoteReply = null), 20_000);
	}

	$effect(() => {
		const update = () => (deviceOffline = !navigator.onLine);
		update();
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		return () => {
			window.removeEventListener('online', update);
			window.removeEventListener('offline', update);
		};
	});

	/**
	 * Gerätehelligkeit über Fully Kiosk: abends dunkler, nachts fast aus (ein schwarzer
	 * Hintergrund allein reicht beim TFT-Display nicht). Tagsüber gilt wieder die eigene
	 * Einstellung des Geräts.
	 */
	let dayBrightness: number | null = null;
	let setBrightness: number | null = null;
	$effect(() => {
		const phase = palette;
		const { late } = daypart;
		const off = dimmed;
		const f = fully();
		if (!f?.setScreenBrightness || !f.getScreenBrightness) return;
		try {
			const current = Number(f.getScreenBrightness());
			// Selbst verstellt (oder noch nie von uns gesetzt): das ist die Helligkeit am Tag
			if (setBrightness === null || current !== setBrightness) dayBrightness = current;
			const day = dayBrightness ?? current;
			if (phase === 'day') {
				if (setBrightness !== null && current !== day) f.setScreenBrightness(day);
				setBrightness = null;
			} else {
				const target = brightnessFor(phase, late, day, off);
				if (target !== current) f.setScreenBrightness(target);
				setBrightness = target;
			}
		} catch {
			// Ohne Fully-Schnittstelle bleibt die Helligkeit, wie sie ist
		}
	});

	// Ausweichadresse (P14): auf der Hauptadresse ein Ticket fürs Heimnetz bereithalten
	$effect(() => {
		const local = data.localUrl;
		onLocal = !!local && location.origin === local;
		if (!local || onLocal) {
			handoffUrl = null;
			return;
		}
		const stored = readHandoff();
		if (stored && stored.local === local && Date.now() - stored.at < HANDOFF_REFRESH_MS) {
			handoffUrl = stored.url;
			return;
		}
		void fetch('/kiosk/handoff', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: '{}'
		})
			.then((r) => (r.ok ? (r.json() as Promise<{ url?: string }>) : null))
			.then((j) => {
				if (!j?.url) return;
				handoffUrl = j.url;
				localStorage.setItem(HANDOFF_KEY, JSON.stringify({ url: j.url, at: Date.now(), local }));
			})
			.catch(() => {});
	});

	// Im Heimnetz: zurück zur Hauptadresse, sobald sie wieder antwortet
	$effect(() => {
		if (!onLocal) return;
		let stopped = false;
		const check = async () => {
			try {
				const r = await fetch('/kiosk/handoff/primary');
				const j = (await r.json()) as { ok?: boolean; url?: string };
				if (j.ok && j.url && !stopped) location.href = j.url;
			} catch {
				// Weiter im Heimnetz
			}
		};
		const first = setTimeout(() => void check(), 5_000);
		const every = setInterval(() => void check(), PRIMARY_CHECK_MS);
		return () => {
			stopped = true;
			clearTimeout(first);
			clearInterval(every);
		};
	});

	$effect(() => {
		const tick = setInterval(() => {
			now = new Date();
			const t = now.getTime();
			const idle = t - lastActivity;
			if (activeMember) {
				if (idle > IDLE_LOGOUT_MS) void signOut();
				else if (t - lastPing > PING_EVERY_MS && idle < PING_EVERY_MS) {
					lastPing = t;
					void kioskSession('PUT');
				}
			}
			if (live.connected) {
				if (offlineSince !== null && t - offlineSince > REPORT_AFTER_MS) {
					void catchUp(offlineSince);
				}
				offlineSince = null;
				freshAt = t;
			} else offlineSince ??= t;
			// Internet weg, WLAN da: im Heimnetz weitermachen (P14)
			if (
				handoffUrl &&
				shouldGoLocal({
					onLocal,
					hasTicket: true,
					deviceOffline,
					offlineMs: offlineSince === null ? 0 : t - offlineSince
				})
			) {
				location.href = handoffUrl;
			}
			dimmed = idle > NIGHT_DIM_AFTER_MS && night;
			if (
				saver &&
				(night || data.trip.away || data.screensaver.minutes === 0 || data.screensaver.photos === 0)
			) {
				saver = null;
			} else if (saver && t - saverLoadedAt > SAVER_REFRESH_MS) {
				void loadSaver();
			} else if (
				!saver &&
				!pinFor &&
				!data.trip.away &&
				!morningShown &&
				!partyOpen &&
				saverDue({
					idleMs: idle,
					minutes: data.screensaver.minutes,
					photos: data.screensaver.photos,
					night
				})
			) {
				void loadSaver();
			}
			if (timer && !timer.rang && !timerHidden && timer.foldAt && t >= timer.foldAt) {
				timer.foldAt = null;
				timerHidden = true;
			}
			// Ein wartender Timer ist um: nach vorn holen, damit er groß klingelt
			const due = waiting.find((w) => t >= w.endsAt);
			if (due) {
				waiting = [...waiting.filter((w) => w !== due), ...(timer && !timer.rang ? [timer] : [])];
				timer = due;
				timerHidden = false;
			}
			if (timer && !timer.rang && t >= timer.endsAt) {
				timer.rang = true;
				// Zeit um: wieder groß zeigen
				timerHidden = false;
				void announceWhenFree(VOICE_PHRASES.timerDone);
				const done = timer;
				void timerDone(done.id);
				setTimeout(() => {
					if (timer === done) nextTimer();
				}, 8000);
			}
			// Neue Version auf dem Server: neu laden, sobald niemand am Tablet ist
			if (updated.current && idle > IDLE_LOGOUT_MS && !activeMember && !partyOpen) {
				location.reload();
				return;
			}
			// Beim Spieleabend schaut man nur zu und tippt am Handy – nicht heimlich zurückspringen
			if (idle > IDLE_HOME_MS && page.url.pathname !== '/kiosk' && !partyOpen) {
				lastActivity = t;
				void goto('/kiosk');
			}
		}, 1000);
		const refresh = setInterval(() => void invalidateAll(), REFRESH_EVERY_MS);
		return () => {
			clearInterval(tick);
			clearInterval(refresh);
		};
	});

	function onActivity() {
		lastActivity = Date.now();
		dimmed = false;
		// Ohne Bewegungserkennung von Fully: Morgen-Ansage beim ersten Antippen
		if (!fully()?.bind) void morningHello();
	}

	type Fully = {
		bind?: (event: string, code: string) => void;
		getScreenBrightness?: () => number | string;
		setScreenBrightness?: (value: number) => void;
	};
	function fully() {
		return (window as unknown as { fully?: Fully }).fully;
	}

	/**
	 * Ansagen, sobald die Sprachsteuerung frei ist: hört oder spricht sie gerade (Nachfrage,
	 * andere Ansage), sonst ginge „Die Zeit ist um!“ verloren. Höchstens 20 Sekunden lang.
	 */
	function startTimer(seconds: number, label: string, id: string | null, endsAt: number) {
		// Gleicher Name ersetzt; ein anderer laufender Timer wartet weiter (P10)
		const same = (t: KioskTimer) => (id !== null && t.id === id) || sameTimer(t.label, label);
		const prev = timer;
		waiting = [
			...waiting.filter((t) => !same(t)),
			...(prev && !prev.rang && !same(prev) ? [prev] : [])
		].sort((a, b) => a.endsAt - b.endsAt);
		timerHidden = false;
		timer = {
			id,
			total: seconds,
			endsAt,
			label,
			rang: false,
			foldAt: seconds > 20 ? Date.now() + TIMER_FOLD_MS : null
		};
	}

	/** Der große Timer ist weg: der nächste wartende rückt nach (verkleinert) */
	function nextTimer() {
		const [next, ...rest] = waiting;
		timer = next ?? null;
		waiting = rest;
		if (next) timerHidden = true;
	}

	/** Per Sprache gestoppt („Stopp den Kuchen-Timer“) */
	function stopTimers(ids: string[]) {
		waiting = waiting.filter((t) => !t.id || !ids.includes(t.id));
		if (timer?.id && ids.includes(timer.id)) nextTimer();
	}

	function timerDone(id: string | null) {
		if (!id) return;
		void fetch('/kiosk/timer', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ id })
		}).catch(() => {});
	}

	type CatchUp = {
		now: number;
		running: { id: string; seconds: number; label: string; endsAt: number } | null;
		timers?: { id: string; seconds: number; label: string; endsAt: number }[];
		missed: { label: string; endsAt: number }[];
		changes: { summary: string; who: string | null }[];
	};

	/** Nach dem Start oder einem Ausfall: Timer übernehmen, Verpasstes berichten */
	async function catchUp(since: number | null) {
		let res: CatchUp;
		try {
			const r = await fetch(`/kiosk/timer${since ? `?since=${since}` : ''}`);
			if (!r.ok) return;
			res = (await r.json()) as CatchUp;
		} catch {
			return;
		}
		// Uhr des Tablets kann abweichen: Restzeit zählt, nicht die Uhrzeit
		const skew = Date.now() - res.now;
		if (!timer) {
			// Der nächste zuletzt: er wird der große, die anderen warten
			const all = res.timers ?? (res.running ? [res.running] : []);
			for (const t of [...all].reverse()) startTimer(t.seconds, t.label, t.id, t.endsAt + skew);
		}
		const lines = [
			...res.missed.map(
				(m) =>
					`Timer${m.label ? ` „${m.label}“` : ''} ist um ${localTime(new Date(m.endsAt), data.family.timezone)} abgelaufen.`
			),
			...res.changes.map((c) => (c.who ? `${c.who}: ${c.summary}` : c.summary))
		];
		if (lines.length === 0) return;
		const from = since ? localTime(new Date(since), data.family.timezone) : null;
		report = {
			title: from
				? `Während das Tablet weg war (seit ${from})`
				: 'Verpasst, während das Tablet aus war',
			lines
		};
		if (res.missed.length) void announceWhenFree(lines[0]);
	}

	$effect(() => {
		void catchUp(null);
	});

	async function announceWhenFree(text: string) {
		const until = Date.now() + 20_000;
		while (voiceControl && Date.now() < until) {
			if (await voiceControl.announce(text)) return;
			await new Promise((r) => setTimeout(r, 500));
		}
	}

	/** Nach dem Erkennen am Gesicht: persönliche Begrüßung (der Server entscheidet, ob und was) */
	async function greet() {
		if (!data.voice.enabled || !voiceControl) return;
		try {
			const res = await fetch('/kiosk/greeting', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}'
			});
			if (!res.ok) return;
			const { say, quiet } = (await res.json()) as { say: string | null; quiet?: boolean };
			if (say) await voiceControl.announce(say, !!quiet);
		} catch {
			// Kein Server: dann eben ohne Begrüßung
		}
	}

	/**
	 * Kamera bleibt an: jemand wurde gesehen. Erkannte Personen bekommen (höchstens alle
	 * 3 Stunden) eine Begrüßung – freundlich oder frech, je nach Einstellung. Rückgabe: wie lange
	 * die Kamera danach Ruhe gibt.
	 */
	// ---------------------------------------------------------------------------
	// Wer ist im Raum? (P4) Die Kamera meldet alle paar Sekunden die Gesichter; der Server sagt,
	// wer wer ist, das Tablet beruhigt das gegen Flackern und meldet Änderungen zurück.
	const tracker = new PresenceTracker();
	let room = $state<Presence>(EMPTY_PRESENCE);
	let roomSent = '';
	let roomSentAt = 0;
	async function faces(list: { vectors: number[][]; near: boolean }[]) {
		let ids: (string | null)[] = [];
		let unsure: boolean[] = [];
		if (list.length) {
			const res = await fetch('/kiosk/presence', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ faces: list.map((f) => ({ vectors: f.vectors, near: f.near })) })
			}).catch(() => null);
			if (!res?.ok) return;
			const answer = (await res.json()) as { ids: (string | null)[]; unsure?: boolean[] };
			ids = answer.ids;
			unsure = answer.unsure ?? [];
		}
		room = tracker.update(
			list.map((f, i) => ({ memberId: ids[i] ?? null, near: f.near, unsure: unsure[i] ?? false })),
			Date.now()
		);
		const key = JSON.stringify([room.members, room.strangers]);
		if (key === roomSent && Date.now() - roomSentAt < 60_000) return;
		roomSent = key;
		roomSentAt = Date.now();
		void fetch('/kiosk/presence', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ state: { ids: room.members, strangers: room.strangers } })
		}).catch(() => {});
	}
	const party = $derived(data.company?.mode === 'party');
	/** Besuch angesagt oder Unbekannte im Raum: keine Namen, Medizin, Punkte, Abwesenheiten, Nachrichten */
	const visitors = $derived(!party && (data.visitors || room.strangers));
	const cameraOff = $derived(
		!!data.cameraOffUntil && new Date(data.cameraOffUntil).getTime() > now.getTime()
	);
	const roomNames = $derived(
		room.members
			.map((id) => data.members.find((m) => m.id === id)?.displayName)
			.filter((n): n is string => !!n)
	);
	// ---------------------------------------------------------------------------
	// Gesten (P5): Daumen beantworten Rückfragen oder bewerten, offene Hand = Kamera aus,
	// Hand ans Ohr = nochmal, Wischen = zurück
	let gestureHold = $state<{ kind: GestureKind; share: number } | null>(null);
	let gestureNote = $state<string | null>(null);
	let noteTimer: ReturnType<typeof setTimeout> | undefined;
	/** Kleine Kinder: ein Nein per Daumen muss bestätigt werden */
	let confirmNoUntil = 0;
	const GESTURE_HINT: Record<GestureKind, string> = {
		yes: '👍',
		no: '👎',
		stop: '✋',
		repeat: '👂',
		back: '👈'
	};
	function note(text: string) {
		gestureNote = text;
		clearTimeout(noteTimer);
		noteTimer = setTimeout(() => (gestureNote = null), 4000);
	}
	function holding(progress: { kind: GestureKind; share: number } | null) {
		gestureHold = progress;
	}
	function onGesture(e: GestureEvent) {
		onActivity();
		if (e.kind === 'paused') return note('Gesten sind kurz aus – ihr spielt wohl gerade 😄');
		if (e.kind === 'stop') {
			note('Kamera und Mikro sind eine Stunde aus.');
			return void camera(60);
		}
		const me = data.members.find((m) => m.id === activeMember?.id);
		const kid =
			me?.role === 'child' ? ageOn(me.birthday, localDate(new Date(), data.family.timezone)) : null;
		if (e.kind === 'no' && kid !== null && kid < 6 && voiceControl?.asking()) {
			if (Date.now() > confirmNoUntil) {
				confirmNoUntil = Date.now() + 8000;
				return note('Wirklich nein? Dann nochmal Daumen runter.');
			}
		}
		confirmNoUntil = 0;
		const done = voiceControl?.gesture(e.kind);
		if (!done && (e.kind === 'yes' || e.kind === 'no'))
			note('Gerade gibt es nichts zu beantworten.');
	}

	async function camera(minutes: number) {
		await fetch('/kiosk/presence', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ cameraOff: minutes })
		}).catch(() => {});
		if (minutes > 0) room = EMPTY_PRESENCE;
		await invalidateAll();
	}

	async function seen(vectors: number[][]): Promise<number> {
		const res = await fetch('/kiosk/greeting/seen', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ face: vectors })
		});
		if (!res.ok) return res.status === 429 ? 120_000 : 30_000;
		const { say, name, memberId, off, quiet } = (await res.json()) as {
			say: string | null;
			name: string | null;
			memberId?: string;
			off?: boolean;
			quiet?: boolean;
		};
		if (off) return 5 * 60_000;
		if (say && voiceControl) {
			wake();
			if (memberId && !activeMember) recognized = memberId;
			await voiceControl.announce(say, !!quiet);
			return 60_000;
		}
		// Erkannt, aber gerade schon begrüßt – oder ein Gast: kurz Ruhe
		return name ? 45_000 : 8_000;
	}

	/** Erste Bewegung am Morgen: den Tag ansagen (der Server entscheidet, ob es Zeit ist) */
	async function morningHello() {
		if (!data.voice.enabled || !voiceControl) return;
		const day = localDate(new Date(), data.family.timezone);
		if (localStorage.getItem('famhub.morningSaid') === day) return;
		if (Date.now() - morningTriedAt < 60_000) return;
		morningTriedAt = Date.now();
		try {
			const res = await fetch('/kiosk/morning', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ announce: true })
			});
			if (!res.ok) return;
			const { say } = (await res.json()) as { say: string | null };
			if (!say) return;
			localStorage.setItem('famhub.morningSaid', day);
			wake();
			if (page.url.pathname !== '/kiosk') await goto('/kiosk');
			await voiceControl.announce(say);
		} catch {
			// Kein Server: dann eben ohne Ansage
		}
	}

	// Selbsttest und Akku: kurz nach dem Start und alle 10 Minuten an den Server
	$effect(() => {
		const first = setTimeout(() => void reportStatus(), 15_000);
		const every = setInterval(() => void reportStatus(), 10 * 60_000);
		return () => {
			clearTimeout(first);
			clearInterval(every);
		};
	});

	$effect(() => {
		const w = window as unknown as { famhubMotion?: () => void };
		// Personen-Tor: Läuft die Kamera ohnehin (Kamera bleibt an), zählt nur ein Gesicht –
		// keine Katze, kein Vorhang. Dann kommt die Morgen-Ansage über `onpresence`.
		w.famhubMotion = () => {
			if (!(data.face.watch && data.voice.enabled)) void morningHello();
		};
		// Fully Kiosk (Plus) meldet Bewegung vor der Kamera
		fully()?.bind?.('onMotion', 'window.famhubMotion && window.famhubMotion()');
		return () => delete w.famhubMotion;
	});

	async function loadSaver() {
		if (saverLoading) return;
		saverLoading = true;
		saverLoadedAt = Date.now();
		try {
			const res = await fetch('/kiosk/screensaver');
			if (!res.ok) return;
			const next = (await res.json()) as SaverData;
			const starting = !saver;
			// Inzwischen jemand am Tablet? Dann nicht mehr starten
			if (starting && Date.now() - lastActivity < data.screensaver.minutes * 60_000) return;
			saver = next.photos.length ? next : null;
			if (starting && saver && page.url.pathname !== '/kiosk') void goto('/kiosk');
		} catch {
			// Kein Server: dann eben kein Bildschirmschoner
		} finally {
			saverLoading = false;
		}
	}

	/** Bildschirmschoner beenden (Antippen, Taste, Sprache) */
	function wake() {
		onActivity();
		saver = null;
	}

	/** Läuft gerade eine Anmeldung samt der Aktion danach? */
	let signingIn: Promise<void> | null = null;

	function signedIn() {
		const run = (async () => {
			pinFor = null;
			pinError = null;
			notice = null;
			await invalidateAll();
			signedIn_.id = data.activeMemberId;
			signedIn_.at = Date.now();
			const action = afterSignIn;
			afterSignIn = null;
			action?.();
			// Die Aktion schickt ihr Formular einen Tick später ab
			await tick();
			await new Promise((resolve) => setTimeout(resolve, 0));
		})();
		signingIn = run;
		void run.finally(() => {
			if (signingIn === run) signingIn = null;
		});
		return run;
	}

	/** Vorherige Anmeldung beenden und fragen, wer es ist – dann `action` für diese Person */
	async function askFresh(action: () => void, prompt: string) {
		// Erst die laufende Anmeldung und ihre Eingabe fertig werden lassen
		if (signingIn) await signingIn;
		await kioskSettled();
		if (activeMember) {
			await kioskSession('DELETE');
			await invalidateAll();
		}
		afterSignIn = () => {
			signedIn_.at = 0;
			action();
		};
		notify(prompt);
	}

	async function signOut() {
		afterSignIn = null;
		await kioskSession('DELETE');
		await invalidateAll();
	}

	async function selectMember(member: (typeof data.members)[number]) {
		if (member.id === activeMember?.id) return;
		// Gesicht bzw. Stimme eingelernt: statt PIN in die Kamera schauen oder etwas sagen
		const guarded = member.hasPin || member.role === 'parent';
		if (guarded && data.face.members.includes(member.id)) {
			scanFor = { kind: 'face', memberId: member.id };
		} else if (guarded && data.voiceId.members.includes(member.id)) {
			scanFor = { kind: 'voice', memberId: member.id };
		} else if (member.hasPin) {
			pinFor = member.id;
			pinAttempt = 0;
			pinError = null;
		} else if (member.role === 'child') {
			const result = await kioskSession('POST', { memberId: member.id });
			if (result.ok) await signedIn();
			else notify(result.error ?? 'Anmeldung fehlgeschlagen.');
		} else {
			notify(`${member.displayName}: Bitte zuerst in der App eine PIN festlegen.`);
		}
	}

	/** Merkmale aus Kamera bzw. Mikrofon prüfen lassen und ggf. anmelden */
	async function scanShots(vectors: number[][]) {
		if (!scanFor) return { done: false };
		const result = await kioskSession('POST', {
			[scanFor.kind]: vectors,
			...(scanFor.memberId ? { memberId: scanFor.memberId } : {})
		});
		if (!result.ok) return { done: false, message: result.error };
		const byFace = scanFor.kind === 'face';
		setTimeout(() => {
			scanFor = null;
			void signedIn().then(() => (byFace ? greet() : undefined));
		}, 900);
		return { done: true, message: `Hallo ${result.name ?? ''}! 👋` };
	}

	async function enrollShots(vectors: number[][]) {
		if (!faceEnroll) return { done: false, message: 'Das Einlernen ist abgelaufen.' };
		try {
			const res = await fetch('/kiosk/enroll', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ token: faceEnroll.token, vectors })
			});
			const body = (await res.json()) as { ok: boolean; error?: string };
			if (!body.ok) return { done: false, message: body.error ?? 'Speichern fehlgeschlagen.' };
			const { token, kind } = faceEnroll;
			setTimeout(() => {
				if (faceEnroll?.token === token) faceEnroll = null;
			}, 4000);
			return {
				done: true,
				message: `Gespeichert! Ab jetzt reicht ${kind === 'face' ? 'dein Gesicht' : 'deine Stimme'} 🙂`
			};
		} catch {
			return { done: false, message: 'Keine Verbindung zum Server.' };
		}
	}

	const scanTitle = $derived(faceMember ? `Bist du ${faceMember.displayName}?` : 'Wer bist du?');
	const pinFallback = $derived(
		faceMember?.hasPin
			? {
					label: 'Mit PIN',
					onclick: () => {
						const id = faceMember.id;
						scanFor = null;
						pinFor = id;
						pinAttempt = 0;
						pinError = null;
					}
				}
			: undefined
	);

	function closeScan() {
		scanFor = null;
		afterSignIn = null;
	}

	function closeEnroll() {
		faceEnroll = null;
		// Falls noch offen: auf dem Server verwerfen
		if (data.enroll) void fetch('/kiosk/enroll', { method: 'DELETE' }).catch(() => {});
	}

	function isCurrent(href: string) {
		return href === '/kiosk' ? page.url.pathname === '/kiosk' : page.url.pathname.startsWith(href);
	}
</script>

<!-- Kiosk: kein Zoomen, keine Textauswahl, kein Kontextmenü -->
<svelte:head>
	<meta
		name="viewport"
		content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"
	/>
</svelte:head>

<svelte:window onpointerdown={onActivity} onkeydown={onKey} />

<!-- Farbpalette je Tageszeit für alles darunter (auch Dialoge und Bildschirmschoner) -->
<div class="kiosk contents" data-phase={palette} data-late={daypart.late} data-tv={tv}>
	<div
		class="frame flex h-screen overflow-hidden bg-canvas text-fg select-none"
		style="touch-action: manipulation;"
		oncontextmenu={(e) => e.preventDefault()}
		role="presentation"
	>
		{#if !onStart}
			<!-- Unterseiten: Bereiche als kleine Kacheln in ihrer Farbe; auf der Startseite sind es die großen -->
			<nav
				class="flex w-28 shrink-0 flex-col overflow-y-auto py-4 pr-1 pl-3 {denseNav
					? 'gap-0.5'
					: compactNav
						? 'gap-1'
						: 'gap-2'}"
				aria-label="Bereiche"
			>
				{#each NAV as item (item.href)}
					<a
						href={item.href}
						class="relative flex flex-col items-center rounded-[1.25rem] font-extrabold transition-transform active:scale-95 {denseNav
							? 'gap-0.5 py-1 text-xs'
							: compactNav
								? 'gap-1 py-1.5 text-sm'
								: 'gap-1.5 py-2 text-sm'} {isCurrent(item.href)
							? 'bg-surface text-fg'
							: 'text-muted active:bg-surface'}"
						aria-current={isCurrent(item.href) ? 'page' : undefined}
					>
						<span
							class="flex items-center justify-center rounded-[0.9rem] text-on-tile {TILE_BG[
								AREA_TILE[item.href] ?? 'purple'
							]} {denseNav ? 'size-9' : compactNav ? 'size-10' : 'size-12'}"
						>
							<item.icon
								class={denseNav ? 'size-5' : 'size-6'}
								strokeWidth={2.25}
								aria-hidden="true"
							/>
						</span>
						{item.label}
						{#if item.badge && data.badges[item.badge] > 0}
							<span
								class="absolute top-0.5 right-1.5 min-w-6 rounded-full bg-on-tile px-1.5 text-center text-xs leading-6 font-black text-white tabular-nums ring-2 ring-canvas"
								data-testid="badge-{item.badge}"
							>
								{data.badges[item.badge]}
							</span>
						{/if}
					</a>
				{/each}
			</nav>
		{/if}

		<div class="flex min-w-0 grow flex-col gap-5 {onStart ? 'px-10 pt-7 pb-6' : 'py-5 pr-6 pl-3'}">
			<header class="flex shrink-0 items-center justify-between gap-6">
				<div class="min-w-0">
					<h1
						class="leading-none font-black whitespace-nowrap {onStart
							? 'text-[3.25rem]'
							: 'text-4xl'}"
					>
						{#if birthdayToday && activeMember}
							Alles Gute, {activeMember.displayName}! <span aria-hidden="true">🎂</span>
						{:else}
							{greeting}{activeMember ? `, ${activeMember.displayName}` : ''}!
						{/if}
					</h1>
					<p
						class="mt-2 flex items-center gap-2 font-bold text-muted {onStart
							? 'text-[1.4rem]'
							: 'text-lg'}"
					>
						<span class="whitespace-nowrap">{data.family.name} · {dateLabel}</span>
						<span role="status" class="contents">
							{#if offlineShown}
								<span
									class="inline-flex items-center gap-1.5 rounded-full border border-warn/60 bg-warn-soft px-3 py-0.5 text-base text-warn"
									title={deviceOffline
										? 'Das Tablet ist nicht im WLAN. Es zeigt den letzten Stand und lädt neu, sobald das Netz zurück ist.'
										: 'Der Server antwortet gerade nicht. Das Tablet zeigt den letzten Stand und verbindet sich von selbst neu.'}
									data-testid="kiosk-offline"
								>
									<WifiOff class="size-4" aria-hidden="true" />
									{deviceOffline ? 'Kein WLAN' : 'Verbinde neu …'}
									<span class="font-normal">
										· Stand: {localTime(new Date(freshAt), data.family.timezone)}
									</span>
									{#if handoffUrl && !deviceOffline}
										<a class="font-bold underline" href={handoffUrl} data-testid="kiosk-go-local">
											Im Heimnetz weiter
										</a>
									{/if}
								</span>
							{/if}
							{#if data.candlesSince}
								<button
									type="button"
									class="inline-flex items-center gap-1.5 rounded-full bg-tile-orange/25 px-3 py-0.5 text-base"
									onclick={candlesOut}
									data-testid="kiosk-candles"
								>
									🕯️ Kerzen seit {data.candlesSince} ·
									<span class="font-bold underline">sind aus</span>
								</button>
							{/if}
							{#if onLocal}
								<span
									class="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-0.5 text-base"
									title="Das Internet ist weg – das Tablet läuft über das Heimnetz und wechselt von selbst zurück."
									data-testid="kiosk-local"
								>
									🏠 Heimnetz
								</span>
							{/if}
							{#if party}
								<span
									class="inline-flex items-center gap-1.5 rounded-full bg-tile-pink/25 px-3 py-0.5 text-base"
									data-testid="kiosk-company"
									data-mode="party"
								>
									<PartyPopper class="size-4" aria-hidden="true" />Party bis {data.company
										?.untilLabel}
								</span>
							{:else if visitors}
								<span
									class="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-0.5 text-base"
									data-testid="kiosk-company"
									data-mode="visitors"
								>
									{data.company?.mode === 'visitors'
										? `Besuch bis ${data.company.untilLabel}`
										: 'Unbekanntes Gesicht erkannt'} · Privates ausgeblendet
								</span>
							{:else if roomNames.length >= 2}
								<span
									class="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-0.5 text-base"
									data-testid="kiosk-room"
								>
									Am Tisch: {roomNames.join(', ')}
								</span>
							{/if}
							{#if data.connections}
								<span
									class="inline-flex items-center gap-1.5 text-base text-warn"
									title={data.connections}
									data-testid="kiosk-connections"
								>
									<span class="size-3 rounded-full bg-warn" aria-hidden="true"></span>
									<span class="sr-only">{data.connections}</span>
								</span>
							{/if}
						</span>
					</p>
				</div>
				<Clock timezone={data.family.timezone} {now} large={onStart} />
			</header>

			<main class="flex min-h-0 grow flex-col">
				{#if party}
					{@render partyScreen()}
				{:else}
					{@render children()}
				{/if}
			</main>

			<footer class="flex h-24 shrink-0 items-center gap-3 rounded-[1.75rem] bg-surface pr-3 pl-5">
				<div class="flex w-32 shrink-0 flex-col items-start gap-1.5">
					<p class="flex items-center gap-2 text-lg leading-tight font-extrabold text-muted">
						<span
							class="size-3 shrink-0 rounded-full {activeMember
								? 'bg-tile-green'
								: 'bg-line-strong'}"
							aria-hidden="true"
						></span>
						{activeMember ? 'Angemeldet:' : 'Wer bist du?'}
					</p>
					{#if cameraOff}
						<button
							type="button"
							class="flex items-center gap-1.5 rounded-full border border-warn/60 px-3 py-1 text-sm text-warn"
							onclick={() => void camera(0)}
							data-testid="camera-on"
						>
							<CameraOff class="size-4" aria-hidden="true" />
							Aus bis {localTime(new Date(data.cameraOffUntil!), data.family.timezone)}
							<span class="sr-only">– Kamera und Mikro wieder einschalten</span>
						</button>
					{:else if data.face.watch && data.voice.enabled && !data.trip.away}
						<FaceWatch
							paused={!!scanFor || !!faceEnroll || night || party}
							onseen={seen}
							onpresence={() => void morningHello()}
							onfaces={faces}
							group={room.members.length >= 2}
							onoff={() => void camera(60)}
							gestures={data.face.gestures}
							ongesture={onGesture}
							onholding={holding}
						/>
						{#if gestureNote}
							<p class="text-sm font-bold" role="status" data-testid="gesture-note">
								{gestureNote}
							</p>
						{:else if gestureHold}
							<!-- Geste wird erkannt: der Ring füllt sich, solange die Hand still ist -->
							<p
								class="flex items-center gap-1.5 text-sm font-bold"
								data-testid="gesture-hint"
								data-kind={gestureHold.kind}
							>
								<span
									class="relative flex size-7 items-center justify-center rounded-full"
									style="background: conic-gradient(var(--color-tile-green) {Math.round(
										gestureHold.share * 360
									)}deg, transparent 0)"
									aria-hidden="true"
								>
									<span class="flex size-5 items-center justify-center rounded-full bg-surface">
										{GESTURE_HINT[gestureHold.kind]}
									</span>
								</span>
								halten …
							</p>
						{/if}
					{/if}
				</div>
				<div class="flex min-w-0 grow items-center gap-2.5 overflow-x-auto py-1">
					{#if !activeMember && data.face.members.length}
						<button
							type="button"
							class="flex h-16 shrink-0 items-center gap-2 rounded-full bg-raised pr-4 pl-2 text-lg font-extrabold transition-transform active:scale-95"
							onclick={() => (scanFor = { kind: 'face', memberId: null })}
							data-testid="face-login"
						>
							<span
								class="flex size-12 items-center justify-center rounded-full bg-tile-green text-on-tile"
							>
								<ScanFace class="size-7" aria-hidden="true" />
							</span>
							Gesicht
						</button>
					{/if}
					{#if !activeMember && data.voiceId.members.length}
						<button
							type="button"
							class="flex h-16 shrink-0 items-center gap-2 rounded-full bg-raised pr-4 pl-2 text-lg font-extrabold transition-transform active:scale-95"
							onclick={() => (scanFor = { kind: 'voice', memberId: null })}
							data-testid="voice-login"
						>
							<span
								class="flex size-12 items-center justify-center rounded-full bg-tile-blue text-on-tile"
							>
								<AudioLines class="size-7" aria-hidden="true" />
							</span>
							Stimme
						</button>
					{/if}
					{#each pickable as member (member.id)}
						<button
							type="button"
							class="flex h-16 shrink-0 items-center gap-2 rounded-full pr-4 pl-2 text-lg font-extrabold transition-transform active:scale-95 {member.id ===
							activeMember?.id
								? 'bg-fg text-canvas'
								: 'bg-raised'}"
							aria-pressed={member.id === activeMember?.id}
							onclick={() => void selectMember(member)}
							data-testid="member-{member.displayName}"
						>
							<Avatar {member} size="md" />
							<!-- Bei Besuch keine Namen und keine Punkte -->
							<span class={visitors ? 'sr-only' : 'max-w-32 truncate'}>{member.displayName}</span>
							{#if data.points[member.id] !== undefined && !visitors}
								<span
									class="font-black tabular-nums {member.id === activeMember?.id
										? 'text-canvas'
										: 'text-star'}"
									data-testid="footer-points-{member.displayName}"
								>
									★ {data.points[member.id]}
								</span>
							{/if}
						</button>
					{/each}
				</div>
				{#if activeMember}
					<button
						type="button"
						class="flex h-16 shrink-0 items-center gap-2 rounded-full bg-raised px-5 text-lg font-extrabold active:scale-95"
						onclick={() => void signOut()}
					>
						<LogOut class="size-5" aria-hidden="true" />Abmelden
					</button>
				{/if}
				{#if tv}
					<button
						type="button"
						class="flex h-16 shrink-0 items-center gap-2 rounded-full bg-raised px-5 text-lg font-extrabold active:scale-95"
						onclick={() => (tvHelp = true)}
						data-testid="tv-help"
					>
						<Tv class="size-6" aria-hidden="true" />Bedienung
					</button>
				{/if}
				{#if data.voice.enabled && !cameraOff && !data.trip.away}
					<VoiceControl
						bind:this={voiceControl}
						ontimer={(seconds: number, label: string, id?: string) =>
							startTimer(seconds, label, id ?? null, Date.now() + seconds * 1000)}
						ontimerstop={stopTimers}
						config={data.voice}
						profile={a11y}
						onclean={() => (cleaning = true)}
						onnavigate={(target: string) => void goto(target)}
						onactivity={wake}
						onchanged={() => void invalidateAll()}
					/>
				{/if}
				{#if pager}
					<button
						type="button"
						class="flex h-16 shrink-0 items-center gap-1 rounded-full bg-raised pr-3 pl-5 text-lg font-black whitespace-nowrap active:scale-95"
						onclick={pager.next}
						aria-label="{pager.label}, weiterblättern"
						data-testid="tile-pager"
					>
						{pager.label}<ChevronRight class="size-6" aria-hidden="true" />
					</button>
				{/if}
				<button
					type="button"
					class="flex size-16 shrink-0 items-center justify-center rounded-full bg-raised text-muted active:scale-95"
					aria-label="Putz-Modus: 60 Sekunden nichts antippen"
					data-testid="clean-button"
					onclick={() => (cleaning = true)}
				>
					<SprayCan class="size-7" aria-hidden="true" />
				</button>
				{#if readAloud}
					<button
						type="button"
						class="flex min-h-16 shrink-0 items-center gap-2 rounded-full bg-accent px-5 text-xl font-bold text-on-accent active:scale-95"
						data-say="Was kommt jetzt?"
						data-testid="what-next"
						onclick={whatNext}
					>
						<span aria-hidden="true">🔊</span> Was kommt jetzt?
					</button>
				{/if}
				<QuickFab
					items={quick}
					onopen={(key) => key === 'timer' && (timerHidden = false)}
					routines={data.voice.enabled && !cameraOff && !data.trip.away ? data.routines : []}
					onroutine={(say: string) => void voiceControl?.ask(say)}
				/>
			</footer>
		</div>
	</div>

	{#if announcement}
		<div
			class="fixed inset-x-0 top-24 z-50 mx-auto w-fit max-w-3xl rounded-card border-2 border-accent bg-raised px-10 py-6 text-center shadow-2xl shadow-black/50"
			role="status"
			data-testid="kiosk-announcement"
		>
			<p class="text-lg text-muted">📣 Durchsage von {announcement.from}</p>
			<p class="mt-1 text-5xl font-bold">{announcement.text}</p>
			<button type="button" class="mt-4 btn-secondary" onclick={() => (announcement = null)}>
				OK
			</button>
		</div>
	{/if}

	{#if remoteReply}
		<div
			class="fixed inset-x-0 top-24 z-50 mx-auto w-fit max-w-3xl rounded-card border-2 border-accent bg-raised px-10 py-6 text-center shadow-2xl shadow-black/50"
			role="status"
			data-testid="remote-reply"
		>
			<p class="text-lg text-muted">📱 {remoteReply.from}: „{remoteReply.said}“</p>
			<p class="mt-2 text-4xl font-bold">{remoteReply.text}</p>
			<button type="button" class="mt-4 btn-secondary" onclick={() => (remoteReply = null)}>
				OK
			</button>
		</div>
	{/if}

	{#if tvHelp}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-8"
			role="dialog"
			aria-modal="true"
			aria-labelledby="tv-help-title"
			data-testid="tv-help-dialog"
		>
			<div class="flex max-w-4xl gap-10 rounded-card bg-raised p-10 shadow-2xl">
				<div class="space-y-3 text-xl">
					<h2 id="tv-help-title" class="text-3xl font-black">So bedient ihr den Fernseher</h2>
					<ul class="space-y-2">
						<li><strong>Pfeiltasten</strong> wählen, <strong>OK</strong> öffnet</li>
						<li><strong>Zurück</strong> schließt oder geht eine Seite zurück</li>
						<li><strong>1–9</strong> öffnet die Kacheln der Startseite</li>
						<li>
							<span class="font-bold text-danger">Rot</span> Start ·
							<span class="font-bold text-success">Grün</span> Termine ·
							<span class="font-bold text-warn">Gelb</span> Aufgaben ·
							<span class="font-bold text-accent">Blau</span> Einkauf
						</li>
						<li>
							<strong>Mit dem Handy:</strong> Code scannen – Fernbedienung, Bereiche und „Sag es dem Fernseher“
							statt Mikro.
						</li>
					</ul>
					{#if data.device.lastDay}
						<p class="text-lg text-muted" data-testid="tv-stay">
							Auf Zeit gekoppelt bis {untilLabel(data.device.lastDay, data.today)} – danach löscht FamHub
							die Kopplung von selbst.
						</p>
					{/if}
					<button type="button" class="btn-primary text-xl" onclick={() => (tvHelp = false)}>
						Schließen
					</button>
				</div>
				{#if data.remoteQr}
					<div class="w-56 shrink-0 self-center rounded-control bg-white p-3">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG vom Server, nur aus der URL erzeugt -->
						{@html data.remoteQr}
					</div>
				{/if}
			</div>
		</div>
	{/if}

	{#if saver}
		<Screensaver
			data={saver}
			seconds={data.screensaver.seconds}
			{now}
			timezone={data.family.timezone}
			dim={palette === 'evening'}
			onwake={wake}
		/>
	{/if}

	{#if timer && !timerHidden}
		<TimerDisc
			total={timer.total}
			endsAt={timer.endsAt}
			label={timer.label}
			{now}
			onclose={() => {
				timerDone(timer?.id ?? null);
				nextTimer();
			}}
			onhide={() => (timerHidden = true)}
		/>
	{/if}

	{#if report}
		<section
			class="fixed top-6 left-1/2 z-[70] w-[34rem] -translate-x-1/2 rounded-[1.75rem] bg-surface p-6 shadow-2xl shadow-black/60"
			aria-labelledby="outage-title"
			data-testid="outage-report"
		>
			<h2 id="outage-title" class="text-xl font-black">{report.title}</h2>
			<ul class="mt-3 space-y-1.5 text-lg">
				{#each report.lines as line, i (i)}
					<li>{line}</li>
				{/each}
			</ul>
			<button class="mt-4 btn-primary min-h-14 w-full text-lg" onclick={() => (report = null)}>
				Okay
			</button>
		</section>
	{/if}

	{#if data.trip.away}
		<!--
		„Wir sind verreist“ (P16): niemand soll durchs Fenster sehen, dass die Familie weg ist –
		nur die Uhr, oder ganz schwarz. Kamera und Mikro bleiben aus, Antippen tut nichts.
	-->
		<div
			class="fixed inset-0 z-[95] flex flex-col items-center justify-center bg-black text-[#8a8a8a]"
			data-testid="trip-{data.trip.away.screen}"
			onpointerdown={(e) => {
				e.preventDefault();
				e.stopPropagation();
			}}
			role="presentation"
		>
			{#if data.trip.away.screen === 'neutral'}
				<p class="text-[11rem] leading-none font-semibold tabular-nums">{clock}</p>
			{/if}
		</div>
	{/if}

	{#if dimmed}
		<!--
		Nachtansicht: nur Ampel und Uhr, gedimmtes Amber auf Schwarz, keine Animation.
		Das erste Antippen weckt nur auf (in der Nachtpalette), öffnet aber nichts.
	-->
		<div
			class="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-10 bg-black"
			style="color: #b07a1e;"
			data-testid="night-dim"
			onpointerdown={(e) => {
				e.preventDefault();
				e.stopPropagation();
				onActivity();
			}}
			role="presentation"
		>
			{#if ampel.length}
				<AmpelLights entries={ampel} />
			{/if}
			<p
				class="leading-none font-semibold tabular-nums {ampel.length
					? 'text-[8rem]'
					: 'text-[11rem]'}"
				data-testid="night-clock"
			>
				{clock}
			</p>
		</div>
	{/if}

	{#if notice}
		<div
			class="pointer-events-none fixed top-36 left-1/2 z-[60] -translate-x-1/2 rounded-card border border-line-strong bg-overlay px-6 py-4 text-lg text-fg shadow-2xl shadow-black/60"
			role="status"
		>
			{notice}
		</div>
	{/if}

	{#if scanFor}
		{#key scanFor}
			{#if scanFor.kind === 'face'}
				<FaceScan
					mode="recognize"
					large
					title={scanTitle}
					onshots={scanShots}
					onclose={closeScan}
					fallback={pinFallback}
				/>
			{:else}
				<VoiceScan
					mode="recognize"
					large
					title={scanTitle}
					embedUrl="/kiosk/voice/embed"
					onshots={scanShots}
					onclose={closeScan}
					fallback={pinFallback}
				/>
			{/if}
		{/key}
	{/if}

	{#if faceEnroll}
		{#key faceEnroll.token}
			{#if faceEnroll.kind === 'face'}
				<FaceScan
					mode="enroll"
					large
					title="{faceEnroll.name}: Gesicht einlernen"
					onshots={enrollShots}
					onclose={closeEnroll}
				/>
			{:else}
				<VoiceScan
					mode="enroll"
					large
					name={faceEnroll.name}
					title="{faceEnroll.name}: Stimme einlernen"
					embedUrl="/kiosk/voice/embed"
					onshots={enrollShots}
					onclose={closeEnroll}
				/>
			{/if}
		{/key}
	{/if}

	{#if pinMember}
		{#key pinAttempt}
			<PinPad
				member={pinMember}
				error={pinError}
				shake={pinAttempt > 0}
				onclose={() => {
					pinFor = null;
					afterSignIn = null;
				}}
				onresult={(result: SessionResult) => {
					if (result.ok) void signedIn();
					else {
						pinError = result.error ?? 'Anmeldung fehlgeschlagen.';
						pinAttempt++;
					}
				}}
				onphone={pinMember.userId
					? () => {
							phoneFor = pinFor;
							pinFor = null;
						}
					: undefined}
			/>
		{/key}
	{/if}

	{#if cleaning}
		<CleanMode ondone={() => (cleaning = false)} />
	{/if}

	{#if phoneMember}
		<PhoneConfirm
			member={phoneMember}
			onapproved={() => {
				phoneFor = null;
				void signedIn();
			}}
			onclose={() => {
				phoneFor = null;
				afterSignIn = null;
			}}
		/>
	{/if}
</div>

{#snippet partyScreen()}
	<!-- Party: Kamera aus, nur Uhr, Timer, Ablauf und Witze -->
	<section
		class="flex grow flex-col items-center justify-center gap-10 rounded-[1.75rem] bg-surface p-10"
		data-testid="party"
		aria-label="Party"
	>
		<p class="text-[9rem] leading-none font-black tabular-nums" aria-hidden="true">{clock}</p>
		<p class="flex items-center gap-3 text-3xl font-extrabold text-muted">
			<PartyPopper class="size-9" aria-hidden="true" /> Party bis {data.company?.untilLabel}
		</p>
		<div class="flex flex-wrap justify-center gap-4">
			{#each [5, 10, 15] as minutes (minutes)}
				<button
					type="button"
					class="h-20 rounded-full bg-raised px-8 text-2xl font-extrabold active:scale-95"
					onclick={() =>
						voiceControl
							? void voiceControl.ask(`Timer ${minutes} Minuten`)
							: startTimer(minutes * 60, 'Timer', null, Date.now() + minutes * 60_000)}
				>
					⏱ {minutes} Min
				</button>
			{/each}
			{#if voiceControl}
				<button
					type="button"
					class="h-20 rounded-full bg-raised px-8 text-2xl font-extrabold active:scale-95"
					onclick={() => void voiceControl?.ask('Was steht heute an?')}
				>
					📅 Ablauf
				</button>
				<button
					type="button"
					class="h-20 rounded-full bg-tile-yellow px-8 text-2xl font-extrabold text-on-tile active:scale-95"
					onclick={() => void voiceControl?.ask('Erzähl einen Witz')}
					data-testid="party-joke"
				>
					😄 Witz!
				</button>
			{/if}
		</div>
	</section>
{/snippet}

<style>
	/* Fernseher: deutlich sichtbarer Fokus, auch wenn das Handy die Pfeile drückt */
	.kiosk[data-tv='true'] :global(:focus) {
		outline: 5px solid var(--color-accent);
		outline-offset: 4px;
	}

	/*
	 * Kacheln (vom Familienrat gewählt): tiefes Violett, kräftige Pastell-Kacheln, runde Schrift.
	 * Kontraste geprüft: Text ≥ 4,5:1 auf allen Flächen, Ränder und Bedienelemente ≥ 3:1.
	 */
	.kiosk {
		--color-canvas: #1d1a2b;
		--color-surface: #2a2640;
		--color-raised: #3a3556;
		--color-overlay: #454066;
		--color-line: #3d3759;
		--color-line-strong: #8e87b8;
		--color-fg: #f7f5ff;
		--color-muted: #c3bde0;
		--color-subtle: #b3acd8;
		--color-accent: #7ee0a8;
		--color-accent-strong: #a6ecc4;
		--color-on-accent: #1d1a2b;
		--color-accent-soft: #233a33;
		--color-danger: #ff9a9a;
		--color-danger-soft: #3a2232;
		--color-warn: #ffe17a;
		--color-warn-soft: #3a3326;
		--color-success: #7ee0a8;
		--color-success-soft: #22352f;
		--color-info: #8fc2ff;
		--color-info-soft: #23294a;
		--color-star: #ffd45e;
		--color-note-yellow: #ffe17a;
		--color-note-yellow-soft: #3a3326;
		--color-note-pink: #ff9db5;
		--color-note-pink-soft: #3a2232;
		--color-note-blue: #8fc2ff;
		--color-note-blue-soft: #23294a;
		--color-note-green: #7ee0a8;
		--color-note-green-soft: #22352f;
		font-family: var(--font-round);
	}

	/*
	 * Abend (ab 3 Stunden vor der frühesten Schlafenszeit, Richtlinien D5/TZ11): wärmeres, ruhigeres
	 * Pflaume statt Violett; Akzente Sand/Pfirsich statt Grün und Blau, Kacheln ohne kaltes Blau.
	 */
	.kiosk[data-phase='evening'] {
		--color-canvas: #211a24;
		--color-surface: #2e2531;
		--color-raised: #3d3240;
		--color-overlay: #4a3d4d;
		--color-line: #43374a;
		--color-line-strong: #9a8aa0;
		--color-fg: #f6eee8;
		--color-muted: #d2c3c6;
		--color-subtle: #bfaeb4;
		--color-accent: #ffc58a;
		--color-accent-strong: #ffd7ad;
		--color-on-accent: #211a24;
		--color-accent-soft: #3d2f2a;
		--color-info: #ffb39a;
		--color-info-soft: #3d2b2b;
		--color-note-blue: #e8b0d8;
		--color-note-blue-soft: #3a2636;
		--color-bin-paper: #e8b0d8;
		--color-bin-paper-soft: #3a2636;
		--color-tile-blue: #e8b0d8;
		--color-tile-green: #c9d98a;
	}

	/*
	 * Nacht nach dem Antippen (Richtlinien N7, N13): Schwarz und Amber, kein Weiß, kein Blau,
	 * kein Grün. Nach kurzer Ruhe übernimmt wieder die Nachtansicht mit Ampel und Uhr.
	 */
	.kiosk[data-phase='night'] {
		--color-canvas: #000;
		--color-surface: #0c0906;
		--color-raised: #16110a;
		--color-overlay: #1e170e;
		--color-line: #2a1f10;
		--color-line-strong: #8a6526;
		--color-fg: #c08a3e;
		--color-muted: #b8843a;
		--color-subtle: #b8843a;
		--color-accent: #d98a3a;
		--color-accent-strong: #e09a50;
		--color-on-accent: #000;
		--color-accent-soft: #20150a;
		--color-danger: #ff6b5b;
		--color-danger-soft: #2a0e0a;
		--color-warn: #d49a45;
		--color-warn-soft: #221808;
		--color-success: #d49a45;
		--color-success-soft: #1a1208;
		--color-info: #d49a45;
		--color-info-soft: #1a1208;
		--color-star: #d49a45;
		--color-note-yellow: #ae7c32;
		--color-note-yellow-soft: #16110a;
		--color-note-pink: #ae7c32;
		--color-note-pink-soft: #16110a;
		--color-note-blue: #ae7c32;
		--color-note-blue-soft: #16110a;
		--color-note-green: #ae7c32;
		--color-note-green-soft: #16110a;
		--color-bin-rest: #ae7c32;
		--color-bin-bio: #ae7c32;
		--color-bin-paper: #ae7c32;
		--color-bin-plastic: #ae7c32;
		--color-bin-glass: #ae7c32;
		--color-bin-bulky: #ae7c32;
		--color-bin-other: #ae7c32;
	}
	/* Bunte Bilder und Emojis nachts warm und gedämpft statt hell und blau */
	.kiosk[data-phase='night'] .frame :global(img),
	.kiosk[data-phase='night'] .frame :global([role='img']:not(svg)),
	.kiosk[data-phase='night'] .frame :global([aria-hidden='true']:not(svg)) {
		filter: sepia(1) saturate(0.6) brightness(0.6);
	}
</style>
