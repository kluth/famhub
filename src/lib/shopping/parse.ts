/** Normalisierter Schlüssel für den Artikelkatalog („  Bio-Milch “ → „bio-milch“). */
export function itemKey(name: string): string {
	return name.trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ');
}

const UNIT =
	'(?:x|stk\\.?|stück|g|gr|kg|l|ltr|liter|ml|pck\\.?|packung(?:en)?|pkg|dose[n]?|flasche[n]?|glas|gläser|becher|bund|beutel|netz|kiste[n]?|tüte[n]?|rolle[n]?|tube[n]?|scheibe[n]?)';
const LEADING = new RegExp(`^(\\d+(?:[.,]\\d+)?\\s*${UNIT}?\\.?)\\s+(.+)$`, 'i');
const TRAILING = new RegExp(`^(.+?)\\s+(\\d+(?:[.,]\\d+)?\\s*${UNIT}?\\.?)$`, 'i');
const LEADING_WORD = /^(ein(?:e|en)?|zwei|drei|vier|fünf|sechs|paar|halbe[sr]?)\s+(.+)$/i;

/**
 * Trennt eine Eingabe in Menge und Artikel:
 * „2 l Milch“ → { quantity: '2 l', name: 'Milch' }, „Eier 10“ → { quantity: '10', name: 'Eier' }
 */
export function parseItemInput(input: string): { name: string; quantity: string | null } {
	const text = input.trim().replace(/\s+/g, ' ');
	let m = LEADING.exec(text);
	if (m) return { quantity: m[1].trim(), name: capitalize(m[2]) };
	m = TRAILING.exec(text);
	if (m) return { quantity: m[2].trim(), name: capitalize(m[1]) };
	m = LEADING_WORD.exec(text);
	if (m && !/^ein(e|en)?$/i.test(m[1])) return { quantity: m[1], name: capitalize(m[2]) };
	return { name: capitalize(text), quantity: null };
}

function capitalize(s: string) {
	return s.charAt(0).toLocaleUpperCase('de-DE') + s.slice(1);
}
