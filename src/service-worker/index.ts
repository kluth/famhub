/**
 * Service Worker von FamHub.
 *
 * - App-Dateien werden vorab geladen: schneller Start, auch auf dem Tablet.
 * - Seiten kommen immer frisch vom Server. Nur wenn er nicht erreichbar ist
 *   (kein Empfang, Server startet gerade neu), zeigt die App den zuletzt
 *   geladenen Stand.
 * - Änderungen an der Einkaufsliste werden offline gepuffert und nachgereicht.
 * - Push-Benachrichtigungen mit App-Badge und Aktions-Knöpfen.
 * - Beim Abmelden werden Seiten-Cache und Warteschlange verworfen.
 */
import { version } from '$app/env';
import { assets } from '$app/manifest';
import { self } from '$app/service-worker';
import { meta, outbox } from '#lib/pwa/idb.js';
import { QUEUED_RESPONSE, replayOutcome, type OutboxEntry } from '#lib/pwa/outbox.js';
import {
	freshEnough,
	precacheList,
	purgesCache,
	queueableAction,
	strategyFor,
	type Strategy
} from '#lib/pwa/routes.js';

const ASSETS = `famhub-assets-${version}`;
const PAGES = 'famhub-pages';
const MODEL = 'famhub-model';
const OFFLINE_PAGE = '/offline.html';
/** So lange wird aufs Netz gewartet, bevor der gespeicherte Stand kommt. */
const NETWORK_TIMEOUT_MS = 4000;
const SYNC_TAG = 'famhub-outbox';
/** Vom Handy geteilte Bilder, bis die Foto-Seite sie hochlädt (siehe photos-client.ts) */
const SHARE_INBOX = 'famhub-share-inbox';
/** Ziel von „Teilen → FamHub“ (share_target.action im Manifest) */
const SHARE_TARGET = '/app/share/receive';

/** Pfade im Manifest sind relativ zur Basis – hier als absolute Pfade. */
const absolute = (entries: { path: string }[]) =>
	entries.map((e) => `/${e.path.replace(/^\//, '')}`);
const precache = precacheList(absolute(assets));
const assetSet = new Set(precache);

type NoticeAction = {
	action: string;
	title: string;
	/** Form-Action, die beim Antippen ausgeführt wird, z. B. `/app/chores/rewards?/fulfill` */
	post: string;
	fields: Record<string, string>;
};
type PushData = {
	title?: string;
	body?: string;
	url?: string;
	tag?: string;
	kind?: string;
	actions?: NoticeAction[];
	silent?: boolean;
};

// ---------------------------------------------------------------- Lebenszyklus

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(ASSETS);
			await cache.addAll(precache);
			await self.skipWaiting();
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key.startsWith('famhub-assets-') && key !== ASSETS) await caches.delete(key);
			}
			await self.clients.claim();
		})()
	);
});

// ---------------------------------------------------------------- Anfragen

self.addEventListener('fetch', (event) => {
	const request = event.request;
	const url = new URL(request.url);

	// „Teilen → FamHub“ (share_target im Manifest)
	if (
		request.method === 'POST' &&
		url.origin === self.location.origin &&
		url.pathname === SHARE_TARGET
	) {
		event.respondWith(receiveShare(request));
		return;
	}
	const strategy: Strategy = strategyFor(
		{ method: request.method, url, mode: request.mode },
		self.location.origin,
		assetSet
	);

	if (request.mode === 'navigate' && purgesCache(url)) event.waitUntil(purge());

	switch (strategy) {
		case 'asset':
			event.respondWith(fromCacheFirst(ASSETS, request));
			break;
		case 'model':
			event.respondWith(fromCacheFirst(MODEL, request));
			break;
		case 'page':
			event.respondWith(networkFirst(event, request));
			break;
		case 'outbox':
			event.respondWith(sendOrQueue(request));
			break;
		case 'network':
			break;
	}
});

