/**
 * Schnellzugriff am Tablet: ein runder Knopf unten rechts sammelt, was gerade dran ist oder
 * vor kurzem dran war – Morgen-Fahrplan, Abendroutine, Babysitter-Modus, Aufsteh-Ampel.
 * So kommt man zurück, auch wenn man eine Ansicht weggetippt hat oder auf einer anderen
 * Seite ist. Alles mit lokaler Uhrzeit „HH:MM“, Fenster über Mitternacht gibt es nicht.
 */

/** So lange nach dem Ende bleibt etwas im Knopf („vorhin“) */
export const RECENT_MINUTES = 60;

export type QuickKey = 'babysitter' | 'morning' | 'evening' | 'ampel';

export type QuickItem = {
	key: QuickKey;
	icon: string;
	title: string;
	detail: string;
	href: string;
	/** Schon vorbei, aber vor weniger als RECENT_MINUTES */
	recent: boolean;
};

export type QuickInput = {
	now: string;
	/** Babysitter-Modus läuft bis (HH:MM) */
	babysitter: { until: string } | null;
	/** Morgen-Fahrplan: Fenster und frühestes Losgehen (nur wenn heute jemand losgeht) */
	morning: { from: string; until: string; leaveAt: string } | null;
	/** Abendroutine je Kind: Fenster (bis Schlafenszeit + 30 Min.) und Stand */
	evening: { name: string; from: string; until: string; total: number; done: number }[];
	/** Aufsteh-Ampel je Kind (Zustand aus ampelState) */
	ampel: { name: string; state: 'red' | 'yellow' | 'green'; wake: string }[];
};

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

	return out;
}
