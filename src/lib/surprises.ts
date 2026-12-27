/**
 * Geheimnisse und Kinderglaube: woran Kinder glauben, Geschenk-Planer, Adventskalender,
 * Wichteln und Schatzsuche. Reine Logik ohne Datenbank.
 */

export const BELIEFS = [
	{ key: 'christkind', label: 'Christkind' },
	{ key: 'weihnachtsmann', label: 'Weihnachtsmann' },
	{ key: 'nikolaus', label: 'Nikolaus' },
	{ key: 'osterhase', label: 'Osterhase' },
	{ key: 'zahnfee', label: 'Zahnfee' }
] as const;
export type Belief = (typeof BELIEFS)[number]['key'];
export const ALL_BELIEFS: Belief[] = BELIEFS.map((b) => b.key);

export const beliefLabel = (key: string) => BELIEFS.find((b) => b.key === key)?.label ?? key;

/** Nur bekannte Werte, in fester Reihenfolge */
export function cleanBeliefs(values: string[]): Belief[] {
	return ALL_BELIEFS.filter((b) => values.includes(b));
}

/**
 * Für die KI: wer woran glaubt. null, wenn kein Kind (mehr) glaubt – dann darf das
 * Tablet ehrlich, aber behutsam antworten.
 */
export function beliefNote(children: { name: string; beliefs: string[] }[]): string | null {
	const lines = children
		.map((c) => ({ name: c.name, list: cleanBeliefs(c.beliefs) }))
		.filter((c) => c.list.length > 0)
		.map((c) => `${c.name}: ${c.list.map(beliefLabel).join(', ')}`);
	return lines.length ? lines.join('\n') : null;
}

export const GIFT_STATUS = [
	{ key: 'idee', label: 'Idee' },
	{ key: 'besorgt', label: 'Besorgt' },
	{ key: 'verpackt', label: 'Verpackt' },
	{ key: 'versteckt', label: 'Versteckt' },
	{ key: 'verschenkt', label: 'Verschenkt' }
] as const;
export type GiftStatus = (typeof GIFT_STATUS)[number]['key'];
export const giftStatusLabel = (key: string) =>
	GIFT_STATUS.find((s) => s.key === key)?.label ?? key;
export const isGiftStatus = (v: string): v is GiftStatus => GIFT_STATUS.some((s) => s.key === v);

export type GiftLine = { for: string; title: string; status: string };

/** „Was fehlt noch?“ – Geschenke, die nur Idee sind, je Person */
export function giftsMissingText(gifts: GiftLine[]): string {
	const open = gifts.filter((g) => g.status === 'idee');
	if (open.length === 0) return 'Alle Geschenke sind besorgt.';
	const byPerson = new Map<string, string[]>();
	for (const g of open) byPerson.set(g.for, [...(byPerson.get(g.for) ?? []), g.title]);
	const parts = [...byPerson].map(([who, titles]) => `für ${who}: ${titles.join(', ')}`);
	return `Noch zu besorgen – ${parts.join('; ')}.`;
}

/** Türchen von heute (1–24) oder null außerhalb der Adventszeit */
export function adventDay(today: string): number | null {
	const [, month, day] = today.split('-').map(Number);
	return month === 12 && day >= 1 && day <= 24 ? day : null;
}

/**
 * Wichteln: zufällige Reihenfolge, jede Person beschenkt die nächste – so beschenkt sich
 * niemand selbst, und es gibt keine Paare, die sich gegenseitig beschenken (ab drei).
 */
export function drawWichtel(ids: string[], random = Math.random): Record<string, string> {
	if (ids.length < 2) throw new Error('Mindestens zwei Personen');
	const order = [...ids];
	for (let i = order.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[order[i], order[j]] = [order[j], order[i]];
	}
	return Object.fromEntries(order.map((id, i) => [id, order[(i + 1) % order.length]]));
}

const fold = (s: string) =>
	s
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/** Lösungswort gesagt? (Groß/klein, Umlaute und Satzzeichen egal; Wort im Satz reicht) */
export function huntAnswerMatches(said: string, answer: string): boolean {
	const want = fold(answer);
	if (!want) return false;
	return ` ${fold(said)} `.includes(` ${want} `);
}

/** Termin der Überraschung schon erreicht? */
export const visibleNow = (showAt: Date | null, now: Date) => !showAt || showAt <= now;
