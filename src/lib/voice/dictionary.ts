/**
 * Familien-Wörterbuch (P14): Dialekt, Kosenamen und Familienwörter („Brötle“ → „Brötchen“,
 * „Mimi“ → „Lina“). Wird vor dem Verstehen auf den gehörten Satz angewendet. Neue Einträge
 * schlägt FamHub aus Korrekturen vor: erst nicht verstanden, gleich danach anders gesagt.
 */

export type DictEntry = { heard: string; means: string };

export const MAX_DICT_ENTRY = 40;

function escape(s: string) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Ein Eintrag als Muster: ganze Wörter, Groß-/Kleinschreibung egal, Leerzeichen flexibel */
function pattern(heard: string) {
	const words = heard.trim().split(/\s+/).map(escape).join('\\s+');
	return new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, 'giu');
}

export function cleanEntry(heard: string, means: string): DictEntry | null {
	const h = heard.replace(/\s+/g, ' ').trim().slice(0, MAX_DICT_ENTRY);
	const m = means.replace(/\s+/g, ' ').trim().slice(0, MAX_DICT_ENTRY);
	if (!h || !m || h.toLowerCase() === m.toLowerCase()) return null;
	if (!/[\p{L}\p{N}]/u.test(h)) return null;
	return { heard: h, means: m };
}

/** Wendet das Wörterbuch an; längere Einträge zuerst („Mama Schatz“ vor „Schatz“) */
export function applyDictionary(text: string, entries: DictEntry[]): string {
	let out = text;
	for (const e of [...entries].sort((a, b) => b.heard.length - a.heard.length)) {
		out = out.replace(pattern(e.heard), e.means);
	}
	return out;
}

function words(text: string): string[] {
	return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(Boolean);
}

/**
 * Aus „nicht verstanden“ und dem gleich danach verstandenen Satz ein Wortpaar machen – nur wenn
 * sich genau ein Wort unterscheidet und der Rest gleich ist.
 */
export function correctionPair(missed: string, understood: string): DictEntry | null {
	const a = words(missed);
	const b = words(understood);
	if (a.length === 0 || a.length !== b.length) return null;
	const diff = a.map((w, i) => [w, b[i]] as const).filter(([x, y]) => x !== y);
	if (diff.length !== 1) return null;
	const [heard, means] = diff[0];
	if (heard.length < 2 || means.length < 2) return null;
	return cleanEntry(heard, means);
}
