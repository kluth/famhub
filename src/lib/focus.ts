/**
 * Was ist gerade am wichtigsten? Die Startseite zeigt eine Sache groß in der Mitte und
 * höchstens drei weitere klein daneben – je nach Tageszeit etwas anderes: der nächste
 * Termin, abends die Mülltonne, wer gleich abholt, der Geburtstag heute …
 */
import { STORM_CHECKLIST, STORM_LABEL, inWords as stormIn, type Storm } from './hourly.js';
import { sleepsUntilBack } from './escort.js';
import { quietLine } from './quiet.js';
import { selfcareContact, selfcareStep, selfcareTitle, type Selfcare } from './selfcare.js';
import { localDate, localTime } from './time.js';
import { inShowWindow, leaveIn, upcoming, type Departure } from './departures.js';
import { isUnusual, schoolDayText, type SchoolDay } from './school.js';
import { alertIcon, alertKind, alertTitle, alertWhen, type WeatherAlert } from './warnings.js';
import {
	DISCREET_NAME,
	pollenFor,
	pollenText,
	uvWord,
	type DoseSlot,
	type PollenDay
} from './health.js';
import { yearsAgoText } from './together.js';
import { eventPackItems, type PackRuleLike } from './morning.js';

export type FocusTone = 'alert' | 'warn' | 'happy' | 'info' | 'calm';

export type FocusItem = {
	key: string;
	score: number;
	tone: FocusTone;
	icon: string;
	/** Kleine Zeile darüber: „Gleich“, „Heute Abend rausstellen“ */
	eyebrow: string;
	title: string;
	detail: string | null;
	memberIds: string[];
	href: string | null;
	/** Vorschaubild statt Symbol (z. B. Foto von damals) */
	image?: string | null;
};

type EventLike = {
	id: string;
	title: string;
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
	memberIds: string[];
	calendarMemberId: string | null;
};

export type FocusInput = {
	now: Date;
	timeZone: string;
	today: string;
	tomorrow: string;
	members: { id: string; displayName: string }[];
	events: EventLike[];
	/** Müll: „Morgen“ abgeholt (heute Abend rausstellen) oder „Heute“ */
	waste: { when: 'Morgen' | 'Heute'; icons: string; label: string } | null;
	/** Heute abholen (Bringen & Abholen) */
	pickups: {
		memberId: string;
		status: string;
		escortId: string | null;
		driver?: string | null;
		time: string;
	}[];
	meal: { slot: 'lunch' | 'dinner'; title: string; icon: string } | null;
	/** Besondere Tage, Titel schon fertig („Lina wird 8“) */
	special: { key: string; icon: string; title: string; days: number }[];
	chores: { total: number; open: { memberId: string | null; count: number }[] };
	jar: { title: string; icon: string; full: boolean } | null;
	/** Nächstes Picnic-Lieferfenster (ISO-Zeiten) */
	delivery?: { start: string; end: string } | null;
	/** Vorrat: bald Ablaufendes (Dringendstes zuerst, `days` ab heute) und ein Rezept dazu */
	pantry?: { names: string[]; days: number; recipe: string | null } | null;
	/** Wer schaut gerade? (angemeldet am Tablet) – dann „dich“ statt des eigenen Namens */
	viewerId?: string | null;
	/** Stundenplan-Zusammenfassung je Kind für heute und morgen */
	school?: { memberId: string; today: SchoolDay | null; tomorrow: SchoolDay | null }[];
	/** Abfahrten der Haltestellen (nur im eingestellten Zeitfenster relevant) */
	departures?: {
		id: string;
		name: string;
		/** Echter Name der Haltestelle (name kann ein eigener Anzeigename sein) */
		stop?: string;
		walkMinutes: number;
		memberIds: string[];
		showFrom: string;
		showUntil: string;
		departures: Departure[] | null;
	}[];
	/** Pollen: wer reagiert worauf, Vorhersage heute und morgen (DWD) */
	pollen?: {
		people: { id: string; allergies: string[] }[];
		today: PollenDay | null;
		tomorrow: PollenDay | null;
	} | null;
	/** Amtliche Wetterwarnungen (DWD), schwerste zuerst */
	alerts?: WeatherAlert[];
	/** Kurzfrist-Unwetter aus der Stundenvorhersage (JJ-17): Countdown und Checkliste */
	storm?: Storm | null;
	/** P20c: Haustiere – was gerade dran ist (Füttern, Gassi) */
	pets?: { petId: string; name: string; icon: string; time: string; task: string; late: boolean }[];
	/** P20: Schritte an Pollen- und Hitzetagen */
	pollenSteps?: string[];
	heatSteps?: string[];
	/** Höchster UV-Index heute */
	uv?: number | null;
	/** Medikamente: feste Einnahmezeiten heute */
	doses?: DoseSlot[];
	/**
	 * Niemand angemeldet: Gesundheitsdaten nur neutral zeigen (kein Medikament, keine Person) –
	 * vor dem Tablet können auch Gäste oder Handwerker stehen.
	 */
	discreet?: boolean;
	/** Vorsorge: nächste U-Untersuchung je Kind (fällig, Toleranz, bald) */
	checkups?: { memberId: string; code: string; state: string; tolTo: string; tolFrom: string }[];
	/** Impfungen mit Fälligkeit */
	vaccines?: { id: string; memberId: string; name: string; dueOn: string }[];
	/** Pakete: in Zustellung, heute erwartet, heute angekommen */
	parcels?: {
		out: string[];
		expected: string[];
		arrived: { name: string; where: string | null }[];
	} | null;
	/** Familie: offene Abstimmungen und wer noch nicht abgestimmt hat */
	polls?: { id: string; question: string; missing: string[] }[];
	/** Neue Sprachnachrichten ans Tablet (Absender, null = unbekannt) */
	voice?: { fromIds: (string | null)[] } | null;
	/** Ausflugs-Tipp fürs Wochenende */
	outing?: { title: string; icon: string; place: string | null; weatherIcon: string | null } | null;
	/** Mitbring-Regeln mit Stichwort: „Gleich: Schwimmkurs · Denk an 🩱 Badesachen“ */
	packRules?: PackRuleLike[];
	/** Erwachsene unterwegs (P16): „Mama ist unterwegs – noch 3-mal schlafen“ */
	away?: { memberId: string; reason: string; toDay: string; note: string | null }[];
	/** Rückkehrtag nach „Wir sind verreist“: was lief und was ansteht */
	welcome?: string[] | null;
	/** Alle Eltern krank: Kinder-Selbstständig-Modus */
	selfcare?: Selfcare | null;
	/** Tagschlaf nach dem Nachtdienst (P16): „Papa schläft bis 13:00 – bitte leise“ */
	sleep?: string | null;
	/** Leise-/Call-Modus (P14) */
	quiet?: { name: string | null; until: string } | null;
	/** P13: Zettel zum Unterschreiben, fällig heute oder morgen (aus dem Fristenwächter) */
	signatures?: { id: string; title: string; memberId: string | null; due: string }[];
	/** Offene Morgen-Erinnerungen von heute („Nicht vergessen“) */
	notes?: { id: string; memberId: string | null; text: string; icon: string }[];
	/** Heute vor einem Jahr: Termin und/oder Fotos von damals */
	memory?: { years: number; title: string | null; photoId: string | null; photos: number } | null;
};