/**
 * Geteilte Inhalte: Bilder kommen in einen Zwischenspeicher, die Foto-Seite lädt sie
 * verkleinert hoch. Text und Links gehen wie bisher an /app/share.
 */
async function receiveShare(request: Request): Promise<Response> {
	const go = (path: string) => Response.redirect(new URL(path, self.location.origin).href, 303);
	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return go('/app/share');
	}
	const files = form
		.getAll('photos')
		.filter((f): f is File => f instanceof File && f.size > 0 && f.type.startsWith('image/'));
	if (files.length) {
		await caches.delete(SHARE_INBOX);
		const inbox = await caches.open(SHARE_INBOX);
		await Promise.all(
			files.slice(0, 100).map((file, i) =>
				inbox.put(
					`/__share-inbox/${i}`,
					new Response(file, {
						headers: {
							'content-type': file.type,
							'x-name': encodeURIComponent(file.name),
							'x-modified': String(file.lastModified)
						}
					})
				)
			)
		);
		return go('/app/photos?shared=1');
	}
	const params = new URLSearchParams();
	for (const key of ['title', 'text', 'url']) {
		const value = form.get(key);
		if (typeof value === 'string' && value) params.set(key, value);
	}
	return go(`/app/share?${params}`);
}

async function fromCacheFirst(cacheName: string, request: Request): Promise<Response> {
	const cache = await caches.open(cacheName);
	const cached = await cache.match(request);
	if (cached) return cached;
	const response = await fetch(request);
	if (response.ok && response.type === 'basic' && response.status === 200) {
		await cache.put(request, response.clone());
	}
	return response;
}

function cacheable(response: Response): boolean {
	return response.status === 200 && response.type === 'basic' && !response.redirected;
}

/** Gespeicherter Stand, sofern nicht älter als eine Woche. */
async function savedPage(cache: Cache, request: Request): Promise<Response | undefined> {
	const cached = await cache.match(request);
	if (!cached) return undefined;
	if (freshEnough(cached.headers.get('date'), Date.now())) return cached;
	await cache.delete(request);
	return undefined;
}

async function networkFirst(event: FetchEvent, request: Request): Promise<Response> {
	const cache = await caches.open(PAGES);
	const network = fetch(request).then(async (response) => {
		if (cacheable(response)) await cache.put(request, response.clone());
		return response;
	});
	// Läuft weiter, auch wenn schon der gespeicherte Stand ausgeliefert wurde
	event.waitUntil(network.then(() => undefined).catch(() => undefined));

	// Nur ganze Seitenaufrufe warten begrenzt (schlechter Empfang im Laden). Daten nach
	// einer Änderung müssen frisch sein, auch wenn der Server einmal länger braucht.
	const timeout = new Promise<'timeout'>((resolve) => {
		if (request.mode === 'navigate') setTimeout(() => resolve('timeout'), NETWORK_TIMEOUT_MS);
	});
	try {
		const first = await Promise.race([network, timeout]);
		if (first !== 'timeout') return first;
		const cached = await savedPage(cache, request);
		return cached ?? (await network);
	} catch {
		const cached = await savedPage(cache, request);
		if (cached) return cached;
		if (request.mode === 'navigate') {
			const offline = await caches.match(OFFLINE_PAGE);
			if (offline) return offline;
		}
		// Daten-Anfragen: Netzwerkfehler, dann lädt SvelteKit die Seite selbst
		return Response.error();
	}
}

/** Abgemeldet: nichts von der vorherigen Person offline zurücklassen. */
async function purge() {
	await caches.delete(PAGES);
	await caches.delete(SHARE_INBOX);
	await outbox.clear().catch(() => undefined);
	await setBadge(0);
}

// ---------------------------------------------------------------- Warteschlange

function queuedResponse(): Response {
	return new Response(QUEUED_RESPONSE, {
		headers: { 'content-type': 'application/json', 'x-famhub-queued': '1' }
	});
}

