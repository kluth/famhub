/**
 * Haushaltsbuch (P9): Kategorien, Beträge aus gesprochenem Text, Monatsübersicht und Ansage.
 * Rein und ohne Server-Abhängigkeiten.
 */

export const EXPENSE_CATEGORIES = [
	{ key: 'lebensmittel', label: 'Lebensmittel', icon: '🛒' },
	{ key: 'drogerie', label: 'Drogerie', icon: '🧴' },
	{ key: 'haushalt', label: 'Haushalt', icon: '🏠' },
	{ key: 'kinder', label: 'Kinder', icon: '🧸' },
	{ key: 'freizeit', label: 'Freizeit', icon: '🎡' },
	{ key: 'kleidung', label: 'Kleidung', icon: '👕' },
	{ key: 'mobil', label: 'Auto & Fahrten', icon: '🚗' },
	{ key: 'rechnung', label: 'Rechnungen', icon: '🧾' },
	{ key: 'sonstiges', label: 'Sonstiges', icon: '📦' }
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]['key'];

export function isExpenseCategory(v: string): v is ExpenseCategory {
	return EXPENSE_CATEGORIES.some((c) => c.key === v);
}

export function categoryLabel(key: string): string {
	return EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? 'Sonstiges';
}

/** Höchstbetrag einer einzelnen Ausgabe (gegen Tippfehler und Versprecher) */
export const MAX_EXPENSE_CENTS = 10_000_00;
export const STORE_MAX = 40;

const STORE_CATEGORIES: [RegExp, ExpenseCategory][] = [
	[
		/rewe|edeka|aldi|lidl|penny|netto|kaufland|picnic|real|globus|tegut|norma|bäcker|baecker|metzger|markt|flaschenpost|getränke|getraenke/,
		'lebensmittel'
	],
	[/\bdm\b|rossmann|müller|mueller|budni|apotheke/, 'drogerie'],
	[/ikea|obi|bauhaus|hornbach|toom|hagebau|baumarkt|tedi|action/, 'haushalt'],
	[/aral|shell|esso|jet|tankstelle|tanken|db\b|bahn|parken|werkstatt|tüv|tuev/, 'mobil'],
	[/h&m|zara|c&a|kik|primark|deichmann|schuh|kleid/, 'kleidung'],
	[/spielzeug|smyths|thalia|kita|schule|kinder/, 'kinder'],
	[/kino|zoo|schwimmbad|freizeit|restaurant|eis|cafe|café|pizza|döner|doener/, 'freizeit']
];

/** Kategorie nach dem Laden raten */
export function guessExpenseCategory(store: string): ExpenseCategory {
	const s = store.toLowerCase();
	return STORE_CATEGORIES.find(([re]) => re.test(s))?.[1] ?? 'sonstiges';
}

/** „34,20“, „34.20“, „34 €“, „1.234,50“ → Cent; null, wenn kein Betrag */
export function parseAmount(input: string): number | null {
	const s = input.trim().replace(/\s*(€|euro|eur)\s*$/i, '');
	const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:[,.](\d{1,2}))?$/.exec(s);
	if (!m) return null;
	const euros = Number(m[1].replace(/\./g, ''));
	const cents = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
	const total = euros * 100 + cents;
	return total > 0 && total <= MAX_EXPENSE_CENTS ? total : null;
}

/** Wörter, die keine Läden sind („Stell einen Timer 10,5“) */
const NOT_STORES =
	/^(stell|stelle|timer|wecker|erinnere|erinner|wie|was|wann|wo|wer|trag|sag|schreib|setz|noch|ja|nein|minuten?|stunden?|sekunden?|punkte?|mach|zeig|spiel|fieber|temperatur|grad|gewicht|liste|einkaufsliste)\b/;

const VERB = '(?:ausgegeben|bezahlt|gezahlt|eingekauft|gekostet)';

function cleanStore(raw: string): string | null {
	const store = raw
		.replace(/^(?:ich habe|ich hab|wir haben|hab|habe|heute|gerade|eben)\s+/g, '')
		.replace(/^(?:bei|beim|im|in der|in|vom|von)\s+/, '')
		.replace(/[.,:!?]+$/g, '')
		.trim();
	if (store.length < 2 || store.length > STORE_MAX || NOT_STORES.test(store)) return null;
	if (/\d/.test(store) || store.split(/\s+/).length > 3) return null;
	return store.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
}

/** Betrag aus „34,20“, „34 Euro 20“, „34 Euro“ (Euro oder zwei Nachkommastellen nötig) */
function amountFrom(euros: string, cents: string | undefined, hasEuro: boolean): number | null {
	// Ohne „Euro“ nur mit zwei Nachkommastellen – „38,5“ ist eher Fieber als Geld
	if (!hasEuro && cents?.length !== 2) return null;
	return parseAmount(cents ? `${euros},${cents.padStart(2, '0')}` : euros);
}

/**
 * Gesprochene Ausgabe erkennen: „Rewe 34,20“, „Bei dm 12 Euro 50 ausgegeben“,
 * „Ich habe 23,90 bei Aldi bezahlt“. null, wenn es keine ist.
 */
