/**
 * Größere Anschaffungen (Waschmaschine, NAS mit Festplatten …): je Komponente bis zu drei
 * Modelle, deren Preise FamHub regelmäßig prüft, dazu Zweck, Einsparungen und grobe
 * Amortisation. Reine Logik ohne Datenbank.
 */

export const MAX_ACQUISITIONS = 30;
export const MAX_PARTS = 12;
export const MAX_MODELS = 3;
export const MAX_SAVINGS = 10;
/** So oft prüft FamHub die Preise einer offenen Anschaffung von selbst */
export const PRICE_INTERVAL_HOURS = 6;
/** Tagespreise je Modell für den Verlauf */
export const MAX_HISTORY = 180;

export type PricePoint = [day: string, cents: number];

export type SavingLine = {
	label: string;
	monthlyCents: number;
	/** Fällt dieser Vertrag weg? (Verträge & Mitgliedschaften) */
	contractId?: string | null;
	source: 'ai' | 'rule' | 'manual';
};

export type ModelLike = { id: string; priceCents: number | null; chosen: boolean };
export type PartLike = { quantity: number; models: readonly ModelLike[] };

/** Preis aus Text oder Zahl: „1.299,00 €“, „499.90“, 499.9 → Cent; unbrauchbar → null */
export function toCents(value: unknown): number | null {
	if (typeof value === 'number') {
		return Number.isFinite(value) && value > 0 && value < 1_000_000
			? Math.round(value * 100)
			: null;
	}
	if (typeof value !== 'string') return null;
	const cleaned = value.replace(/[^\d.,]/g, '');
	if (!/\d/.test(cleaned)) return null;
	const at = Math.max(cleaned.lastIndexOf(','), cleaned.lastIndexOf('.'));
	const decimals = cleaned.length - at - 1;
	// Das letzte Trennzeichen mit ein oder zwei Ziffern danach ist das Dezimalzeichen, sonst
	// sind alle Trennzeichen Tausender-Punkte
	const normalized =
		at >= 0 && decimals <= 2
			? `${cleaned.slice(0, at).replace(/[.,]/g, '')}.${cleaned.slice(at + 1)}`
			: cleaned.replace(/[.,]/g, '');
	return toCents(Number(normalized));
}

function walk(node: unknown, found: number[]) {
	if (Array.isArray(node)) {
		for (const n of node) walk(n, found);
		return;
	}
	if (!node || typeof node !== 'object') return;
	const o = node as Record<string, unknown>;
	const currency = o.priceCurrency;
	const euro = currency === undefined || currency === 'EUR';
	if (euro) {
		for (const key of ['lowPrice', 'price']) {
			const c = toCents(o[key]);
			if (c !== null) found.push(c);
		}
	}
	for (const key of ['offers', '@graph', 'priceSpecification', 'mainEntity']) {
		if (key in o) walk(o[key], found);
	}
}

const attr = (tag: string, name: string) =>
	new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find(Boolean);

/**
 * Preis von einer Produktseite: strukturierte Daten (JSON-LD, Produkt-Meta, Mikrodaten), wie
 * sie Shops und Preisvergleiche für Suchmaschinen einbauen. Der niedrigste Euro-Preis zählt.
 */
export function extractPrice(html: string): number | null {
	const found: number[] = [];
	const scripts = html.matchAll(
		/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
	);
	for (const [, body] of scripts) {
		try {
			walk(JSON.parse(body.trim()), found);
		} catch {
			// kaputtes JSON-LD: nächster Block
		}
	}
	if (!found.length) {
		for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
			const key = attr(tag, 'property') ?? attr(tag, 'itemprop') ?? attr(tag, 'name');
			if (key && /^(product:price:amount|og:price:amount|price)$/i.test(key)) {
				const c = toCents(attr(tag, 'content'));
				if (c !== null) found.push(c);
			}
		}
	}
	return found.length ? Math.min(...found) : null;
}

/** Günstigstes Modell mit Preis – oder das ausgewählte, wenn es einen Preis hat */
export function bestModel<M extends ModelLike>(models: readonly M[]): M | null {
	const chosen = models.find((m) => m.chosen && m.priceCents !== null);
	if (chosen) return chosen;
	let best: M | null = null;
	for (const m of models) {
		if (m.priceCents !== null && (best === null || m.priceCents < (best.priceCents ?? 0))) best = m;
	}
	return best;
}