async function enqueue(request: Request) {
	const action = queueableAction(new URL(request.url), self.location.origin);
	if (!action) throw new Error('nicht pufferbar');
	const form = await request.formData();
	const fields: [string, string][] = [];
	form.forEach((value, key) => {
		if (typeof value === 'string') fields.push([key, value]);
	});
	await outbox.add({ url: request.url, action, fields, createdAt: Date.now(), attempts: 0 });
	try {
		const registration = self.registration as ServiceWorkerRegistration & {
			sync?: { register(tag: string): Promise<void> };
		};
		await registration.sync?.register(SYNC_TAG);
	} catch {
		// Background Sync gibt es nicht überall – dann sendet die Seite nach
	}
	await broadcast({ type: 'outbox-changed' });
}

async function sendOrQueue(request: Request): Promise<Response> {
	const copy = request.clone();
	// Liegt schon etwas in der Warteschlange, hinten anstellen: Reihenfolge bleibt
	if ((await outbox.count().catch(() => 0)) > 0) {
		await enqueue(copy);
		void flush();
		return queuedResponse();
	}
	try {
		return await fetch(request);
	} catch {
		await enqueue(copy);
		return queuedResponse();
	}
}

let flushing: Promise<number> | null = null;

/** Schickt die Warteschlange der Reihe nach ab. Gibt die Zahl der Übrigen zurück. */
function flush(): Promise<number> {
	flushing ??= (async () => {
		let sent = 0;
		try {
			for (const entry of await outbox.all()) {
				const outcome = await replay(entry);
				if (outcome === 'retry') break;
				await outbox.delete(entry.id);
				if (outcome === 'done') sent++;
			}
		} finally {
			flushing = null;
		}
		const left = await outbox.count();
		await broadcast({ type: 'outbox-flushed', sent, left });
		return left;
	})();
	return flushing;
}

async function replay(entry: OutboxEntry) {
	let response: { status: number; type?: string } | null;
	try {
		const res = await fetch(entry.url, {
			method: 'POST',
			credentials: 'same-origin',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				'x-sveltekit-action': 'true'
			},
			body: new URLSearchParams(entry.fields)
		});
		const body = (await res.json().catch(() => ({}))) as { type?: string };
		response = { status: res.status, type: body.type };
	} catch {
		response = null;
	}
	const outcome = replayOutcome(response, entry.attempts);
	if (outcome === 'retry' && response) await outbox.put({ ...entry, attempts: entry.attempts + 1 });
	return outcome;
}

type SyncEvent = ExtendableEvent & { tag: string };
self.addEventListener('sync', ((event: SyncEvent) => {
	if (event.tag !== SYNC_TAG) return;
	event.waitUntil(
		flush().then((left) => {
			// Noch etwas übrig: der Browser versucht es später erneut
			if (left > 0) throw new Error('Warteschlange noch nicht leer');
		})
	);
}) as EventListener);

// Regelmäßig im Hintergrund die gespeicherten Seiten auffrischen (installierte App)
self.addEventListener('periodicsync', ((event: SyncEvent) => {
	if (event.tag !== 'famhub-refresh') return;
	event.waitUntil(refreshPages());
}) as EventListener);

async function refreshPages() {
	const cache = await caches.open(PAGES);
	for (const request of await cache.keys()) {
		if (request.url.includes('__data.json')) continue;
		try {
			const response = await fetch(request.url, { credentials: 'same-origin' });
			if (cacheable(response)) await cache.put(request, response);
			else if (response.redirected) await cache.delete(request);
		} catch {
			return;
		}
	}
}

// ---------------------------------------------------------------- Nachrichten der Seite

self.addEventListener('message', (event) => {
	const data = event.data as { type?: string } | null;
	if (data?.type === 'flush') event.waitUntil(flush());
	else if (data?.type === 'badge-clear') event.waitUntil(setBadge(0));
	else if (data?.type === 'purge') event.waitUntil(purge());
});