/** So viele kleine Einträge neben dem großen */
export const FOCUS_MORE = 3;
/** Darunter ist etwas nicht wichtig genug für die Startseite */
export const FOCUS_MIN_SCORE = 15;

const MINUTE = 60_000;

function minutesOfDay(hhmm: string): number {
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
}

/** „in 25 Min.“, „in 1 Std.“, „in 2 Std. 10 Min.“ */
export function inWords(minutes: number): string {
	if (minutes <= 0) return 'jetzt';
	if (minutes < 60) return `in ${minutes} Min.`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m === 0 || h >= 3 ? `in ${h} Std.` : `in ${h} Std. ${m} Min.`;
}

function who(e: EventLike): string[] {
	return e.memberIds.length ? e.memberIds : e.calendarMemberId ? [e.calendarMemberId] : [];
}

function coversDay(e: EventLike, day: string): boolean {
	return !!e.startDate && !!e.endDate && e.startDate <= day && day < e.endDate;
}

function eventItems(input: FocusInput, nowMin: number): FocusItem[] {
	const { now, timeZone, today, tomorrow } = input;
	const out: FocusItem[] = [];
	const at = (d: Date) => localTime(d, timeZone);
	const dayOf = (d: Date) => localDate(d, timeZone);
	const base = (e: EventLike) => ({
		key: `event:${e.id}`,
		icon: '🗓️',
		title: e.title,
		memberIds: who(e),
		href: '/kiosk/calendar'
	});

	// Heute, mit Uhrzeit: Laufendes und das Nächste zuerst, spätere Termine dahinter
	const timed = input.events
		.filter((e) => !e.allDay && e.endAt > now && dayOf(e.startAt) <= today)
		.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
	let upcomingRank = 0;
	for (const e of timed) {
		if (e.startAt <= now) {
			out.push({
				...base(e),
				score: 78,
				tone: 'info',
				eyebrow: 'Läuft gerade',
				detail: `bis ${at(e.endAt)}`
			});
			continue;
		}
		const until = Math.round((e.startAt.getTime() - now.getTime()) / MINUTE);
		const rank = upcomingRank++;
		const score = (until <= 60 ? 92 : until <= 180 ? 66 : 46) - rank * 8;
		// Kurz vorher: was mit muss (auch für Erwachsene – „Tennis“ → Schläger)
		const pack = until <= 60 ? eventPackItems(e.title, who(e), input.packRules ?? [], today) : [];
		const things = pack.map((p) => `${p.icon} ${p.item}`).join(', ');
		out.push({
			...base(e),
			score,
			tone: until <= 60 ? 'warn' : 'info',
			eyebrow: until <= 60 ? 'Gleich' : 'Heute',
			detail: `um ${at(e.startAt)} · ${inWords(until)}${things ? ` · Denk an ${things}` : ''}`
		});
	}

	// Ganztägig heute („Schulfrei“, „Oma zu Besuch“): morgens wichtiger
	for (const e of input.events.filter((x) => x.allDay && coversDay(x, today))) {
		out.push({
			...base(e),
			score: nowMin < 12 * 60 ? 50 : 28,
			tone: 'info',
			eyebrow: 'Heute ganztägig',
			detail: null
		});
	}

	// Morgen: abends rückt der erste Termin von morgen nach vorn
	const evening = nowMin >= 17 * 60;
	const first = input.events
		.filter((e) => (e.allDay ? coversDay(e, tomorrow) : dayOf(e.startAt) === tomorrow))
		.sort((a, b) => Number(b.allDay) - Number(a.allDay) || +a.startAt - +b.startAt)[0];
	if (first) {
		const early = !first.allDay && minutesOfDay(at(first.startAt)) < 10 * 60;
		out.push({
			...base(first),
			score: evening ? (early ? 58 : 50) : 20,
			tone: 'info',
			eyebrow: first.allDay ? 'Morgen ganztägig' : early ? 'Morgen früh' : 'Morgen',
			detail: first.allDay ? null : `um ${at(first.startAt)}`
		});
	}
	return out;
}