/** Summe über alle Komponenten (Stückzahl × bester Preis); `complete`: alle haben einen Preis */
export function bundleTotal(parts: readonly PartLike[]): { cents: number; complete: boolean } {
	let cents = 0;
	let complete = parts.length > 0;
	for (const p of parts) {
		const best = bestModel(p.models);
		if (best?.priceCents == null) complete = false;
		else cents += best.priceCents * Math.max(1, p.quantity);
	}
	return { cents, complete };
}

export function savingsTotal(lines: readonly Pick<SavingLine, 'monthlyCents'>[]): number {
	return lines.reduce((sum, l) => sum + Math.max(0, l.monthlyCents), 0);
}

export type Amortization = {
	/** Einsparung minus laufende Kosten je Monat */
	netMonthlyCents: number;
	/** Ganze Monate, bis sich der Kauf bezahlt gemacht hat; null: rechnet sich so nicht */
	months: number | null;
};

export function amortization(
	priceCents: number,
	savingsMonthlyCents: number,
	runningMonthlyCents: number
): Amortization {
	const netMonthlyCents = savingsMonthlyCents - Math.max(0, runningMonthlyCents);
	if (netMonthlyCents <= 0 || priceCents <= 0) return { netMonthlyCents, months: null };
	return { netMonthlyCents, months: Math.ceil(priceCents / netMonthlyCents) };
}

/** „nach etwa 8 Monaten“, „nach etwa 2 Jahren und 3 Monaten“ */
export function monthsText(months: number): string {
	const years = Math.floor(months / 12);
	const rest = months % 12;
	const m = (n: number) => (n === 1 ? '1 Monat' : `${n} Monaten`);
	if (!years) return `nach etwa ${m(months)}`;
	const y = years === 1 ? '1 Jahr' : `${years} Jahren`;
	return rest ? `nach etwa ${y} und ${m(rest)}` : `nach etwa ${y}`;
}

/** Tagespreis in den Verlauf: je Tag der niedrigste, die ältesten fallen heraus */
export function pushHistory(history: readonly PricePoint[], day: string, cents: number) {
	const last = history.at(-1);
	if (last && last[0] === day) {
		return [...history.slice(0, -1), [day, Math.min(last[1], cents)] as PricePoint];
	}
	return [...history, [day, cents] as PricePoint].slice(-MAX_HISTORY);
}

/**
 * Lohnt eine Meldung? Neuer Tiefstpreis (unter dem bisher niedrigsten) oder die eigene
 * Preisgrenze erreicht – aber nicht, wenn der alte Preis schon darunter lag.
 */
export function priceAlert(
	before: number | null,
	lowest: number | null,
	now: number,
	alertBelow: number | null
): 'lowest' | 'limit' | null {
	if (alertBelow !== null && now <= alertBelow && (before === null || before > alertBelow)) {
		return 'limit';
	}
	if (lowest !== null && now < lowest) return 'lowest';
	return null;
}

/** Inhaltswörter eines Modellnamens, die in einem Angebot vorkommen müssen */
export function modelTokens(name: string): string[] {
	return name
		.toLocaleLowerCase('de-DE')
		.split(/[^\p{L}\p{N}]+/u)
		.filter((t) => t.length >= 3 || /\d/.test(t));
}

/** Passt ein Prospekt-Angebot zum Modell? Alle Inhaltswörter müssen vorkommen */
export function offerMatches(modelName: string, offerText: string): boolean {
	const tokens = modelTokens(modelName);
	if (!tokens.length) return false;
	const text = offerText.toLocaleLowerCase('de-DE').replace(/[^\p{L}\p{N}]+/gu, ' ');
	const compact = text.replace(/ /g, '');
	return tokens.every((t) => text.includes(t) || compact.includes(t));
}

type ContractForRule = { id: string; name: string; monthlyCents: number };

