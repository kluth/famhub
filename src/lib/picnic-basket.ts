/**
 * Picnic-Korb (P9): Allergie-Warnungen, Korb-Ansage, Bestellschluss am Vorabend.
 * Rein und ohne Server-Abhängigkeiten, damit es überall testbar bleibt.
 */

/** Allergene und die Wörter, an denen man sie im Produktnamen erkennt */
export const ALLERGENS: Record<string, readonly string[]> = {
	Nüsse: [
		'nuss',
		'nüss',
		'mandel',
		'haselnu',
		'walnu',
		'cashew',
		'pistazie',
		'pekan',
		'macadamia',
		'nutella',
		'nougat',
		'marzipan',
		'krokant'
	],
	Erdnüsse: ['erdnu', 'erdnü', 'peanut'],
	Milch: [
		'milch',
		'joghurt',
		'jogurt',
		'käse',
		'sahne',
		'butter',
		'quark',
		'schmand',
		'mozzarella',
		'kefir',
		'molke',
		'pudding',
		'schoko'
	],
	Gluten: [
		'weizen',
		'dinkel',
		'roggen',
		'gerste',
		'brot',
		'brötchen',
		'toast',
		'nudel',
		'spaghetti',
		'pasta',
		'mehl',
		'keks',
		'zwieback',
		'croissant',
		'pizza'
	],
	Ei: [' ei ', ' eier', 'eier ', 'mayo'],
	Fisch: ['fisch', 'lachs', 'thunfisch', 'hering', 'forelle', 'kabeljau', 'sardine'],
	Soja: ['soja', 'tofu', 'edamame'],
	Sesam: ['sesam', 'tahin', 'hummus'],
	Sellerie: ['sellerie'],
	Senf: ['senf'],
	Krebstiere: ['garnele', 'krabbe', 'shrimp', 'scampi', 'hummer']
};

/** So schreiben Familien es in die Hinweise: „Nussallergie“, „keine Laktose“, „Zöliakie“ … */
const NOTE_WORDS: [RegExp, string][] = [
	[/erdn[uü]/i, 'Erdnüsse'],
	[/(?<!erd)n[uü]ss|mandel|haselnu/i, 'Nüsse'],
	[/laktose|lactose|milchzucker|milcheiwei|kuhmilch|milchallergie/i, 'Milch'],
	[/gluten|z[oö]liakie|weizen/i, 'Gluten'],
	[/\bei(er)?(allergie|weiß|weiss)|h[üu]hnerei/i, 'Ei'],
	[/fisch/i, 'Fisch'],
	[/soja/i, 'Soja'],
	[/sesam/i, 'Sesam'],
	[/sellerie/i, 'Sellerie'],
	[/senf/i, 'Senf'],
	[/krebs|garnele|krabbe|meeresfr/i, 'Krebstiere']
];

/** Welche Allergene in freien Gesundheitshinweisen stehen */
export function allergensFrom(notes: string | null | undefined): string[] {
	if (!notes) return [];
	const found = NOTE_WORDS.filter(([re]) => re.test(notes)).map(([, name]) => name);
	return [...new Set(found)];
}

/** Welche der Allergene der Produktname verrät (Treffer, keine Garantie) */
export function allergyHits(productName: string, allergens: readonly string[]): string[] {
	// Ein Leerzeichen im Suchwort heißt Wortgrenze („ ei “ trifft nicht „Brei“)
	const name = ` ${productName.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ')} `;
	return allergens.filter((a) => (ALLERGENS[a] ?? []).some((w) => name.includes(w)));
}

export type AllergyPerson = { name: string; allergens: readonly string[] };

/** Hinweise wie „Ben: Nüsse“ für ein Produkt */
export function allergyWarnings(productName: string, people: readonly AllergyPerson[]): string[] {
	return people.flatMap((p) => {
		const hits = allergyHits(productName, p.allergens);
		return hits.length ? [`${p.name}: ${hits.join(', ')}`] : [];
	});
}

