/**
 * Kleine IndexedDB-Hülle, die Service Worker und Seite gemeinsam nutzen:
 * die Offline-Warteschlange und ein paar Werte (z. B. der Zähler fürs App-Badge).
 */
import type { OutboxEntry } from './outbox.js';

const DB_NAME = 'famhub';
const VERSION = 1;

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains('outbox')) {
				db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
			}
			if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('IndexedDB nicht verfügbar'));
	});
}

async function run<T>(
	store: 'outbox' | 'meta',
	mode: IDBTransactionMode,
	fn: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = db.transaction(store, mode);
			const req = fn(tx.objectStore(store));
			tx.oncomplete = () => resolve(req.result);
			tx.onerror = () => reject(tx.error ?? new Error('IndexedDB-Fehler'));
			tx.onabort = () => reject(tx.error ?? new Error('IndexedDB abgebrochen'));
		});
	} finally {
		db.close();
	}
}

export const outbox = {
	all: () =>
		run<OutboxEntry[]>('outbox', 'readonly', (s) => s.getAll() as IDBRequest<OutboxEntry[]>),
	count: () => run<number>('outbox', 'readonly', (s) => s.count()),
	add: (entry: Omit<OutboxEntry, 'id'>) =>
		run<IDBValidKey>('outbox', 'readwrite', (s) => s.add(entry)),
	put: (entry: OutboxEntry) => run<IDBValidKey>('outbox', 'readwrite', (s) => s.put(entry)),
	delete: (id: number) => run<undefined>('outbox', 'readwrite', (s) => s.delete(id)),
	clear: () => run<undefined>('outbox', 'readwrite', (s) => s.clear())
};

export const meta = {
	get: <T>(key: string) =>
		run<T | undefined>('meta', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>),
	set: (key: string, value: unknown) =>
		run<IDBValidKey>('meta', 'readwrite', (s) => s.put(value, key))
};