/** Faustregeln ohne KI: wofür eine Anschaffung gut ist und welche Verträge wegfallen könnten */
const RULES: readonly {
	item: RegExp;
	purpose: string;
	contract: RegExp;
}[] = [
	{
		item: /\b(nas|homeserver|heimserver|server|festplatte|festplatten|hdd|ssd|raspberry)/i,
		purpose: 'Fotos, Dateien und Sicherungen zu Hause speichern statt in der Cloud',
		contract:
			/cloud|icloud|google ?one|dropbox|onedrive|pcloud|backup|speicher|amazon ?photos|magenta ?cloud|strato/i
	},
	{
		item: /\b(router|fritz ?box|modem)/i,
		purpose: 'Eigener Router statt Mietgerät vom Anbieter',
		contract: /router|miete|mietger/i
	},
	{
		item: /\b(drucker|laserdrucker|laser)/i,
		purpose: 'Eigener Drucker statt Tinten-Abo',
		contract: /instant ?ink|tinte|druck/i
	}
];

export function rulePurposes(
	texts: readonly string[],
	contracts: readonly ContractForRule[]
): { purposes: string[]; savings: SavingLine[] } {
	const joined = texts.join(' ');
	const purposes: string[] = [];
	const savings: SavingLine[] = [];
	for (const rule of RULES) {
		if (!rule.item.test(joined)) continue;
		purposes.push(rule.purpose);
		for (const c of contracts) {
			if (rule.contract.test(c.name) && !savings.some((s) => s.contractId === c.id)) {
				savings.push({
					label: `${c.name} fällt weg`,
					monthlyCents: c.monthlyCents,
					contractId: c.id,
					source: 'rule'
				});
			}
		}
	}
	return { purposes, savings };
}

/** Gespeicherte Einsparungen aus der Datenbank (jsonb) streng lesen */
export function readSavings(value: unknown): SavingLine[] {
	if (!Array.isArray(value)) return [];
	const out: SavingLine[] = [];
	for (const raw of value as unknown[]) {
		if (!raw || typeof raw !== 'object') continue;
		const o = raw as Record<string, unknown>;
		if (typeof o.label !== 'string' || typeof o.monthlyCents !== 'number') continue;
		const source = o.source === 'ai' || o.source === 'rule' ? o.source : 'manual';
		out.push({
			label: o.label.slice(0, 80),
			monthlyCents: Math.max(0, Math.round(o.monthlyCents)),
			contractId: typeof o.contractId === 'string' ? o.contractId : null,
			source
		});
	}
	return out.slice(0, MAX_SAVINGS);
}

/** Verlauf aus der Datenbank (jsonb) streng lesen */
export function readHistory(value: unknown): PricePoint[] {
	if (!Array.isArray(value)) return [];
	return (value as unknown[]).filter(
		(p): p is PricePoint => Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'number'
	);
}

export type OfferHit = {
	retailer: string;
	title: string;
	priceCents: number;
	oldPriceCents: number | null;
	until: string | null;
	/** Angebot bei marktguru */
	url?: string;
};

export function readOffers(value: unknown): OfferHit[] {
	if (!Array.isArray(value)) return [];
	return (value as unknown[]).filter(
		(o): o is OfferHit =>
			!!o &&
			typeof o === 'object' &&
			typeof (o as OfferHit).retailer === 'string' &&
			typeof (o as OfferHit).priceCents === 'number'
	);
}

/* ---------- KI: Zweck und Einsparungen ---------- */

export const PURPOSE_SYSTEM = `Du hilfst einer Familie bei einer größeren Anschaffung. Erkenne in wenigen Stichworten, wofür sie gedacht ist (z. B. „Fotos zu Hause statt in der Cloud speichern“), und schätze grob, was sie im Monat spart und was sie laufend kostet.
- Wegfallende Verträge NUR aus der Liste der Familie, mit deren id und deren Monatsbetrag.
- Weitere Einsparungen nur, wenn sie naheliegen (z. B. weniger Strom als ein altes Gerät, kein Waschsalon mehr), als vorsichtige Schätzung ohne Vertrag (contract_id null).
- Laufende Kosten: Strom (0,35 € je kWh, typische Leistung im Alltag) und Verbrauchsmaterial, je Monat.
- Ist es nur ein Ersatz ohne Einsparung, bleibt savings leer.
Antworte knapp auf Deutsch.`;

export const PURPOSE_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['purposes', 'savings', 'running_monthly_euro', 'note'],
	properties: {
		purposes: { type: 'array', items: { type: 'string' } },
		savings: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['label', 'monthly_euro', 'contract_id'],
				properties: {
					label: { type: 'string' },
					monthly_euro: { type: 'number' },
					contract_id: { type: ['string', 'null'] }
				}
			}
		},
		running_monthly_euro: { type: 'number' },
		note: { type: 'string' }
	}
} as const;

