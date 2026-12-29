/**
 * Warteschlange für Änderungen an der Einkaufsliste, die offline gemacht
 * werden (im Laden ohne Empfang). Der Service Worker legt sie ab und
 * schickt sie nach, die Seite zeigt sie bis dahin schon an.
 */
import { DEFAULT_CATEGORY } from '#lib/shopping/categories.js';
import { guessCategoryFromDictionary } from '#lib/shopping/dictionary.js';
import { itemKey, parseItemInput } from '#lib/shopping/parse.js';
import type { OutboxAction } from './routes.js';

export type OutboxEntry = {
	id: number;
	url: string;
	action: OutboxAction;
	fields: [string, string][];
	createdAt: number;
	attempts: number;
};

/** Nach so vielen vergeblichen Versuchen (Serverfehler) wird ein Eintrag verworfen. */
export const MAX_ATTEMPTS = 5;

/**
 * Antwort, die der Service Worker statt der Server-Antwort liefert, wenn er
 * eine Änderung puffert. Format wie bei SvelteKit-Actions (`data` per devalue).
 */
export const QUEUED_RESPONSE = JSON.stringify({
	type: 'success',
	status: 200,
	data: JSON.stringify([{ queued: 1 }, true])
});

export type ShopItem = {
	id: string;
	name: string;
	quantity: string | null;
	category: string;
	checked: boolean;
	checkedAt: Date | null;
	/** Aus den Angeboten übernommen: Markt, Preis in Cent, letzter Tag */
	offerStore?: string | null;
	offerPriceCents?: number | null;
	offerValidTo?: string | null;
	/** Geheim vor diesen Personen */
	hiddenFrom?: string[];
	/** Von einem Kind gewünscht (Name) */
	wishBy?: string | null;
	/** Noch nicht beim Server angekommen */
	pending?: boolean;
};

export const PENDING_PREFIX = 'pending-';

function field(entry: OutboxEntry, name: string): string {
	return entry.fields.find(([k]) => k === name)?.[1] ?? '';
}

/**
 * Wendet die gepufferten Änderungen auf die Artikel vom Server an.
 * Reihenfolge wie abgeschickt; Unbekanntes wird ignoriert.
 */
export function applyPending<T extends ShopItem>(
	items: readonly T[],
	entries: readonly OutboxEntry[],
	listId: string
): ShopItem[] {
	let result: ShopItem[] = items.map((i) => ({ ...i }));
	const touch = (id: string, patch: Partial<ShopItem>) => {
		result = result.map((i) => (i.id === id ? { ...i, ...patch, pending: true } : i));
	};

	for (const entry of [...entries].sort((a, b) => a.id - b.id)) {
		// Hinzufügen und „Erledigte entfernen“ nennen ihre Liste; alles andere
		// geht über die Artikel-ID und trifft nur Artikel, die hier stehen.
		const list = field(entry, 'listId');
		if (list && list !== listId) continue;
		switch (entry.action) {
			case 'add': {
				const input = field(entry, 'item').trim();
				if (!input) break;
				const { name, quantity } = parseItemInput(input);
				const key = itemKey(name);
				if (result.some((i) => !i.checked && itemKey(i.name) === key)) break;
				result.push({
					id: `${PENDING_PREFIX}${entry.id}`,
					name,
					quantity,
					category: guessCategoryFromDictionary(name) ?? DEFAULT_CATEGORY,
					checked: false,
					checkedAt: null,
					pending: true
				});
				break;
			}
			case 'toggle': {
				const checked = field(entry, 'checked') === 'true';
				touch(field(entry, 'id'), {
					checked,
					checkedAt: checked ? new Date(entry.createdAt) : null
				});
				break;
			}
			case 'update': {
				const name = field(entry, 'name').trim();
				const category = field(entry, 'category');
				touch(field(entry, 'id'), {
					...(name ? { name } : {}),
					quantity: field(entry, 'quantity').trim() || null,
					...(category ? { category } : {})
				});
				break;
			}
			case 'remove':
				result = result.filter((i) => i.id !== field(entry, 'id'));
				break;
			case 'clearChecked':
				result = result.filter((i) => !i.checked);
				break;
		}
	}
	return result;
}

/** Was mit einem Eintrag nach dem Nachsenden passiert. */
export type ReplayOutcome = 'done' | 'retry' | 'drop';

/**
 * Bewertet die Antwort des Servers auf eine nachgesendete Änderung.
 * `null` heißt: keine Verbindung.
 */
export function replayOutcome(
	response: { status: number; type?: string } | null,
	attempts: number
): ReplayOutcome {
	if (!response) return 'retry';
	// Abgemeldet: liegen lassen, bis wieder jemand angemeldet ist
	if (response.type === 'redirect' || response.status === 401) return 'retry';
	// Die Änderung passt nicht mehr (Artikel gelöscht o. Ä.): verwerfen
	if (response.type === 'failure' || (response.status >= 400 && response.status < 500)) {
		return 'drop';
	}
	if (response.type === 'success' && response.status < 400) return 'done';
	return attempts + 1 >= MAX_ATTEMPTS ? 'drop' : 'retry';
}
