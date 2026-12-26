/**
 * Mengen auf Einkaufsliste und Packung erkennen – für Preise und den Vergleich von Angeboten.
 * Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { parseQuantity } from '#lib/recipes/quantity.js';

/**
 * Menge auf der Liste oder auf der Packung:
 * - mass/volume: Gramm bzw. Milliliter („500g“, „1,5 l“, „3 x 200 g“ = 600 g)
 * - count: Stück („6“, „10 Stück“)
 * - packs: ganze Packungen („2 Packungen“, „1 Bund“, „6 Flaschen“); `crate`: Kisten
 */
export type Amount =
	| { kind: 'mass' | 'volume' | 'count'; value: number }
	| { kind: 'packs'; value: number; crate?: boolean };

const METRIC: Record<string, { kind: 'mass' | 'volume'; factor: number }> = {
	g: { kind: 'mass', factor: 1 },
	kg: { kind: 'mass', factor: 1000 },
	ml: { kind: 'volume', factor: 1 },
	l: { kind: 'volume', factor: 1000 }
};

/** Einheiten, die ganze Packungen meinen (wie groß, sagt die Packung bzw. der typische Preis) */
const PACK_UNITS =
	/^(pck\.?|pack|packung(en)?|päckchen|dosen?|flaschen?|fl\.?|becher|netze?|bund|glas|gläser|beutel|tüten?|schalen?|tafeln?|rollen?|kartons?|sixpacks?)$/;
const CRATE_UNITS = /^(kisten?|kasten|kästen)$/;

function number(text: string): number {
	return Number(text.replace(',', '.'));
}

export function amount(text: string | null): Amount | null {
	if (!text) return null;
	// „500g“ → „500 g“, „2x500g“ → „2 x 500 g“
	const t = text
		.trim()
		.toLowerCase()
		.replace(/(\d)([a-zäöü×])/g, '$1 $2');
	// Mehrfachpackung: „3 x 200 g“, „6 × 1,5 l“, „2 x 10 Stück“
	const multi = /^(\d+(?:[.,]\d+)?)\s*[x×*]\s*(.+)$/.exec(t);
	if (multi) {
		const n = number(multi[1]);
		const inner = amount(multi[2]);
		if (inner && n > 0) return { ...inner, value: inner.value * n };
	}
	const q = parseQuantity(t);
	if (!q || !(q.amount > 0)) return null;
	const unit = q.unit?.toLowerCase() ?? null;
	const metric = unit ? METRIC[unit] : undefined;
	if (metric) return { kind: metric.kind, value: q.amount * metric.factor };
	if (unit && CRATE_UNITS.test(unit)) return { kind: 'packs', value: q.amount, crate: true };
	if (unit && PACK_UNITS.test(unit)) return { kind: 'packs', value: q.amount };
	// Stück und alles andere: zählbar
	return { kind: 'count', value: q.amount };
}
