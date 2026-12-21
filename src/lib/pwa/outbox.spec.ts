import { describe, expect, it } from 'vitest';
import {
	MAX_ATTEMPTS,
	PENDING_PREFIX,
	QUEUED_RESPONSE,
	applyPending,
	replayOutcome,
	type OutboxEntry,
	type ShopItem
} from './outbox';
import type { OutboxAction } from './routes';

const LIST = 'list-1';
let nextId = 1;

function entry(
	action: OutboxAction,
	fields: Record<string, string>,
	createdAt = 1000
): OutboxEntry {
	return {
		id: nextId++,
		url: `https://x/app/shopping?/${action}`,
		action,
		fields: Object.entries(fields),
		createdAt,
		attempts: 0
	};
}

function item(id: string, name: string, extra: Partial<ShopItem> = {}): ShopItem {
	return {
		id,
		name,
		quantity: null,
		category: 'sonstiges',
		checked: false,
		checkedAt: null,
		...extra
	};
}

const milk = item('m', 'Milch', { category: 'kuehlregal' });
const bread = item('b', 'Brot', { checked: true, checkedAt: new Date(5) });

describe('applyPending', () => {
	it('ohne Warteschlange bleibt alles, wie es ist (als Kopie)', () => {
		const items = [milk, bread];
		const shown = applyPending(items, [], LIST);
		expect(shown).toEqual(items);
		expect(shown[0]).not.toBe(milk);
	});

	it('neue Artikel erscheinen mit Menge, Kategorie und Kennzeichen', () => {
		const e = entry('add', { listId: LIST, item: '  2 l Vollmilch ' });
		const [added] = applyPending([], [e], LIST);
		expect(added).toEqual({
			id: `${PENDING_PREFIX}${e.id}`,
			name: 'Vollmilch',
			quantity: '2 l',
			category: 'kuehlregal',
			checked: false,
			checkedAt: null,
			pending: true
		});
	});

	it('unbekannte Artikel landen bei „Sonstiges“, leere Eingaben werden ignoriert', () => {
		const shown = applyPending(
			[],
			[
				entry('add', { listId: LIST, item: 'Zauberwürfel' }),
				entry('add', { listId: LIST, item: '  ' })
			],
			LIST
		);
		expect(shown.map((i) => [i.name, i.category])).toEqual([['Zauberwürfel', 'sonstiges']]);
	});

	it('steht der Artikel schon offen drauf, kommt er nicht doppelt', () => {
		const shown = applyPending([milk], [entry('add', { listId: LIST, item: 'milch' })], LIST);
		expect(shown).toHaveLength(1);
		expect(shown[0].pending).toBeUndefined();
	});

	it('ein abgehakter Artikel gleichen Namens zählt nicht als offen', () => {
		const shown = applyPending([bread], [entry('add', { listId: LIST, item: 'Brot' })], LIST);
		expect(shown).toHaveLength(2);
	});

	it('Änderungen für andere Listen bleiben dort', () => {
		const shown = applyPending(
			[bread],
			[entry('add', { listId: 'other', item: 'Käse' }), entry('clearChecked', { listId: 'other' })],
			LIST
		);
		expect(shown).toEqual([bread]);
	});

	it('abhaken und wieder auf die Liste', () => {
		const shown = applyPending(
			[milk, bread],
			[
				entry('toggle', { id: 'm', checked: 'true' }, 4242),
				entry('toggle', { id: 'b', checked: 'false' })
			],
			LIST
		);
		expect(shown[0]).toMatchObject({ checked: true, checkedAt: new Date(4242), pending: true });
		expect(shown[1]).toMatchObject({ checked: false, checkedAt: null, pending: true });
	});

	it('bearbeiten übernimmt Name, Menge und Kategorie; Leeres lässt den Namen stehen', () => {
		const [edited] = applyPending(
			[milk],
			[entry('update', { id: 'm', name: ' Hafermilch ', quantity: ' 2 ', category: 'getraenke' })],
			LIST
		);
		expect(edited).toMatchObject({
			name: 'Hafermilch',
			quantity: '2',
			category: 'getraenke',
			pending: true
		});
		const [kept] = applyPending(
			[{ ...milk, quantity: '1 l' }],
			[entry('update', { id: 'm', name: ' ', quantity: '', category: '' })],
			LIST
		);
		expect(kept).toMatchObject({ name: 'Milch', quantity: null, category: 'kuehlregal' });
	});

	it('löschen und „Erledigte entfernen“', () => {
		expect(applyPending([milk, bread], [entry('remove', { id: 'm' })], LIST)).toEqual([bread]);
		expect(applyPending([milk, bread], [entry('clearChecked', { listId: LIST })], LIST)).toEqual([
			milk
		]);
	});

	it('Reihenfolge wie abgeschickt, auch wenn die Einträge durcheinander kommen', () => {
		const first = entry('toggle', { id: 'm', checked: 'true' });
		const second = entry('clearChecked', { listId: LIST });
		expect(applyPending([milk], [second, first], LIST)).toEqual([]);
		expect(applyPending([milk], [first, second], LIST)).toEqual([]);
	});

	it('Änderungen an unbekannten Artikeln tun nichts', () => {
		const shown = applyPending(
			[milk],
			[entry('toggle', { id: 'x', checked: 'true' }), entry('remove', { id: 'x' })],
			LIST
		);
		expect(shown).toEqual([milk]);
	});
});

describe('replayOutcome', () => {
	it('geklappt', () => {
		expect(replayOutcome({ status: 200, type: 'success' }, 0)).toBe('done');
		expect(replayOutcome({ status: 204, type: 'success' }, 3)).toBe('done');
	});

	it('kein Netz oder abgemeldet: später nochmal', () => {
		expect(replayOutcome(null, 99)).toBe('retry');
		expect(replayOutcome({ status: 200, type: 'redirect' }, 0)).toBe('retry');
		expect(replayOutcome({ status: 401 }, 0)).toBe('retry');
	});

	it('Änderung passt nicht mehr: verwerfen', () => {
		expect(replayOutcome({ status: 400, type: 'failure' }, 0)).toBe('drop');
		expect(replayOutcome({ status: 200, type: 'failure' }, 0)).toBe('drop');
		expect(replayOutcome({ status: 403 }, 0)).toBe('drop');
		expect(replayOutcome({ status: 404, type: 'error' }, 0)).toBe('drop');
		expect(replayOutcome({ status: 499 }, 0)).toBe('drop');
	});

	it('Serverfehler: einige Male wiederholen, dann aufgeben', () => {
		expect(replayOutcome({ status: 500, type: 'error' }, 0)).toBe('retry');
		expect(replayOutcome({ status: 502 }, MAX_ATTEMPTS - 2)).toBe('retry');
		expect(replayOutcome({ status: 500, type: 'error' }, MAX_ATTEMPTS - 1)).toBe('drop');
		expect(replayOutcome({ status: 200, type: 'error' }, 0)).toBe('retry');
		expect(replayOutcome({ status: 400, type: 'success' }, 0)).toBe('drop');
	});
});

describe('QUEUED_RESPONSE', () => {
	it('sieht für SvelteKit wie eine erfolgreiche Action mit `queued` aus', async () => {
		const { parse } = await import('devalue');
		const body = JSON.parse(QUEUED_RESPONSE) as { type: string; status: number; data: string };
		expect(body.type).toBe('success');
		expect(body.status).toBe(200);
		expect(parse(body.data)).toEqual({ queued: true });
	});
});