export function purposePrompt(opts: {
	name: string;
	purpose: string | null;
	parts: readonly { name: string; quantity: number; models: readonly string[] }[];
	priceCents: number | null;
	contracts: readonly ContractForRule[];
}): string {
	const euro = (c: number) => (c / 100).toFixed(2);
	const lines = [
		`Anschaffung: ${opts.name}`,
		opts.purpose ? `Zweck laut Familie: ${opts.purpose}` : 'Zweck: (nicht angegeben)',
		opts.priceCents !== null ? `Preis zusammen: ${euro(opts.priceCents)} €` : 'Preis: noch offen',
		'Komponenten:',
		...opts.parts.map(
			(p) =>
				`- ${p.quantity}× ${p.name}${p.models.length ? ` (Modelle: ${p.models.join(', ')})` : ''}`
		),
		'Verträge der Familie (id · Name · € im Monat):',
		...(opts.contracts.length
			? opts.contracts.map((c) => `- ${c.id} · ${c.name} · ${euro(c.monthlyCents)}`)
			: ['- keine eingetragen'])
	];
	return lines.join('\n');
}

const euroToCents = (v: unknown, max: number) =>
	typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v * 100)) : 0;

/**
 * Antwort der KI streng prüfen: Verträge nur aus der Liste (mit ihrem echten Betrag), Beträge
 * gedeckelt, höchstens MAX_SAVINGS Zeilen. null: unbrauchbar.
 */
export function parsePurpose(
	raw: unknown,
	contracts: readonly ContractForRule[]
): {
	purposes: string[];
	savings: SavingLine[];
	runningMonthlyCents: number;
	note: string | null;
} | null {
	if (!raw || typeof raw !== 'object') return null;
	const o = raw as Record<string, unknown>;
	if (!Array.isArray(o.purposes) || !Array.isArray(o.savings)) return null;
	const purposes = (o.purposes as unknown[])
		.filter((p): p is string => typeof p === 'string' && p.trim() !== '')
		.map((p) => p.trim().slice(0, 120))
		.slice(0, 5);
	const savings: SavingLine[] = [];
	for (const s of o.savings as unknown[]) {
		if (!s || typeof s !== 'object') continue;
		const line = s as Record<string, unknown>;
		const contract = contracts.find((c) => c.id === line.contract_id);
		// Ein Vertrag, den es nicht gibt, ist erfunden – dann zählt auch der Betrag nicht
		if (typeof line.contract_id === 'string' && line.contract_id && !contract) continue;
		if (contract && savings.some((x) => x.contractId === contract.id)) continue;
		const label = typeof line.label === 'string' ? line.label.trim().slice(0, 80) : '';
		if (!label && !contract) continue;
		savings.push({
			label: label || (contract ? `${contract.name} fällt weg` : ''),
			monthlyCents: contract ? contract.monthlyCents : euroToCents(line.monthly_euro, 50_000),
			contractId: contract?.id ?? null,
			source: 'ai'
		});
	}
	const note = typeof o.note === 'string' && o.note.trim() ? o.note.trim().slice(0, 500) : null;
	return {
		purposes,
		savings: savings.filter((s) => s.monthlyCents > 0).slice(0, MAX_SAVINGS),
		runningMonthlyCents: euroToCents(o.running_monthly_euro, 50_000),
		note
	};
}

/* ---------- KI: Preise im Netz suchen ---------- */

export const PRICE_SEARCH_SYSTEM = `Du suchst für eine Familie aktuelle Preise in deutschen Online-Shops. Suche jedes Modell im Netz und nenne den günstigsten seriösen Neupreis (inklusive Mehrwertsteuer, ohne Marktplatz-Gebrauchtware) mit Shop und direktem Link zur Produktseite. Findest du ein Modell nicht sicher, lass es weg. Antworte am Ende NUR mit JSON in der Form {"prices":[{"id":"…","euro":123.45,"shop":"…","url":"https://…"}]}.`;

export function priceSearchPrompt(models: readonly { id: string; name: string; part: string }[]) {
	return [
		'Modelle (id · Komponente · Modell):',
		...models.map((m) => `- ${m.id} · ${m.part} · ${m.name}`)
	].join('\n');
}

