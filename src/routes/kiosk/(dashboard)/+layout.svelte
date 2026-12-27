<script lang="ts">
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
	import FaceScan from '#lib/components/FaceScan.svelte';
	import FaceWatch from '#lib/components/FaceWatch.svelte';
	import VoiceScan from '#lib/components/VoiceScan.svelte';
	import AudioLines from '@lucide/svelte/icons/audio-lines';
	import Screensaver from '#lib/components/Screensaver.svelte';
	import { saverDue, type SaverData } from '#lib/screensaver.js';
	import { brightnessFor, dayPhase } from '#lib/daypart.js';
	import { inWindow, type MorningView } from '#lib/morning.js';
	import { localTime } from '#lib/time.js';
	import VoiceControl from '#lib/components/VoiceControl.svelte';
	import TimerDisc from '#lib/components/TimerDisc.svelte';
	import QuickFab from '#lib/components/QuickFab.svelte';
	import { quickItems, type QuickKey } from '#lib/quick.js';
	import { VOICE_PHRASES } from '#lib/voice/phrases.js';
	import {
		KIOSK_FRESH_MS,
		kioskSession,
		kioskSettled,
		setKioskContext,
		type KioskMember,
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
	const PING_EVERY_MS = 45_000;
	/** Nachts wird nach so viel Ruhe abgedunkelt */
	const NIGHT_DIM_AFTER_MS = 30_000;
	/** Hinweise und Wetter im Bildschirmschoner auffrischen */
	const SAVER_REFRESH_MS = 10 * 60_000;
	/** Sicherheitsnetz, falls Live-Updates ausfallen */
	const REFRESH_EVERY_MS = 5 * 60_000;
	/** Erst so lange ohne Live-Verbindung melden – kurzes Neuverbinden ist kein Ausfall */
	const OFFLINE_AFTER_MS = 15_000;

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
			return member && s ? [{ member, ...s }] : [];
		})
	);

	/** Welche große Ansicht die Startseite gerade zeigt (die fehlt dann im Schnellzugriff) */
	let showing = $state<QuickKey | null>(null);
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
			doses: fresh
				? data.quick.doses.map((d) => ({ ...d, who: name(d.memberId) })).filter((d) => d.who)
				: [],
			babysitter: data.babysitterUntil
				? { until: localTime(new Date(data.babysitterUntil), data.family.timezone) }
				: null,
			morning: fresh ? data.quick.morning : null,
			evening: fresh
				? data.quick.evening.map((c) => ({ ...c, name: name(c.memberId) })).filter((c) => c.name)
				: [],
			ampel: ampel.map((a) => ({ name: a.member.displayName, state: a.state, wake: a.wake }))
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
	let pinFor = $state<string | null>(null);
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
	let voiceControl = $state<{ announce: (text: string) => Promise<boolean> }>();
	/** Sprach-Timer („zwei Minuten Zähneputzen“) */
	let timer = $state<{
		total: number;
		endsAt: number;
		label: string;
		rang: boolean;
		/** Groß gezeigt seit; nach TIMER_FOLD_MS einmal von selbst in den Schnellzugriff */
		foldAt: number | null;
	} | null>(null);
	/** Ein laufender Timer verdeckt sonst Aufgaben und Listen unten rechts */
	const TIMER_FOLD_MS = 8000;
	/** Timer verkleinert: läuft weiter, steht im Schnellzugriff */
	let timerHidden = $state(false);
	let morningTriedAt = 0;

	const live = new LiveConnection();

	const activeMember = $derived(
		(data.members.find((m) => m.id === data.activeMemberId) as KioskMember | undefined) ?? null
	);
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
			ampelWaiting: ampel.some((a) => a.state !== 'green')
		})
	);
	const night = $derived(daypart.phase === 'night' && !morningShown);
	/** Farbpalette des ganzen Kiosk: morgens mit Aufbruch immer die Tagespalette */
	const palette = $derived(night ? 'night' : morningShown ? 'day' : daypart.phase);
	const offlineShown = $derived(
		deviceOffline || (offlineSince !== null && now.getTime() - offlineSince > OFFLINE_AFTER_MS)
	);
	const pinMember = $derived(data.members.find((m) => m.id === pinFor) ?? null);
	const faceMember = $derived(data.members.find((m) => m.id === scanFor?.memberId) ?? null);
	$effect(() => {
		const request = data.enroll;
		if (request && request.token !== enrollSeen) {
			enrollSeen = request.token;
			faceEnroll = { token: request.token, name: request.name, kind: request.kind };
		}
	});
	const greeting = $derived(greetingFor(hourIn(now, data.family.timezone)));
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
		showing(board) {
			showing = board;
		}
	});

	$effect(() => live.start());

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
				offlineSince = null;
				freshAt = t;
			} else offlineSince ??= t;
			dimmed = idle > NIGHT_DIM_AFTER_MS && night;
			if (saver && (night || data.screensaver.minutes === 0 || data.screensaver.photos === 0)) {
				saver = null;
			} else if (saver && t - saverLoadedAt > SAVER_REFRESH_MS) {
				void loadSaver();
			} else if (
				!saver &&
				!pinFor &&
				!morningShown &&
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
			if (timer && !timer.rang && t >= timer.endsAt) {
				timer.rang = true;
				// Zeit um: wieder groß zeigen
				timerHidden = false;
				void announceWhenFree(VOICE_PHRASES.timerDone);
				const done = timer;
				setTimeout(() => {
					if (timer === done) timer = null;
				}, 8000);
			}
			// Neue Version auf dem Server: neu laden, sobald niemand am Tablet ist
			if (updated.current && idle > IDLE_LOGOUT_MS && !activeMember) {
				location.reload();
				return;
			}
			if (idle > IDLE_HOME_MS && page.url.pathname !== '/kiosk') {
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
			const { say } = (await res.json()) as { say: string | null };
			if (say) await voiceControl.announce(say);
		} catch {
			// Kein Server: dann eben ohne Begrüßung
		}
	}

	/**
	 * Kamera bleibt an: jemand wurde gesehen. Erkannte Personen bekommen (höchstens alle
	 * 3 Stunden) eine Begrüßung – freundlich oder frech, je nach Einstellung. Rückgabe: wie lange
	 * die Kamera danach Ruhe gibt.
	 */
	async function seen(vectors: number[][]): Promise<number> {
		const res = await fetch('/kiosk/greeting/seen', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ face: vectors })
		});
		if (!res.ok) return res.status === 429 ? 120_000 : 30_000;
		const { say, name, off } = (await res.json()) as {
			say: string | null;
			name: string | null;
			off?: boolean;
		};
		if (off) return 5 * 60_000;
		if (say && voiceControl) {
			wake();
			await voiceControl.announce(say);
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

	$effect(() => {
		const w = window as unknown as { famhubMotion?: () => void };
		w.famhubMotion = () => void morningHello();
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

<svelte:window onpointerdown={onActivity} onkeydown={wake} />

<!-- Farbpalette je Tageszeit für alles darunter (auch Dialoge und Bildschirmschoner) -->
<div class="kiosk contents" data-phase={palette} data-late={daypart.late}>
	<div
		class="frame flex h-screen overflow-hidden bg-canvas text-fg select-none"
		style="touch-action: manipulation;"
		oncontextmenu={(e) => e.preventDefault()}
		role="presentation"
	>
		<nav
			class="flex w-28 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface px-3 {denseNav
				? 'gap-0.5 py-2'
				: compactNav
					? 'gap-1 py-3'
					: 'gap-2 py-5'}"
			aria-label="Bereiche"
		>
			{#each NAV as item (item.href)}
				<a
					href={item.href}
					class="relative flex flex-col items-center rounded-card font-bold transition-colors active:scale-95 {denseNav
						? 'gap-0.5 py-1.5 text-xs'
						: compactNav
							? 'gap-1 py-2 text-sm'
							: 'gap-1.5 py-3 text-sm'} {isCurrent(item.href)
						? 'bg-accent-soft text-accent'
						: 'text-muted active:bg-raised'}"
					aria-current={isCurrent(item.href) ? 'page' : undefined}
				>
					{#if isCurrent(item.href)}<span
							class="absolute top-3 bottom-3 -left-3 w-1 rounded-r-full bg-accent"
							aria-hidden="true"
						></span>{/if}
					<item.icon
						class={denseNav ? 'size-6' : compactNav ? 'size-7' : 'size-8'}
						strokeWidth={isCurrent(item.href) ? 2.25 : 1.75}
						aria-hidden="true"
					/>
					{item.label}
					{#if item.badge && data.badges[item.badge] > 0}
						<span
							class="absolute top-1.5 right-2 min-w-6 rounded-full bg-danger px-1.5 text-center text-xs leading-6 font-bold text-on-accent tabular-nums"
							data-testid="badge-{item.badge}"
						>
							{data.badges[item.badge]}
						</span>
					{/if}
				</a>
			{/each}
		</nav>

		<div class="flex min-w-0 grow flex-col gap-5 p-6 pb-4">
			<header class="flex items-start justify-between gap-4">
				<div class="shrink-0">
					<p class="flex items-center gap-2 text-lg font-semibold text-muted">
						{data.family.name}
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
								</span>
							{/if}
						</span>
					</p>
					<h1
						class="mt-1 font-bold whitespace-nowrap {page.url.pathname === '/kiosk'
							? 'text-5xl'
							: 'text-3xl'}"
					>
						{#if birthdayToday && activeMember}
							Alles Gute, {activeMember.displayName}! <span aria-hidden="true">🎂</span>
						{:else}
							{greeting}{activeMember ? `, ${activeMember.displayName}` : ''}!
						{/if}
					</h1>
				</div>
				<div class="flex shrink-0 items-start gap-4">
					{#if data.voice.enabled}
						<VoiceControl
							bind:this={voiceControl}
							ontimer={(seconds: number, label: string) => {
								timerHidden = false;
								timer = {
									total: seconds,
									endsAt: Date.now() + seconds * 1000,
									label,
									rang: false,
									foldAt: seconds > 20 ? Date.now() + TIMER_FOLD_MS : null
								};
							}}
							config={data.voice}
							onnavigate={(target: string) => void goto(target)}
							onactivity={wake}
							onchanged={() => void invalidateAll()}
						/>
					{/if}
					{#if data.face.watch && data.voice.enabled}
						<FaceWatch
							paused={!!scanFor || !!faceEnroll || night}
							onseen={seen}
							onpresence={() => void morningHello()}
						/>
					{/if}
					<Clock timezone={data.family.timezone} {now} />
				</div>
			</header>

			<main class="flex min-h-0 grow flex-col">
				{@render children()}
			</main>

			<footer
				class="flex items-center gap-4 rounded-card border border-line bg-surface px-5 py-2.5"
			>
				<p class="w-28 shrink-0 text-lg font-semibold text-muted">
					{activeMember ? 'Angemeldet:' : 'Wer bist du?'}
				</p>
				<div class="flex grow gap-4 overflow-x-auto">
					{#if !activeMember && data.face.members.length}
						<button
							type="button"
							class="flex w-28 shrink-0 flex-col items-center gap-1 rounded-card p-1.5 transition-transform active:scale-95"
							onclick={() => (scanFor = { kind: 'face', memberId: null })}
							data-testid="face-login"
						>
							<span
								class="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent ring-2 ring-accent/60"
							>
								<ScanFace class="size-7" aria-hidden="true" />
							</span>
							<span class="text-base leading-tight font-semibold">Gesicht</span>
						</button>
					{/if}
					{#if !activeMember && data.voiceId.members.length}
						<button
							type="button"
							class="flex w-28 shrink-0 flex-col items-center gap-1 rounded-card p-1.5 transition-transform active:scale-95"
							onclick={() => (scanFor = { kind: 'voice', memberId: null })}
							data-testid="voice-login"
						>
							<span
								class="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent ring-2 ring-accent/60"
							>
								<AudioLines class="size-7" aria-hidden="true" />
							</span>
							<span class="text-base leading-tight font-semibold">Stimme</span>
						</button>
					{/if}
					{#each data.members as member (member.id)}
						<button
							type="button"
							class="flex w-28 shrink-0 flex-col items-center gap-1 rounded-card p-1.5 transition-transform active:scale-95 {member.id ===
							activeMember?.id
								? 'bg-accent-soft ring-1 ring-accent/50'
								: ''}"
							aria-pressed={member.id === activeMember?.id}
							onclick={() => void selectMember(member)}
							data-testid="member-{member.displayName}"
						>
							<span class="relative">
								<Avatar {member} size="md" />
								{#if data.points[member.id] !== undefined}
									<span
										class="absolute -right-4 -bottom-1 rounded-full border border-line bg-canvas px-1.5 text-sm font-bold text-star tabular-nums"
										data-testid="footer-points-{member.displayName}"
									>
										⭐ {data.points[member.id]}
									</span>
								{/if}
							</span>
							<span class="w-full text-base leading-tight font-semibold break-words hyphens-auto">
								{member.displayName}
							</span>
						</button>
					{/each}
				</div>
				{#if activeMember}
					<button
						type="button"
						class="btn-secondary min-h-14 shrink-0 px-5 text-lg"
						onclick={() => void signOut()}
					>
						<LogOut class="size-5" aria-hidden="true" />Abmelden
					</button>
				{/if}
				<QuickFab items={quick} onopen={(key) => key === 'timer' && (timerHidden = false)} />
			</footer>
		</div>
	</div>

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
			onclose={() => (timer = null)}
			onhide={() => (timerHidden = true)}
		/>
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
			/>
		{/key}
	{/if}
</div>

<style>
	/*
	 * Abend (ab 3 Stunden vor der frühesten Schlafenszeit, Richtlinien D5/TZ11): wärmere,
	 * ruhigere Flächen; Akzente und Hinweise Sand/Pfirsich statt Salbei, Blau und Cyan.
	 * Kontraste geprüft: Text ≥ 4,5:1 auf allen Flächen.
	 */
	.kiosk[data-phase='evening'] {
		--color-canvas: #15130f;
		--color-surface: #1c1915;
		--color-raised: #26221c;
		--color-overlay: #2e2922;
		--color-line: #332d25;
		--color-line-strong: #81786a;
		--color-fg: #e6dfd1;
		--color-muted: #bcb09d;
		--color-subtle: #a09482;
		--color-accent: #e2bb86;
		--color-accent-strong: #ecd0a8;
		--color-on-accent: #1a140c;
		--color-accent-soft: #2e2519;
		--color-info: #eaa98a;
		--color-info-soft: #30221b;
		--color-note-blue: #d9a9c9;
		--color-note-blue-soft: #2b1f26;
		--color-bin-paper: #d9a9c9;
		--color-bin-paper-soft: #2b1f26;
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