async function broadcast(message: unknown) {
	for (const client of await self.clients.matchAll({ type: 'window' })) {
		client.postMessage(message);
	}
}

// ---------------------------------------------------------------- Push & Badge

async function setBadge(count: number) {
	await meta.set('badge', count).catch(() => undefined);
	const nav = self.navigator as Navigator & {
		setAppBadge?: (n?: number) => Promise<void>;
		clearAppBadge?: () => Promise<void>;
	};
	try {
		if (count > 0) await nav.setAppBadge?.(count);
		else await nav.clearAppBadge?.();
	} catch {
		// Badge wird nicht unterstützt
	}
}

self.addEventListener('push', (event) => {
	let data: PushData;
	try {
		data = (event.data?.json() ?? {}) as PushData;
	} catch {
		data = { body: event.data?.text() };
	}
	const actions = (data.actions ?? []).filter((a) => a.post.startsWith('/app/')).slice(0, 2);
	event.waitUntil(
		(async () => {
			await self.registration.showNotification(data.title ?? 'FamHub', {
				body: data.body ?? '',
				tag: data.tag,
				icon: '/icons/icon-192.png',
				badge: '/icons/badge-96.png',
				data: { url: data.url ?? '/app', actions, kind: data.kind },
				lang: 'de',
				...(data.silent ? { silent: true } : {}),
				// Knöpfe direkt in der Benachrichtigung (Android, Windows, macOS)
				...({ actions: actions.map(({ action, title }) => ({ action, title })) } as object)
			});
			const count = ((await meta.get<number>('badge').catch(() => 0)) ?? 0) + 1;
			await setBadge(count);
		})()
	);
});

self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const data = event.notification.data as {
		url?: string;
		actions?: NoticeAction[];
		kind?: string;
	} | null;
	const target = new URL(data?.url ?? '/app', self.location.origin);
	if (target.origin !== self.location.origin) return;
	const chosen = data?.actions?.find((a) => a.action === event.action);
	event.waitUntil(
		(async () => {
			// Für die Push-Quote: diese Art wurde geöffnet
			if (data?.kind) {
				await fetch('/app/notifications/opened', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ kind: data.kind }),
					credentials: 'same-origin'
				}).catch(() => null);
			}
			if (chosen && (await runAction(chosen))) {
				// Kurz bestätigen, dass es geklappt hat (ersetzt die alte Benachrichtigung)
				await self.registration.showNotification(event.notification.title, {
					body: `${chosen.title} – erledigt`,
					tag: event.notification.tag,
					icon: '/icons/icon-192.png',
					badge: '/icons/badge-96.png',
					silent: true,
					lang: 'de'
				});
				return;
			}
			await openApp(target);
		})()
	);
});

/** Führt die Aktion eines Benachrichtigungs-Knopfs aus. true, wenn es geklappt hat. */
async function runAction(action: NoticeAction): Promise<boolean> {
	const url = new URL(action.post, self.location.origin);
	if (url.origin !== self.location.origin || !url.pathname.startsWith('/app/')) return false;
	try {
		const res = await fetch(url, {
			method: 'POST',
			credentials: 'same-origin',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				'x-sveltekit-action': 'true'
			},
			body: new URLSearchParams(action.fields)
		});
		const body = (await res.json().catch(() => ({}))) as { type?: string };
		return res.ok && body.type === 'success';
	} catch {
		return false;
	}
}

async function openApp(target: URL) {
	const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
	// Ein offenes App-Fenster (nicht das Tablet) wiederverwenden
	const existing = windows.find((w) => new URL(w.url).pathname.startsWith('/app'));
	if (existing) {
		await existing.focus();
		await existing.navigate(target.href);
	} else {
		await self.clients.openWindow(target.href);
	}
}
