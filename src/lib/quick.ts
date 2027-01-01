/**
 * Schnellzugriff am Tablet: ein runder Knopf unten rechts sammelt, was gerade dran ist oder
 * vor kurzem dran war – laufender Timer, fällige Medizin, Babysitter-Modus, Morgen-Fahrplan,
 * Abendroutine, Aufsteh-Ampel.
 * So kommt man zurück, auch wenn man eine Ansicht weggetippt hat oder auf einer anderen
 * Seite ist. Alles mit lokaler Uhrzeit „HH:MM“, Fenster über Mitternacht gibt es nicht.
 */

/** So lange nach dem Ende bleibt etwas im Knopf („vorhin“) */
export const RECENT_MINUTES = 60;

export type QuickKey =
	| 'timer'
	| 'doses'
	| 'babysitter'
	| 'morning'
	| 'morningStart'
	| 'evening'
	| 'eveningEarly'
	| 'ampel'
	| 'party';

export type QuickItem = {
	key: QuickKey;
	icon: string;
	title: string;
	detail: string;
	/** Wohin; null: das Tablet öffnet es selbst (z. B. den verkleinerten Timer) */
	href: string | null;
	/** Schon vorbei, aber vor weniger als RECENT_MINUTES */
	recent: boolean;
};

/** Medizin steht so lange vor und nach der Uhrzeit im Knopf (wie auf der Startseite) */
export const DOSE_BEFORE_MINUTES = 30;
export const DOSE_AFTER_MINUTES = 120;

export type QuickInput = {
	now: string;
	/** Verkleinerter Sprach-Timer: Name und Sekunden übrig */
	timer?: { label: string; seconds: number } | null;
	/** Weitere laufende Timer (P10: Kuchen und Nudeln zugleich) */
	moreTimers?: { label: string; seconds: number }[];
	/** Feste Einnahmezeiten heute */
	doses?: { name: string; dose: string | null; who: string; time: string; given: boolean }[];
	/** Niemand angemeldet: Medizin ohne Namen und Mittel (nur Uhrzeit) */
	discreet?: boolean;
	/** Babysitter-Modus läuft bis (HH:MM) */
	babysitter: { until: string } | null;
	/** Morgen-Fahrplan: Fenster und frühestes Losgehen (nur wenn heute jemand losgeht) */
	morning: { from: string; until: string; leaveAt: string } | null;
	/** Kinder mit Morgenplan: die Morgenroutine lässt sich jederzeit von Hand starten */
	morningKids?: string[];
	/** Abendroutine je Kind: Fenster (bis Schlafenszeit + 30 Min.) und Stand */
	evening: {
		name: string;
		from: string;
		until: string;
		total: number;
		done: number;
		/** Heute früher gestartet */
		early?: boolean;
	}[];
	/** Aufsteh-Ampel je Kind (Zustand aus ampelState) */
	ampel: { name: string; state: 'red' | 'yellow' | 'green'; wake: string }[];
	/** Spieleabend an diesem Gerät: Code und wie viele mitspielen */
	party?: { code: string; players: number } | null;
};

/** So lange vor dem geplanten Beginn lässt sich die Abendroutine früher starten */
export const EARLY_MINUTES = 240;

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** Jetzt im Fenster (false), vor kurzem vorbei (true) oder gar nicht dran (null) */
function phase(from: string, until: string, now: string): boolean | null {
	const n = toMin(now);
	if (n < toMin(from)) return null;
	if (n < toMin(until)) return false;
	return n < toMin(until) + RECENT_MINUTES ? true : null;
}