export function focusItems(input: FocusInput): FocusItem[] {
	const nowMin = minutesOfDay(localTime(input.now, input.timeZone));
	const name = (id: string | null) =>
		input.members.find((m) => m.id === id)?.displayName ?? 'Jemand';
	const me = input.viewerId ?? null;
	/** Name im Akkusativ: „dich“ für die Person, die gerade schaut */
	const whom = (id: string | null) => (me && id === me ? 'dich' : name(id));
	const items: FocusItem[] = eventItems(input, nowMin);

	// Amtliche Warnungen: schwere ganz vorn, markante weit oben, leichte (Stufe 1) nur ruhig
	for (const a of (input.alerts ?? []).slice(0, 2)) {
		const strong = a.severity === 'severe' || a.severity === 'extreme';
		items.push({
			key: `alert:${a.id}`,
			score: strong ? 97 : a.severity === 'moderate' ? 80 : 30,
			tone: strong ? 'alert' : a.severity === 'moderate' ? 'warn' : 'info',
			icon: alertIcon(a),
			eyebrow: strong ? 'Amtliche Unwetterwarnung' : 'Amtliche Wetterwarnung',
			title: alertTitle(a),
			detail:
				alertKind(a.event) === 'heat' && input.heatSteps?.length
					? `${alertWhen(a, input.now, input.timeZone)} · ${input.heatSteps.slice(0, 2).join(' · ')}`
					: alertWhen(a, input.now, input.timeZone),
			memberIds: [],
			href: null
		});
	}

	// Kurzfrist-Unwetter: nur, wenn nicht schon eine amtliche Warnung vorn steht
	if (input.storm && !(input.alerts ?? []).some((x) => x.severity !== 'minor')) {
		const st = input.storm;
		items.push({
			key: `storm:${st.hour.time}`,
			score: st.minutes <= 120 ? 96 : 85,
			tone: st.minutes <= 120 ? 'alert' : 'warn',
			icon: st.kind === 'gewitter' ? '⛈️' : st.kind === 'sturm' ? '🌬️' : '🌧️',
			eyebrow: `${STORM_LABEL[st.kind]} ${stormIn(st.minutes)}`,
			title: `Gegen ${Number(st.hour.time.slice(11, 13))} Uhr: ${STORM_LABEL[st.kind]}`,
			detail: STORM_CHECKLIST[st.kind].slice(0, 3).join(' · '),
			memberIds: [],
			href: null
		});
	}

	// Müll: am Vorabend ab 16 Uhr ganz vorn
	if (input.waste?.when === 'Morgen') {
		const evening = nowMin >= 16 * 60;
		items.push({
			key: 'waste',
			score: evening ? 85 : 38,
			tone: evening ? 'warn' : 'info',
			icon: input.waste.icons,
			eyebrow: evening ? 'Heute Abend rausstellen' : 'Morgen wird abgeholt',
			title: input.waste.label,
			detail: null,
			memberIds: [],
			href: null
		});
	} else if (input.waste?.when === 'Heute' && nowMin < 9 * 60) {
		items.push({
			key: 'waste',
			score: 72,
			tone: 'warn',
			icon: input.waste.icons,
			eyebrow: 'Wird heute abgeholt',
			title: input.waste.label,
			detail: 'Steht die Tonne draußen?',
			memberIds: [],
			href: null
		});
	}

	// Abholen: offen ist dringend, sonst kurz vorher
	for (const p of input.pickups) {
		const at = p.time ? minutesOfDay(p.time) : null;
		if (at !== null && nowMin > at + 15) continue;
		if (p.status === 'open') {
			items.push({
				key: `pickup:${p.memberId}`,
				score: 95,
				tone: 'alert',
				icon: '🏠',
				eyebrow: 'Abholen noch offen',
				title: `Wer holt ${whom(p.memberId)} ab?`,
				detail: p.time ? `um ${p.time}` : null,
				memberIds: [p.memberId],
				href: null
			});
			continue;
		}
		const soon = at !== null && at - nowMin <= 120;
		items.push({
			key: `pickup:${p.memberId}`,
			score: soon ? 70 : 32,
			tone: 'info',
			icon: '🏠',
			eyebrow: soon ? 'Gleich abholen' : 'Heute abholen',
			title:
				me && p.escortId === me
					? `Du holst ${name(p.memberId)} ab`
					: `${p.escortId ? name(p.escortId) : (p.driver ?? name(null))} holt ${whom(p.memberId)} ab`,
			detail: p.time ? `um ${p.time}` : null,
			memberIds: [p.memberId],
			href: null
		});
	}

	// Essen: kurz vor der Mahlzeit
	if (input.meal) {
		const center = input.meal.slot === 'lunch' ? 12 * 60 : 18 * 60;
		const near = nowMin >= center - 90 && nowMin <= center + 90;
		items.push({
			key: 'meal',
			score: near ? 52 : 16,
			tone: 'calm',
			icon: input.meal.icon,
			eyebrow: input.meal.slot === 'lunch' ? 'Heute Mittag gibt es' : 'Heute Abend gibt es',
			title: input.meal.title,
			detail: null,
			memberIds: [],
			href: '/kiosk/meals'
		});
	}

	// Besondere Tage: heute groß, morgen abends, sonst als Vorfreude
	for (const d of input.special) {
		const score =
			d.days === 0 ? 88 : d.days === 1 ? (nowMin >= 17 * 60 ? 55 : 30) : d.days <= 7 ? 18 : 15;
		items.push({
			key: `special:${d.key}`,
			score,
			tone: d.days === 0 ? 'happy' : 'calm',
			icon: d.icon,
			eyebrow: d.days === 0 ? 'Heute' : d.days === 1 ? 'Morgen' : `Noch ${d.days}× schlafen`,
			title: d.title,
			detail: null,
			memberIds: [],
			// Geburtstag heute: zur Geburtstagsseite mit Ständchen und Glückwünschen
			href: d.days === 0 && d.key.startsWith('member:') ? '/kiosk/geburtstag' : null
		});
	}

	// Aufgaben: nachmittags rücken die offenen nach vorn
	const open = input.chores.open.reduce((n, o) => n + o.count, 0);
	if (open > 0) {
		items.push({
			key: 'chores',
			score: nowMin >= 15 * 60 ? 48 : 22,
			tone: 'info',
			icon: '✅',
			eyebrow: 'Noch offen',
			title: open === 1 ? '1 Aufgabe' : `${open} Aufgaben`,
			detail: input.chores.open
				.filter((o) => o.count > 0)
				.map(
					(o) =>
						`${o.memberId === me && me ? 'Du' : o.memberId ? name(o.memberId) : 'Wer mag'} ${o.count}`
				)
				.join(' · '),
			memberIds: input.chores.open.flatMap((o) => (o.memberId ? [o.memberId] : [])),
			href: '/kiosk/chores'
		});
	} else if (input.chores.total > 0) {
		items.push({
			key: 'chores',
			score: 15,
			tone: 'happy',
			icon: '🌟',
			eyebrow: 'Aufgaben',
			title: 'Alles erledigt!',
			detail: null,
			memberIds: [],
			href: '/kiosk/chores'
		});
	}

	if (input.jar?.full) {
		items.push({
			key: 'jar',
			score: 60,
			tone: 'happy',
			icon: input.jar.icon,
			eyebrow: 'Familien-Glas voll!',
			title: input.jar.title,
			detail: 'Ihr habt es zusammen geschafft',
			memberIds: [],
			href: '/kiosk/rewards'
		});
	}

	// Picnic: am Liefertag, kurz vorher ganz vorn
	if (input.delivery) {
		const start = new Date(input.delivery.start);
		const end = new Date(input.delivery.end);
		const day = localDate(start, input.timeZone);
		const until = Math.round((start.getTime() - input.now.getTime()) / MINUTE);
		const window = `${localTime(start, input.timeZone)}–${localTime(end, input.timeZone)}`;
		if (day === input.today && end > input.now) {
			const soon = until <= 60;
			items.push({
				key: 'delivery',
				score: soon ? 80 : 44,
				tone: soon ? 'warn' : 'info',
				icon: '🚚',
				eyebrow:
					until <= 0 ? 'Picnic ist unterwegs' : soon ? 'Gleich kommt Picnic' : 'Heute kommt Picnic',
				title: window,
				detail: until > 0 ? inWords(until) : null,
				memberIds: [],
				href: '/kiosk/shopping'
			});
		} else if (day === input.tomorrow) {
			items.push({
				key: 'delivery',
				score: nowMin >= 17 * 60 ? 24 : 16,
				tone: 'calm',
				icon: '🚚',
				eyebrow: 'Morgen kommt Picnic',
				title: window,
				detail: null,
				memberIds: [],
				href: '/kiosk/shopping'
			});
		}
	}

	// Vorrat: Abgelaufenes oder heute Fälliges zählt mehr als „morgen“
	if (input.pantry?.names.length) {
		const { names, days, recipe } = input.pantry;
		const urgent = days <= 0;
		items.push({
			key: 'pantry',
			score: urgent ? 54 : days === 1 ? (nowMin >= 16 * 60 ? 40 : 30) : 17,
			tone: urgent ? 'warn' : 'info',
			icon: '🥛',
			eyebrow: urgent ? 'Heute aufbrauchen' : days === 1 ? 'Läuft morgen ab' : 'Bald aufbrauchen',
			title:
				names.length > 3
					? `${names.slice(0, 3).join(', ')} +${names.length - 3}`
					: names.join(', '),
			detail: recipe ? `Passt zu ${recipe}` : null,
			memberIds: [],
			href: '/kiosk/shopping/vorrat'
		});
	}

	items.push(
		...schoolItems(input, nowMin),
		...departureItems(input),
		...parcelItems(input, nowMin),
		...healthItems(input, nowMin),
		...familyItems(input, nowMin),
		...awayItems(input),
		...welcomeItems(input),
		...selfcareItems(input, nowMin),
		...sleepItems(input),
		...quietItems(input),
		...signatureItems(input, nowMin),
		...noteItems(input, nowMin, name)
	);

	return items
		.filter((i) => i.score >= FOCUS_MIN_SCORE)
		.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

function list(names: string[]): string {
	return names.length > 2
		? `${names.slice(0, 2).join(', ')} +${names.length - 2}`
		: names.join(', ');
}

/** Schule: später Beginn, früher aus, Ausfall – heute bis Schulschluss, morgen ab Nachmittag */
function schoolItems(input: FocusInput, nowMin: number): FocusItem[] {
	const out: FocusItem[] = [];
	const nowHm = localTime(input.now, input.timeZone);
	const name = (id: string) => input.members.find((m) => m.id === id)?.displayName ?? 'Jemand';
	for (const s of input.school ?? []) {
		const t = s.today;
		if (t && isUnusual(t) && (t.end ?? t.regularEnd) > nowHm) {
			const late = t.start !== null && t.start > t.regularStart;
			const early = !!t.end && t.end < t.regularEnd;
			out.push({
				key: `school:${s.memberId}:${t.day}`,
				score: t.start === null ? 64 : late && nowMin < 10 * 60 ? 66 : early ? 56 : 42,
				tone: t.start === null || late || early ? 'warn' : 'info',
				icon: '🎒',
				eyebrow: s.memberId === input.viewerId ? 'Schule heute' : `${name(s.memberId)} heute`,
				title:
					t.start === null
						? 'Schule fällt aus'
						: late
							? `Erst um ${t.start}`
							: early
								? `Schule aus um ${t.end}`
								: 'Stundenplan geändert',
				detail: schoolDayText(t),
				memberIds: [s.memberId],
				href: '/kiosk/school'
			});
		}
		const m = s.tomorrow;
		if (m && isUnusual(m) && nowMin >= 15 * 60) {
			const late = m.start !== null && m.start > m.regularStart;
			out.push({
				key: `school:${s.memberId}:${m.day}`,
				score: m.start === null ? 38 : late ? 34 : 26,
				tone: 'info',
				icon: '🎒',
				eyebrow: s.memberId === input.viewerId ? 'Schule morgen' : `${name(s.memberId)} morgen`,
				title:
					m.start === null
						? 'Schule fällt aus'
						: late
							? `Erst um ${m.start}`
							: 'Stundenplan geändert',
				detail: schoolDayText(m),
				memberIds: [s.memberId],
				href: '/kiosk/school'
			});
		}
	}
	return out;
}

/** Abfahrt: im Zeitfenster die nächste erreichbare Verbindung je Haltestelle */
function departureItems(input: FocusInput): FocusItem[] {
	const nowHm = localTime(input.now, input.timeZone);
	const out: FocusItem[] = [];
	for (const b of input.departures ?? []) {
		if (!b.departures || !inShowWindow(nowHm, b.showFrom, b.showUntil)) continue;
		const next = upcoming(b.departures, b.walkMinutes, input.now, 3).filter((d) => !d.cancelled);
		const d = next[0];
		if (!d) continue;
		const leave = leaveIn(d, b.walkMinutes, input.now);
		const later = next[1] ? leaveIn(next[1], b.walkMinutes, input.now) : null;
		out.push({
			key: `departure:${b.id}`,
			score: leave <= 2 ? 88 : leave <= 10 ? 70 : 40,
			tone: leave <= 2 ? 'alert' : leave <= 10 ? 'warn' : 'info',
			icon: '🚌',
			eyebrow: leave <= 1 ? 'Jetzt los!' : `In ${leave} Min. losgehen`,
			title: `${d.line} → ${d.headsign}`,
			detail:
				`ab ${b.stop ?? b.name} um ${localTime(new Date(d.expected), input.timeZone)}` +
				(later !== null ? ` · danach in ${later} Min. losgehen` : ''),
			memberIds: b.memberIds,
			href: '/kiosk/unterwegs'
		});
	}
	return out;
}

function parcelItems(input: FocusInput, nowMin: number): FocusItem[] {
	const p = input.parcels;
	if (!p) return [];
	const out: FocusItem[] = [];
	if (p.out.length) {
		out.push({
			key: 'parcels',
			score: nowMin < 19 * 60 ? 48 : 20,
			tone: 'info',
			icon: '📦',
			eyebrow: 'Kommt heute',
			title: list(p.out),
			detail: 'In Zustellung – jemand zu Hause?',
			memberIds: [],
			href: '/kiosk/unterwegs'
		});
	} else if (p.expected.length) {
		out.push({
			key: 'parcels',
			score: 24,
			tone: 'info',
			icon: '📦',
			eyebrow: 'Heute erwartet',
			title: list(p.expected),
			detail: null,
			memberIds: [],
			href: '/kiosk/unterwegs'
		});
	}
	if (p.arrived.length) {
		out.push({
			key: 'parcels:arrived',
			score: 30,
			tone: 'happy',
			icon: '📦',
			eyebrow: 'Angekommen',
			title: list(p.arrived.map((a) => a.name)),
			detail: p.arrived[0].where,
			memberIds: [],
			href: '/kiosk/unterwegs'
		});
	}
	return out;
}

const CALM: FocusItem = {
	key: 'calm',
	score: 0,
	tone: 'calm',
	icon: '🌿',
	eyebrow: 'Heute',
	title: 'Nichts Besonderes – genießt den Tag',
	detail: null,
	memberIds: [],
	href: null
};

/** Termine, die nicht drängen, stehen ohnehin in der Tagesliste daneben */
export const FOCUS_EVENT_MIN = 60;

/**
 * Das Wichtigste groß, dahinter bis zu drei weitere. Klein daneben nur Termine, die bald
 * anfangen oder gerade laufen – die übrigen stehen schon in der Tagesliste.
 */
const short = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;

/** Gesundheit: Medizin jetzt, Pollen und UV, Vorsorge und Impfungen */
function healthItems(input: FocusInput, nowMin: number): FocusItem[] {
	const out: FocusItem[] = [];
	const me = input.viewerId ?? null;
	const name = (id: string) =>
		me && id === me ? 'dich' : (input.members.find((m) => m.id === id)?.displayName ?? 'Jemand');
	const names = (ids: string[]) =>
		ids.map((id) => (me && id === me ? 'dich' : name(id))).join(', ');

	for (const p of input.pets ?? []) {
		out.push({
			key: `pet:${p.petId}:${p.time}`,
			score: p.late ? 62 : 48,
			tone: p.late ? 'warn' : 'info',
			icon: p.icon,
			eyebrow: p.late ? 'Noch nicht erledigt' : 'Tiere',
			title: `${p.name}: ${p.task}`,
			detail: `um ${p.time} – antippen und abhaken`,
			memberIds: [],
			href: '/kiosk/tiere'
		});
	}

	for (const d of input.doses ?? []) {
		if (d.given || d.inMinutes > 30 || d.inMinutes < -120) continue;
		const late = d.inMinutes < -15;
		const now = d.inMinutes <= 15;
		// Diskret (P20): nur 🩺 und Uhrzeit
		const hide = input.discreet || d.name === DISCREET_NAME;
		out.push({
			key: `dose:${d.medicationId}:${d.time}`,
			score: late ? 86 : now ? 78 : 56,
			tone: late ? 'alert' : now ? 'warn' : 'info',
			icon: d.name === DISCREET_NAME ? DISCREET_NAME : '💊',
			eyebrow: late ? 'Medizin noch nicht gegeben' : now ? 'Jetzt Medizin' : 'Gleich Medizin',
			title: hide ? 'Medizin' : d.dose ? `${d.name} · ${d.dose}` : d.name,
			detail: hide ? `um ${d.time}` : `für ${name(d.memberId)} um ${d.time}`,
			memberIds: hide ? [] : [d.memberId],
			href: '/kiosk/health'
		});
	}

	const p = input.pollen;
	if (p?.people.length) {
		const evening = nowMin >= 17 * 60;
		const day = evening ? p.tomorrow : p.today;
		if (day) {
			const affected = p.people
				.map((x) => ({ id: x.id, ...pollenFor(day, x.allergies) }))
				.filter((x) => x.max >= 2);
			if (affected.length) {
				const max = Math.max(...affected.map((a) => a.max));
				const hits = new Map<string, number>();
				for (const a of affected)
					for (const h of a.hits) hits.set(h.key, Math.max(h.level, hits.get(h.key) ?? 0));
				const list = [...hits]
					.map(([key, level]) => ({ key, level }))
					.sort((a, b) => b.level - a.level)
					.slice(0, 3);
				out.push({
					key: 'pollen',
					score: evening ? 30 : max >= 3 ? 58 : max >= 2.5 ? 50 : 40,
					tone: max >= 2.5 && !evening ? 'warn' : 'info',
					icon: '🤧',
					eyebrow: evening ? 'Pollen morgen' : 'Pollen heute',
					title: pollenText(list),
					detail:
						`betrifft ${names(affected.map((a) => a.id))}` +
						(input.pollenSteps?.length ? ` · ${input.pollenSteps.slice(0, 2).join(' · ')}` : ''),
					memberIds: affected.map((a) => a.id),
					href: '/kiosk/health'
				});
			}
		}
	}

	const uv = input.uv ?? 0;
	if (uv >= 6 && nowMin >= 8 * 60 && nowMin < 16 * 60) {
		out.push({
			key: 'uv',
			score: uv >= 8 ? 54 : 42,
			tone: uv >= 8 ? 'warn' : 'info',
			icon: '🧴',
			eyebrow: `UV-Index ${uv} – ${uvWord(uv)}`,
			title: 'Sonnencreme nicht vergessen',
			detail: 'Mittags lieber in den Schatten',
			memberIds: [],
			href: null
		});
	}

	for (const c of input.checkups ?? []) {
		const last =
			c.state === 'grace' || (c.state === 'due' && c.tolTo <= addDaysIso(input.today, 14));
		if (c.state !== 'due' && c.state !== 'grace' && c.state !== 'upcoming') continue;
		out.push({
			key: `checkup:${c.memberId}`,
			score: last ? 62 : c.state === 'due' ? 36 : 18,
			tone: last ? 'warn' : 'info',
			icon: '🩺',
			eyebrow: last
				? `${c.code} bald zu spät`
				: c.state === 'due'
					? `${c.code} ist dran`
					: `Bald: ${c.code}`,
			title: `Vorsorge für ${name(c.memberId)}`,
			detail:
				c.state === 'upcoming' ? `ab ${short(c.tolFrom)}` : `spätestens bis ${short(c.tolTo)}`,
			memberIds: [c.memberId],
			href: null
		});
	}

	for (const v of input.vaccines ?? []) {
		const overdue = v.dueOn <= input.today;
		if (v.dueOn > addDaysIso(input.today, 14) || v.dueOn < addDaysIso(input.today, -30)) continue;
		out.push({
			key: `vacc:${v.id}`,
			score: overdue ? 50 : 34,
			tone: overdue ? 'warn' : 'info',
			icon: '💉',
			eyebrow: overdue ? 'Impfung fällig' : `Impfung am ${short(v.dueOn)}`,
			title: `${v.name} für ${name(v.memberId)}`,
			detail: null,
			memberIds: [v.memberId],
			href: null
		});
	}
	return out;
}

function familyItems(input: FocusInput, nowMin: number): FocusItem[] {
	const out: FocusItem[] = [];
	const me = input.viewerId ?? null;
	const name = (id: string | null) =>
		me && id === me ? 'dich' : (input.members.find((m) => m.id === id)?.displayName ?? 'Jemand');

	const voice = input.voice?.fromIds ?? [];
	if (voice.length) {
		const from = [...new Set(voice)];
		out.push({
			key: 'voice',
			score: 74,
			tone: 'happy',
			icon: '🎙️',
			eyebrow:
				voice.length === 1 ? 'Neue Sprachnachricht' : `${voice.length} neue Sprachnachrichten`,
			title: `von ${list(from.map((id) => (id ? name(id) : 'zu Hause')))}`,
			detail: 'Zum Anhören antippen',
			memberIds: from.filter((id): id is string => !!id),
			href: '/kiosk/family?tab=voice'
		});
	}

	for (const p of input.polls ?? []) {
		if (!p.missing.length) continue;
		const mine = !!me && p.missing.includes(me);
		out.push({
			key: `poll:${p.id}`,
			score: mine ? 58 : 32,
			tone: 'info',
			icon: '🗳️',
			eyebrow: mine ? 'Du darfst abstimmen' : 'Abstimmung läuft',
			title: p.question,
			detail: `Noch nicht: ${list(p.missing.map((id) => (id === me ? 'du' : name(id))))}`,
			memberIds: p.missing,
			href: '/kiosk/family?tab=polls'
		});
	}

	const o = input.outing;
	if (o) {
		const wd = new Date(`${input.today}T12:00:00Z`).getUTCDay();
		const weekend = wd === 6 || wd === 0;
		const score = wd === 5 && nowMin >= 14 * 60 ? 28 : weekend ? (nowMin < 11 * 60 ? 40 : 22) : 0;
		if (score) {
			out.push({
				key: 'outing',
				score,
				tone: 'happy',
				icon: o.icon,
				eyebrow: weekend ? 'Heute vielleicht?' : 'Tipp fürs Wochenende',
				title: o.title,
				detail: [o.place, o.weatherIcon].filter(Boolean).join(' · ') || null,
				memberIds: [],
				href: '/kiosk/family?tab=outings'
			});
		}
	}

	const m = input.memory;
	if (m && (m.title || m.photos)) {
		out.push({
			key: 'memory',
			score: 20,
			tone: 'happy',
			icon: '📸',
			eyebrow: yearsAgoText(m.years),
			title: m.title ?? (m.photos === 1 ? 'Ein Foto von damals' : `${m.photos} Fotos von damals`),
			detail: m.title && m.photos ? `${m.photos} ${m.photos === 1 ? 'Foto' : 'Fotos'}` : null,
			memberIds: [],
			href: null,
			image: m.photoId ? `/media/photo/${m.photoId}?thumb` : null
		});
	}
	return out;
}

function addDaysIso(day: string, n: number): string {
	const d = new Date(`${day}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

export function focus(input: FocusInput): { hero: FocusItem; more: FocusItem[] } {
	const [hero, ...rest] = focusItems(input);
	const more = rest
		.filter((i) => !i.key.startsWith('event:') || i.score >= FOCUS_EVENT_MIN)
		.slice(0, FOCUS_MORE);
	return { hero: hero ?? CALM, more };
}

/**
 * Unterschreib-Erinnerung (P13): am Vorabend ab 16 Uhr ganz vorn, morgens vor 9 noch einmal
 * („in den Ranzen?“). Was noch weiter weg ist, steht im Fristenwächter.
 */
function signatureItems(input: FocusInput, nowMin: number): FocusItem[] {
	return (input.signatures ?? []).flatMap((d): FocusItem[] => {
		const ids = d.memberId ? [d.memberId] : [];
		if (d.due === input.tomorrow) {
			const evening = nowMin >= 16 * 60;
			return [
				{
					key: `sign:${d.id}`,
					score: evening ? 84 : 36,
					tone: evening ? 'warn' : 'info',
					icon: '✍️',
					eyebrow: evening ? 'Heute Abend unterschreiben' : 'Morgen abgeben',
					title: d.title,
					detail: evening ? 'Gleich unterschreiben und in den Ranzen' : null,
					memberIds: ids,
					href: null
				}
			];
		}
		if (d.due === input.today && nowMin < 9 * 60) {
			return [
				{
					key: `sign:${d.id}`,
					score: 76,
					tone: 'warn',
					icon: '✍️',
					eyebrow: 'Heute abgeben',
					title: d.title,
					detail: 'Unterschrieben im Ranzen?',
					memberIds: ids,
					href: null
				}
			];
		}
		return [];
	});
}

/**
 * Morgen-Erinnerungen: bis 12 Uhr weit vorn (auch für alle ohne Morgen-Fahrplan),
 * danach ruhig bis zum Abend – abgehakte erscheinen nicht.
 */
function noteItems(
	input: FocusInput,
	nowMin: number,
	name: (id: string | null) => string
): FocusItem[] {
	if (nowMin >= 20 * 60) return [];
	const morning = nowMin < 12 * 60;
	return (input.notes ?? []).map((n, i) => ({
		key: `note:${n.id}`,
		score: (morning ? 89 : 32) - i,
		tone: morning ? 'warn' : 'info',
		icon: n.icon,
		eyebrow: 'Nicht vergessen',
		title: n.text,
		detail: n.memberId ? name(n.memberId) : 'Für alle',
		memberIds: n.memberId ? [n.memberId] : [],
		href: null
	}));
}

/** Wer ist unterwegs und wann wieder da? Kinder zählen die Nächte. */
/** Kinder-Selbstständig-Modus (P16): ganz oben, Schritt je Tageszeit und Notfall-Kontakt */
function sleepItems(input: FocusInput): FocusItem[] {
	if (!input.sleep) return [];
	return [
		{
			key: 'sleep',
			score: 72,
			tone: 'info',
			icon: '🤫',
			eyebrow: 'Tagschlaf nach dem Nachtdienst',
			title: input.sleep,
			detail: 'Das Tablet antwortet nur auf dem Bildschirm.',
			memberIds: [],
			href: null
		}
	];
}

/** Leise-/Call-Modus (P14): Kinder tippen hier, statt zu rufen */
function quietItems(input: FocusInput): FocusItem[] {
	if (!input.quiet) return [];
	return [
		{
			key: 'quiet',
			score: 74,
			tone: 'info',
			icon: '🤫',
			eyebrow: 'Leise-Modus',
			title: quietLine(input.quiet),
			detail: input.quiet.name
				? `Etwas Wichtiges? Hier tippen – ${input.quiet.name} bekommt eine stille Nachricht.`
				: 'Das Tablet antwortet nur auf dem Bildschirm.',
			memberIds: [],
			href: '/kiosk/leise'
		}
	];
}

function selfcareItems(input: FocusInput, nowMin: number): FocusItem[] {
	const s = input.selfcare;
	if (!s) return [];
	const meal = s.meal ?? (input.meal ? input.meal.title : null);
	return [
		{
			key: 'selfcare',
			score: 80,
			tone: 'warn',
			icon: '🤒',
			eyebrow: selfcareContact(s.contact),
			title: selfcareTitle(s.parents),
			detail: selfcareStep(nowMin, meal),
			memberIds: [],
			href: null
		}
	];
}

/** Willkommen zurück (P16): am Rückkehrtag ganz oben, solange der Tag läuft */
function welcomeItems(input: FocusInput): FocusItem[] {
	if (!input.welcome) return [];
	return [
		{
			key: 'welcome',
			score: 70,
			tone: 'happy',
			icon: '🏡',
			eyebrow: 'Wieder zu Hause',
			title: 'Willkommen zurück!',
			detail: input.welcome.length ? input.welcome.join(' · ') : null,
			memberIds: [],
			href: null
		}
	];
}

function awayItems(input: FocusInput): FocusItem[] {
	return (input.away ?? [])
		.filter((a) => a.reason === 'away' || a.reason === 'vacation')
		.map((a) => {
			const person = input.members.find((m) => m.id === a.memberId)?.displayName ?? '?';
			const sleeps = sleepsUntilBack(input.today, a.toDay);
			return {
				key: `away:${a.memberId}`,
				score: sleeps <= 1 ? 44 : 30,
				tone: 'info' as const,
				icon: a.reason === 'away' ? '✈️' : '🧳',
				eyebrow: a.note ? `${person} ist unterwegs · ${a.note}` : `${person} ist unterwegs`,
				title:
					sleeps <= 1
						? `Morgen ist ${person} wieder da`
						: `Noch ${sleeps}-mal schlafen, dann ist ${person} wieder da`,
				detail: null,
				memberIds: [a.memberId],
				href: null
			};
		});
}