/** JSON am Ende einer freien Antwort finden und streng prüfen */
export function parsePriceSearch(
	text: string,
	ids: readonly string[]
): { id: string; cents: number; shop: string | null; url: string | null }[] {
	const start = text.indexOf('{');
	const end = text.lastIndexOf('}');
	if (start < 0 || end <= start) return [];
	let data: unknown;
	try {
		data = JSON.parse(text.slice(start, end + 1));
	} catch {
		return [];
	}
	const prices = (data as { prices?: unknown }).prices;
	if (!Array.isArray(prices)) return [];
	const out: { id: string; cents: number; shop: string | null; url: string | null }[] = [];
	for (const p of prices as unknown[]) {
		if (!p || typeof p !== 'object') continue;
		const o = p as Record<string, unknown>;
		const id = typeof o.id === 'string' ? o.id : '';
		const cents = toCents(o.euro);
		if (!ids.includes(id) || cents === null || out.some((x) => x.id === id)) continue;
		const url =
			typeof o.url === 'string' && /^https:\/\/[^\s]+$/.test(o.url) ? o.url.slice(0, 500) : null;
		const shop = typeof o.shop === 'string' && o.shop.trim() ? o.shop.trim().slice(0, 60) : null;
		out.push({ id, cents, shop, url });
	}
	return out;
}

/** Shop aus der Adresse: „https://www.otto.de/p/…“ → „otto.de“ */
export function shopOf(url: string): string | null {
	try {
		return new URL(url).hostname.replace(/^www\./, '') || null;
	} catch {
		return null;
	}
}

/* ---------- Sprache ---------- */

/** „499 Euro“, „9,99 Euro“, „1.320 Euro“ */
export function spokenEuro(cents: number): string {
	const whole = cents % 100 === 0;
	return `${(cents / 100).toLocaleString('de-DE', {
		minimumFractionDigits: whole ? 0 : 2,
		maximumFractionDigits: 2
	})} Euro`;
}

export type SpokenAcquisition = {
	name: string;
	runningMonthlyCents: number;
	savings: readonly Pick<SavingLine, 'monthlyCents'>[];
	parts: readonly {
		name: string;
		quantity: number;
		models: readonly (ModelLike & { name: string; shop: string | null })[];
	}[];
};

/** Antwort am Tablet: bester Preis (oder Paketsumme) und grobe Amortisation */
export function acquisitionAnswer(a: SpokenAcquisition): string {
	const total = bundleTotal(a.parts);
	let text: string;
	if (a.parts.length === 1) {
		const best = bestModel(a.parts[0].models);
		if (!best || best.priceCents === null) return `Für ${a.name} gibt es noch keinen Preis.`;
		const others = a.parts[0].models.filter((m) => m.priceCents !== null).length - 1;
		const how = best.chosen ? 'gewählt ' : others > 0 ? 'am günstigsten ' : '';
		text = `${a.name}: ${how}${best.name} für ${spokenEuro(best.priceCents)}${best.shop ? ` bei ${best.shop}` : ''}.`;
	} else {
		if (!total.cents) return `Für ${a.name} gibt es noch keine Preise.`;
		const missing = a.parts.filter((p) => bestModel(p.models) === null).map((p) => p.name);
		text = `${a.name} kostet zusammen ${total.complete ? '' : 'mindestens '}${spokenEuro(total.cents)}${missing.length ? ` – für ${missing.join(' und ')} fehlt noch ein Preis` : ''}.`;
	}
	const months = amortization(total.cents, savingsTotal(a.savings), a.runningMonthlyCents).months;
	return months ? `${text} Das rechnet sich ${monthsText(months)}.` : text;
}

/** Überblick über alle offenen Anschaffungen */
export function acquisitionsOverview(list: readonly SpokenAcquisition[]): string {
	if (!list.length) return 'Es ist gerade keine Anschaffung geplant.';
	const parts = list.map((a) => {
		const t = bundleTotal(a.parts);
		return t.cents
			? `${a.name} ${t.complete ? '' : 'ab '}${spokenEuro(t.cents)}`
			: `${a.name} noch ohne Preis`;
	});
	return `Geplant: ${parts.join(', ')}.`;
}
