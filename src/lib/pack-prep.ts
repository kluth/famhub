/**
 * Mitbringsel mit Vorlauf (P21c): Manches muss erst besorgt oder am Vortag gebacken werden.
 * „Kuchen fürs Sommerfest“ → am Vorabend erinnern; „Kostüm“ → gleich auf die Einkaufsliste.
 */
import { fold } from '#lib/voice/text.js';

export type PackPrep = 'buy' | 'bake';

const BAKE =
	/kuchen|muffin|waffel|plaetzchen|kekse|brownie|pizza|salat|fingerfood|buffet|gebaeck|backen|selbstgemacht/;
const BUY =
	/kaufen|besorgen|kostuem|verkleidung|luftballon|geschenk|schuhkarton|bastelmaterial|wasserfarbe|tuschkasten|knete|klebestift|heft|ordner|mappe|turnschuhe|hausschuhe|gummistiefel|blumen|deko|teelicht|laterne/;
/** Was es meist schon zu Hause gibt – nie besorgen */
const HOME =
	/rucksack|regenjacke|trinkflasche|brotdose|jacke|muetze|handschuhe|badesachen|sportzeug|turnbeutel/;

export function packPrep(item: string): PackPrep | null {
	const t = item.toLowerCase().split(/\s+/).map(fold).join(' ');
	if (BAKE.test(t)) return 'bake';
	if (HOME.test(t)) return null;
	if (BUY.test(t)) return 'buy';
	return null;
}

/** „🛒 besorgen“, „🧁 am Vortag backen“ */
export const PACK_PREP_LABELS: Record<PackPrep, string> = {
	buy: '🛒 vorher besorgen – steht auf der Einkaufsliste',
	bake: '🧁 am Vortag backen oder vorbereiten'
};

/** Hinweis am Vorabend */
export function prepNotice(items: { item: string; child: string | null }[]): {
	title: string;
	body: string;
} {
	const list = items.map((i) => (i.child ? `${i.item} (${i.child})` : i.item));
	return {
		title: list.length === 1 ? `Heute Abend vorbereiten: ${list[0]}` : 'Heute Abend vorbereiten',
		body:
			list.length === 1
				? 'Wird morgen mitgenommen – also heute backen oder fertig machen.'
				: `Morgen kommt mit: ${list.join(', ')}.`
	};
}