export type BasketLine = {
	name: string;
	quantity: number;
	priceCents: number;
	unavailable: boolean;
	warnings: string[];
};

export type BasketView = {
	lines: BasketLine[];
	totalCents: number;
	minimumCents: number | null;
	/** Bestellschluss (ISO) des gewählten Lieferfensters */
	cutOff: string | null;
	windowStart: string | null;
};

export function euro(cents: number): string {
	return (cents / 100).toLocaleString('de-DE', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
}

/** Wie viel bis zum Mindestbestellwert fehlt (0, wenn erreicht oder unbekannt) */
export function minimumGap(basket: Pick<BasketView, 'totalCents' | 'minimumCents'>): number {
	if (basket.minimumCents === null) return 0;
	return Math.max(0, basket.minimumCents - basket.totalCents);
}

function lineText(l: BasketLine) {
	return l.quantity > 1 ? `${l.quantity}× ${l.name}` : l.name;
}

/** Was das Tablet auf „Was ist im Picnic-Korb?“ sagt */
export function basketAnswer(basket: BasketView, timeZone: string, now = new Date()): string {
	if (!basket.lines.length) return 'Der Picnic-Korb ist leer.';
	const count = basket.lines.reduce((n, l) => n + l.quantity, 0);
	const names = basket.lines.slice(0, 6).map(lineText);
	const more = basket.lines.length - names.length;
	const parts = [
		`Im Picnic-Korb ${count === 1 ? 'liegt eine Sache' : `liegen ${count} Sachen`} für ${euro(basket.totalCents)} Euro: ${names.join(', ')}${more > 0 ? ` und ${more} weitere` : ''}.`
	];
	const gap = minimumGap(basket);
	if (gap > 0) parts.push(`Bis zum Mindestbestellwert fehlen noch ${euro(gap)} Euro.`);
	const gone = basket.lines.filter((l) => l.unavailable);
	if (gone.length) parts.push(`Gerade nicht lieferbar: ${gone.map((l) => l.name).join(', ')}.`);
	const warned = basket.lines.filter((l) => l.warnings.length);
	for (const l of warned.slice(0, 3)) {
		parts.push(`Achtung, ${l.name} – ${l.warnings.join('; ')}.`);
	}
	if (basket.cutOff) {
		const cut = new Date(basket.cutOff);
		if (cut.getTime() > now.getTime())
			parts.push(`Bestellschluss ist ${whenText(cut, timeZone, now)}.`);
	}
	return parts.join(' ');
}

function dayKey(d: Date, timeZone: string) {
	return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(d);
}

/** „heute um 22 Uhr“, „morgen um 21 Uhr 30“, „am Freitag um 22 Uhr“ */
export function whenText(d: Date, timeZone: string, now = new Date()): string {
	const [h, m] = new Intl.DateTimeFormat('de-DE', {
		timeZone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	})
		.format(d)
		.split(':')
		.map(Number);
	const clock = m ? `${h} Uhr ${m}` : `${h} Uhr`;
	const today = dayKey(now, timeZone);
	const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
	const key = dayKey(d, timeZone);
	if (key === today) return `heute um ${clock}`;
	if (key === tomorrow) return `morgen um ${clock}`;
	const weekday = new Intl.DateTimeFormat('de-DE', { timeZone, weekday: 'long' }).format(d);
	return `am ${weekday} um ${clock}`;
}

/** Stunden vor dem Bestellschluss, ab denen erinnert wird */
export const CUTOFF_LEAD_HOURS = 4;

/** Am Vorabend erinnern: Der Korb ist nicht leer, der Bestellschluss kommt in den nächsten Stunden. */
export function cutoffReminderDue(
	basket: Pick<BasketView, 'lines' | 'cutOff'>,
	now = new Date()
): boolean {
	if (!basket.cutOff || !basket.lines.length) return false;
	const left = new Date(basket.cutOff).getTime() - now.getTime();
	return left > 0 && left <= CUTOFF_LEAD_HOURS * 3_600_000;
}