/** „Lina und Ben“, „Lina, Ben und Tom“ */
function names(list: string[]): string {
	return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} und ${list.at(-1)}`;
}

export function quickItems(input: QuickInput): QuickItem[] {
	const { now } = input;
	const out: QuickItem[] = [];

	const timers = [...(input.timer ? [input.timer] : []), ...(input.moreTimers ?? [])];
	if (timers.length) {
		const left = (seconds: number) =>
			seconds >= 60
				? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} Min.`
				: `${seconds} s`;
		const [first, ...rest] = timers;
		out.push({
			key: 'timer',
			icon: '⏱️',
			title: first.label ? `Timer: ${first.label}` : 'Timer',
			detail: [
				first.seconds > 0 ? `noch ${left(first.seconds)}` : 'Fertig!',
				...rest.map((t) => `${t.label || 'Timer'} ${left(t.seconds)}`)
			].join(' · '),
			href: null,
			recent: false
		});
	}

	const n = toMin(now);
	const doses = (input.doses ?? []).filter((d) => {
		const diff = toMin(d.time) - n;
		return !d.given && diff <= DOSE_BEFORE_MINUTES && diff >= -DOSE_AFTER_MINUTES;
	});
	if (doses.length) {
		out.push({
			key: 'doses',
			icon: '💊',
			title: 'Medizin',
			detail: input.discreet
				? `um ${doses.map((d) => d.time).join(', ')}`
				: doses
						.map((d) => `${d.name}${d.dose ? ` ${d.dose}` : ''} für ${d.who} um ${d.time}`)
						.join(' · '),
			href: '/kiosk/health',
			recent: false
		});
	}

	if (input.babysitter) {
		out.push({
			key: 'babysitter',
			icon: '🧸',
			title: 'Babysitter',
			detail: `bis ${input.babysitter.until}`,
			href: '/kiosk',
			recent: false
		});
	}

	if (input.morning) {
		const recent = phase(input.morning.from, input.morning.until, now);
		if (recent !== null) {
			out.push({
				key: 'morning',
				icon: '🎒',
				title: 'Morgen-Fahrplan',
				detail: `los um ${input.morning.leaveAt}`,
				href: '/kiosk?show=morning',
				recent
			});
		}
	}

	// Morgenroutine jederzeit (Wochenende, Ausflug, Sport am Nachmittag) – tagsüber, wenn gerade
	// kein Morgen läuft
	const kids = input.morningKids ?? [];
	if (kids.length && !out.some((i) => i.key === 'morning') && now >= '05:00' && now < '21:00') {
		out.push({
			key: 'morningStart',
			icon: '🚀',
			title: 'Morgenroutine starten',
			detail: `${names(kids)} – auch jetzt`,
			href: '/kiosk?show=morning-start',
			recent: false
		});
	}

	const evening = input.evening.flatMap((c) => {
		const recent = phase(c.from, c.until, now);
		return recent === null ? [] : [{ ...c, recent }];
	});
	if (evening.length) {
		out.push({
			key: 'evening',
			icon: '🌙',
			title: 'Abendroutine',
			detail: evening
				.map((c) => `${c.name} ${c.done >= c.total ? '✓' : `${c.done}/${c.total}`}`)
				.join(' · '),
			href: '/kiosk?show=evening',
			recent: evening.every((c) => c.recent)
		});
	}

	// Kinder schon müde? Die Abendroutine lässt sich bis zu 4 Stunden vorher starten
	const later = input.evening.filter(
		(c) => now >= '12:00' && now < c.from && toMin(c.from) - toMin(now) <= EARLY_MINUTES
	);
	if (later.length) {
		out.push({
			key: 'eveningEarly',
			icon: '😴',
			title: 'Abendroutine früher',
			detail: `${names(later.map((c) => c.name))} schon müde?`,
			href: '/kiosk?show=evening-early',
			recent: false
		});
	}

	// Rot und Gelb zeigt die Nachtansicht selbst; grün ist sie eine Stunde nach der Aufstehzeit
	const green = input.ampel.filter((a) => a.state === 'green' && now < '12:00');
	if (green.length) {
		out.push({
			key: 'ampel',
			icon: '🟢',
			title: 'Aufsteh-Ampel',
			detail: `${names(green.map((a) => a.name))}: aufstehen!`,
			href: '/kiosk/ampel',
			recent: false
		});
	}

	if (input.party) {
		const n = input.party.players;
		out.push({
			key: 'party',
			icon: '🎲',
			title: 'Spieleabend',
			detail: `Code ${input.party.code} · ${n === 1 ? '1 spielt mit' : `${n} spielen mit`}`,
			href: '/kiosk/spiele',
			recent: false
		});
	}

	return out;
}
