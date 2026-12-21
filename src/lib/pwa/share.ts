/**
 * Was andere Apps über „Teilen“ an FamHub schicken (Web Share Target),
 * aufbereitet für Einkaufsliste und Pinnwand.
 */
import { POST_MAX_LENGTH } from '#lib/notes.js';
import { itemKey } from '#lib/shopping/parse.js';

export type Shared = { title: string; text: string; url: string };

/** Höchstens so viele Artikel werden aus einem geteilten Text vorgeschlagen. */
export const MAX_SHARED_ITEMS = 30;
const MAX_ITEM_LENGTH = 80;

export function readShared(params: URLSearchParams): Shared {
	const get = (key: string) => (params.get(key) ?? '').trim().slice(0, 5000);
	return { title: get('title'), text: get('text'), url: get('url') };
}

/**
 * Ein Text für die Pinnwand: Titel, Text und Link, ohne Doppelungen
 * (viele Apps schicken den Link zusätzlich im Text mit).
 */
export function sharedNote({ title, text, url }: Shared): string {
	const parts: string[] = [];
	if (title && !text.includes(title)) parts.push(title);
	if (text) parts.push(text);
	if (url && !text.includes(url)) parts.push(url);
	return parts.join('\n').slice(0, POST_MAX_LENGTH);
}

const BULLET = /^\s*(?:[-*•·–—▪►✓✔☐☑]|\[[ xX]?\]|\d+[.)])\s*/;
const URL_LIKE = /^(https?:\/\/|www\.)\S+$/i;

/**
 * Artikel aus einem geteilten Text, z. B. einer Einkaufsliste aus dem Messenger:
 * eine Zeile je Artikel; steht alles in einer Zeile, trennen Komma oder Semikolon.
 */
export function shoppingCandidates(text: string): string[] {
	const lines = text.split(/\r?\n/).filter((l) => l.trim());
	const pieces = lines.length > 1 ? lines : (lines[0] ?? '').split(/[,;]/);
	const seen = new Set<string>();
	const result: string[] = [];
	for (const piece of pieces) {
		const item = piece.replace(BULLET, '').replace(/\s+/g, ' ').trim();
		if (!item || item.length > MAX_ITEM_LENGTH || URL_LIKE.test(item)) continue;
		const key = itemKey(item);
		if (seen.has(key)) continue;
		seen.add(key);
		result.push(item);
		if (result.length >= MAX_SHARED_ITEMS) break;
	}
	return result;
}

/** Die offene Einkaufsliste als Text zum Weiterschicken (z. B. an den Messenger). */
export function shoppingListText(
	listName: string,
	items: readonly { name: string; quantity: string | null; checked: boolean }[]
): string {
	const open = items.filter((i) => !i.checked);
	if (open.length === 0) return `🛒 ${listName}: alles erledigt!`;
	const lines = open.map((i) => `• ${i.name}${i.quantity ? ` (${i.quantity})` : ''}`);
	return [`🛒 ${listName}`, ...lines].join('\n');
}
