/**
 * KI-Recherche zu Verträgen: Die KI sucht im Netz den aktuellen Listenpreis eines Abos oder
 * Tarifs (Streaming, Handy, Strom …). FamHub zeigt den Unterschied zum gezahlten Beitrag und
 * übernimmt ihn nur auf Knopfdruck – alte Verträge laufen oft noch zum alten Preis.
 */
import { CONTRACT_KINDS, PAY_EVERY } from './contracts.js';
import { toCents } from './acquisitions.js';

/** Diese Arten prüft FamHub von selbst (Versicherungen und Vereine haben selten Listenpreise) */
export const AUTO_RESEARCH_KINDS: readonly string[] = ['subscription', 'phone', 'energy'];
/** Von selbst höchstens alle so viele Tage je Vertrag */
export const RESEARCH_EVERY_DAYS = 30;
/** So viele Verträge je Recherche (eine Anfrage an die KI) */
export const RESEARCH_BATCH = 8;

export type ResearchContract = {
	id: string;
	name: string;
	kind: string;
	amountCents: number;
	everyMonths: number;
	note: string | null;
};

export const CONTRACT_RESEARCH_SYSTEM = `Du recherchierst für eine Familie in Deutschland die aktuellen Preise ihrer Verträge und Abos. Suche für jeden Vertrag im Netz den aktuellen regulären Preis (Listenpreis des Anbieters, inkl. Mehrwertsteuer) für genau diesen Tarif und diese Abbuchung. Nenne in note kurz Wichtiges (z. B. „Preiserhöhung ab März“, „Tarif gibt es nicht mehr, Nachfolger kostet …“, „günstiger im Jahresabo: …“). Findest du nichts Verlässliches, setze euro auf null. Antworte am Ende NUR mit JSON in der Form {"results":[{"id":"…","euro":12.99,"note":"…","url":"https://…"}]}.`;

const everyLabel = (months: number) =>
	PAY_EVERY.find((p) => p.months === months)?.label ?? `alle ${months} Monate`;
const kindLabel = (kind: string) =>
	CONTRACT_KINDS.find((k) => k.value === kind)?.label ?? 'Sonstiges';

export function researchPrompt(list: readonly ResearchContract[]): string {
	return [
		'Verträge (id · Art · Name · gezahlt je Abbuchung · Abbuchung · Notiz):',
		...list.map(
			(c) =>
				`- ${c.id} · ${kindLabel(c.kind)} · ${c.name} · ${(c.amountCents / 100).toFixed(2)} € · ${everyLabel(c.everyMonths)}${c.note ? ` · ${c.note}` : ''}`
		)
	].join('\n');
}

export type ResearchResult = {
	id: string;
	cents: number | null;
	note: string | null;
	url: string | null;
};

/** JSON am Ende der freien Antwort finden und streng prüfen; nur bekannte Verträge */
export function parseResearch(text: string, ids: readonly string[]): ResearchResult[] {
	const start = text.indexOf('{');
	const end = text.lastIndexOf('}');
	if (start < 0 || end <= start) return [];
	let data: unknown;
	try {
		data = JSON.parse(text.slice(start, end + 1));
	} catch {
		return [];
	}
	const results = (data as { results?: unknown }).results;
	if (!Array.isArray(results)) return [];
	const out: ResearchResult[] = [];
	for (const r of results as unknown[]) {
		if (!r || typeof r !== 'object') continue;
		const o = r as Record<string, unknown>;
		const id = typeof o.id === 'string' ? o.id : '';
		if (!ids.includes(id) || out.some((x) => x.id === id)) continue;
		const cents = toCents(o.euro);
		const note = typeof o.note === 'string' && o.note.trim() ? o.note.trim().slice(0, 300) : null;
		const url =
			typeof o.url === 'string' && /^https:\/\/\S+$/.test(o.url) ? o.url.slice(0, 500) : null;
		if (cents === null && !note) continue;
		out.push({ id, cents, note, url });
	}
	return out;
}

/** Gezahlt im Vergleich zum recherchierten Preis */
export function researchDiff(
	paidCents: number,
	researchCents: number | null
): 'higher' | 'lower' | 'same' | null {
	if (researchCents === null) return null;
	if (researchCents > paidCents) return 'higher';
	if (researchCents < paidCents) return 'lower';
	return 'same';
}

/** Ist die letzte Recherche alt genug für eine neue (von selbst)? */
export function researchDue(
	c: { kind: string; cancelledAt: Date | null; researchedAt: Date | null },
	now: Date
): boolean {
	if (c.cancelledAt || !AUTO_RESEARCH_KINDS.includes(c.kind)) return false;
	return (
		c.researchedAt === null ||
		now.getTime() - c.researchedAt.getTime() >= RESEARCH_EVERY_DAYS * 24 * 60 * 60 * 1000
	);
}