export function parseSpending(text: string): { store: string; cents: number } | null {
	const s = text
		.toLowerCase()
		.replace(/€/g, ' euro ')
		.replace(/\s+/g, ' ')
		.replace(/[.!?]+$/, '')
		.trim();
	// „<Laden> 34,20 (Euro) (ausgegeben)“
	let m = new RegExp(
		`^(.+?)[ ,:]+(\\d{1,4})(?:[,.](\\d{1,2}))?( euro)?(?: (\\d{1,2}))?(?: ${VERB})?$`
	).exec(s);
	if (m) {
		const store = cleanStore(m[1]);
		const cents = amountFrom(m[2], m[3] ?? m[5], !!m[4]);
		if (store && cents) return { store, cents };
	}
	// „(Ich habe) 34,20 (Euro) bei <Laden> (ausgegeben)“
	m = new RegExp(
		`^(?:ich habe |ich hab |wir haben |hab )?(\\d{1,4})(?:[,.](\\d{1,2}))?( euro)?(?: (\\d{1,2}))? (?:bei|beim|im|in der|in) (.+?)(?: ${VERB})?$`
	).exec(s);
	if (m) {
		const store = cleanStore(m[5]);
		const cents = amountFrom(m[1], m[2] ?? m[4], !!m[3]);
		if (store && cents) return { store, cents };
	}
	return null;
}

export type ExpenseRow = {
	day: string;
	amountCents: number;
	store: string;
	category: string;
};

export type MonthSummary = {
	month: string;
	totalCents: number;
	budgetCents: number | null;
	/** Übrig (negativ: drüber) */
	leftCents: number | null;
	byCategory: { key: string; label: string; cents: number }[];
	byStore: { store: string; cents: number }[];
	/** Für den Rest des Monats pro Tag (nur mit Budget und wenn noch Tage übrig sind) */
	perDayCents: number | null;
};

function daysInMonth(month: string) {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Monatsübersicht für YYYY-MM; `today` für „pro Tag noch“ */
export function monthSummary(
	rows: ExpenseRow[],
	month: string,
	budgetCents: number | null,
	today: string
): MonthSummary {
	const inMonth = rows.filter((r) => r.day.startsWith(month));
	const totalCents = inMonth.reduce((s, r) => s + r.amountCents, 0);
	const cat = new Map<string, number>();
	const store = new Map<string, number>();
	for (const r of inMonth) {
		cat.set(r.category, (cat.get(r.category) ?? 0) + r.amountCents);
		store.set(r.store, (store.get(r.store) ?? 0) + r.amountCents);
	}
	const byCategory = [...cat]
		.map(([key, cents]) => ({ key, label: categoryLabel(key), cents }))
		.sort((a, b) => b.cents - a.cents);
	const byStore = [...store]
		.map(([s, cents]) => ({ store: s, cents }))
		.sort((a, b) => b.cents - a.cents)
		.slice(0, 5);
	const leftCents = budgetCents === null ? null : budgetCents - totalCents;
	let perDayCents: number | null = null;
	if (leftCents !== null && leftCents > 0 && today.startsWith(month)) {
		const daysLeft = daysInMonth(month) - Number(today.slice(8, 10)) + 1;
		perDayCents = Math.floor(leftCents / daysLeft);
	}
	return { month, totalCents, budgetCents, leftCents, byCategory, byStore, perDayCents };
}

export function euroText(cents: number): string {
	const abs = Math.abs(cents);
	const text =
		abs % 100 === 0
			? (abs / 100).toLocaleString('de-DE')
			: (abs / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	return `${cents < 0 ? 'minus ' : ''}${text} Euro`;
}

/** Was das Tablet auf „Wie viel haben wir diesen Monat ausgegeben?“ sagt */
export function budgetAnswer(sum: MonthSummary): string {
	if (!sum.totalCents) {
		return sum.budgetCents
			? `Diesen Monat ist noch nichts eingetragen. Das Budget sind ${euroText(sum.budgetCents)}.`
			: 'Diesen Monat ist noch nichts eingetragen.';
	}
	const parts = [`Diesen Monat habt ihr ${euroText(sum.totalCents)} ausgegeben`];
	const top = sum.byCategory[0];
	if (top && sum.byCategory.length > 1)
		parts[0] += `, davon ${euroText(top.cents)} für ${top.label}`;
	parts[0] += '.';
	if (sum.leftCents !== null && sum.budgetCents !== null) {
		parts.push(
			sum.leftCents >= 0
				? `Vom Budget sind noch ${euroText(sum.leftCents)} übrig${sum.perDayCents ? ` – etwa ${euroText(sum.perDayCents)} pro Tag` : ''}.`
				: `Das sind ${euroText(-sum.leftCents)} über dem Budget.`
		);
	}
	return parts.join(' ');
}

/** Rückmeldung nach „Rewe 34,20“ */
export function spendingAnswer(store: string, cents: number, sum: MonthSummary): string {
	const base = `Notiert: ${euroText(cents)} bei ${store}.`;
	if (sum.budgetCents === null || sum.leftCents === null) {
		return `${base} Diesen Monat sind es ${euroText(sum.totalCents)}.`;
	}
	return sum.leftCents >= 0
		? `${base} Vom Budget sind noch ${euroText(sum.leftCents)} übrig.`
		: `${base} Ihr seid jetzt ${euroText(-sum.leftCents)} über dem Budget.`;
}
