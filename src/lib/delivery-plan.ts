/**
 * Lieferfenster und Feiertage (DZ-11, FM-25): Picnic liefert sonntags und an Feiertagen nicht.
 * Zehn Tage vorher warnen, den Einkauf auf zwei Lieferungen verteilen (Haltbares früh,
 * Frisches spät) und rechnen, ob das Essen bis zur nächsten Lieferung reicht – mit Gästen.
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { publicHolidays } from '#lib/holidays.js';

export const RUSH_DAYS = 10;
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** „Do 24.12.“ */
export function shortDay(day: string): string {
	return `${WD[isoWeekday(day) % 7]} ${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.`;
}

export function daysBetween(from: string, to: string): number {
	return Math.round(
		(new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86_400_000
	);
}

/** Liefert Picnic an diesem Tag? (nicht sonntags, nicht an Feiertagen) */
export function deliveryDay(day: string, state: string | null): boolean {
	if (isoWeekday(day) === 7) return false;
	return !publicHolidays(Number(day.slice(0, 4)), state).some((h) => h.date === day);
}

export type Rush = {
	names: string[];
	/** Erster und letzter Tag ohne Lieferung */
	first: string;
	last: string;
	closedDays: number;
	daysUntil: number;
	lastBefore: string;
	firstAfter: string;
};

/** Der nächste Feiertag in `horizon` Tagen samt angrenzender Sonntage – sonst null */
export function holidayRush(today: string, state: string | null, horizon = RUSH_DAYS): Rush | null {
	const holidays = [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1].flatMap((y) =>
		publicHolidays(y, state)
	);
	const next = holidays.find((h) => h.date >= today && daysBetween(today, h.date) <= horizon);
	if (!next) return null;
	let first = next.date;
	let last = next.date;
	while (!deliveryDay(addDays(first, -1), state) && addDays(first, -1) >= today)
		first = addDays(first, -1);
	while (!deliveryDay(addDays(last, 1), state)) last = addDays(last, 1);
	const names = holidays.filter((h) => h.date >= first && h.date <= last).map((h) => h.name);
	return {
		names: [...new Set(names)],
		first,
		last,
		closedDays: daysBetween(first, last) + 1,
		daysUntil: daysBetween(today, first),
		lastBefore: addDays(first, -1),
		firstAfter: addDays(last, 1)
	};
}

export function rushText(r: Rush): string {
	const span =
		r.first === r.last ? shortDay(r.first) : `${shortDay(r.first)} bis ${shortDay(r.last)}`;
	return `${r.names.join(' und ')}: ${span} liefert Picnic nicht (${r.closedDays} ${r.closedDays === 1 ? 'Tag' : 'Tage'}). Letzte Lieferung vorher ${shortDay(r.lastBefore)}, die nächste erst ${shortDay(r.firstAfter)}`;
}

/** Was schnell verdirbt – kommt mit der zweiten, späteren Lieferung */
const FRESH =
	/milch|joghurt|quark|sahne|schmand|butter|käse|frischkäse|mozzarella|\bei(er)?\b|brot|brötchen|baguette|salat|obst|gemüse|banane|apfel|äpfel|birne|beere|traube|tomate|gurke|paprika|zucchini|pilz|champignon|kräuter|petersilie|schnittlauch|fleisch|hack|hähnchen|pute|wurst|schinken|aufschnitt|lachs|fisch|garnele|tofu|avocado|spinat|lauch|möhre|karotte|kartoffel/i;

export function isFresh(name: string): boolean {
	return FRESH.test(name);
}

/** Einkauf auf zwei Lieferungen verteilen: Haltbares früh, Frisches so spät wie möglich */
export function splitForRush<T extends { name: string }>(items: readonly T[]) {
	return {
		early: items.filter((i) => !isFresh(i.name)),
		late: items.filter((i) => isFresh(i.name))
	};
}

export type Coverage = {
	days: number;
	people: number;
	guestServings: number;
	servings: number;
	planned: number;
	missingDays: number;
	text: string;
};

/**
 * „Reicht das bis zur nächsten Lieferung?“ Gezählt werden Abendessen von heute bis zum Tag
 * vor der Lieferung; Gäste aus dem Übernachtungsplan essen mit.
 */
export function coverage(input: {
	today: string;
	nextDelivery: string | null;
	people: number;
	guestServings: number;
	plannedDinners: number;
}): Coverage | null {
	if (!input.nextDelivery || input.nextDelivery < input.today) return null;
	const days = daysBetween(input.today, input.nextDelivery);
	const servings = days * input.people + input.guestServings;
	const missingDays = Math.max(0, days - input.plannedDinners);
	const guests = input.guestServings
		? ` plus ${input.guestServings} ${input.guestServings === 1 ? 'Gäste-Portion' : 'Gäste-Portionen'}`
		: '';
	const head =
		days === 0
			? 'Die nächste Lieferung kommt heute.'
			: `Bis zur nächsten Lieferung ${shortDay(input.nextDelivery)} sind es ${days} Abendessen für ${input.people} ${input.people === 1 ? 'Person' : 'Personen'}${guests} – ${servings} Portionen.`;
	const plan =
		days === 0
			? ''
			: missingDays
				? ` Im Essensplan stehen ${input.plannedDinners} davon – für ${missingDays} ${missingDays === 1 ? 'Tag' : 'Tage'} fehlt noch ein Plan.`
				: ' Im Essensplan ist alles geplant.';
	return {
		days,
		people: input.people,
		guestServings: input.guestServings,
		servings,
		planned: input.plannedDinners,
		missingDays,
		text: head + plan
	};
}

/** Gäste-Portionen: je Gast und Abend, an dem er da ist (Ankunft bis Abreisetag ausschließlich) */
export function guestServings(
	stays: readonly { arrive: string; depart: string }[],
	from: string,
	to: string
): number {
	let n = 0;
	for (const s of stays) {
		const start = s.arrive > from ? s.arrive : from;
		const end = s.depart < to ? s.depart : to;
		if (end > start) n += daysBetween(start, end);
	}
	return n;
}
