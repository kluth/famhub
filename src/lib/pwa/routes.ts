/**
 * Entscheidet im Service Worker, wie eine Anfrage behandelt wird.
 * Bewusst ohne Browser-APIs, damit es sich im Unit-Test prüfen lässt.
 */

export type Strategy =
	/** Unveränderliche Build-Dateien und statische Dateien: aus dem Cache */
	| 'asset'
	/** Seiten und ihre Daten: Netz zuerst, offline der letzte Stand */
	| 'page'
	/** Das große Sprachmodell: einmal laden, dann aus dem Cache */
	| 'model'
	/** Änderungen an der Einkaufsliste: offline in die Warteschlange */
	| 'outbox'
	/** Alles andere geht unverändert ans Netz */
	| 'network';

export type RequestInfo = { method: string; url: URL; mode?: string };

/** Actions der Einkaufsliste, die offline gepuffert werden dürfen. */
export const OUTBOX_ACTIONS = ['add', 'toggle', 'remove', 'update', 'clearChecked'] as const;
export type OutboxAction = (typeof OUTBOX_ACTIONS)[number];

/** Seiten, deren Daten offline aus dem Cache kommen dürfen. */
const CACHED_PAGE = /^\/(app|kiosk)(\/|$)/;
/** …außer diesen: Kopplung und Sitzungs-Endpunkte sind nur online sinnvoll. */
const NEVER_CACHED = /^\/kiosk\/(pair|session|voice)(\/|$)/;
const SHOPPING_PAGE = /^\/app\/shopping(\/[^/]+)?\/?$/;
const MODEL_FILE = /^\/voice\/[^/]+\.tar\.gz$/;

/** Der Action-Name, wenn die Anfrage offline gepuffert werden darf, sonst null. */
export function queueableAction(url: URL, origin: string): OutboxAction | null {
	if (url.origin !== origin || !SHOPPING_PAGE.test(url.pathname)) return null;
	const match = /^\?\/([A-Za-z]+)$/.exec(url.search);
	const action = match?.[1];
	return (OUTBOX_ACTIONS as readonly string[]).includes(action ?? '')
		? (action as OutboxAction)
		: null;
}

function isPageRequest({ url, mode }: RequestInfo): boolean {
	const path = url.pathname.endsWith('/__data.json')
		? url.pathname.slice(0, -'/__data.json'.length) || '/'
		: url.pathname;
	const isDocumentOrData = mode === 'navigate' || url.pathname.endsWith('/__data.json');
	return isDocumentOrData && CACHED_PAGE.test(path) && !NEVER_CACHED.test(path);
}

export function strategyFor(
	request: RequestInfo,
	origin: string,
	assets: ReadonlySet<string>
): Strategy {
	const { method, url } = request;
	if (url.origin !== origin) return 'network';
	if (method === 'POST') return queueableAction(url, origin) ? 'outbox' : 'network';
	if (method !== 'GET') return 'network';
	if (MODEL_FILE.test(url.pathname)) return 'model';
	if (assets.has(url.pathname) || isImmutable(url)) return 'asset';
	if (isPageRequest(request)) return 'page';
	return 'network';
}

/**
 * Wer auf der Anmeldung oder der Tablet-Kopplung landet, ist abgemeldet:
 * Dann den Seiten-Cache und die Warteschlange verwerfen, damit niemand
 * offline die Daten der vorherigen Person sieht.
 */
export function purgesCache(url: URL): boolean {
	return /^\/(login|logout)(\/|$)|^\/kiosk\/pair(\/|$)/.test(url.pathname);
}

/**
 * Dateien, die beim Installieren vorab geladen werden: nur die kleinen statischen
 * Dateien (Offline-Seite, Icons, Manifest). Die Build-Dateien kommen beim ersten
 * Abruf in den Cache – so lädt kein Handy das Sprach-Framework des Tablets (MB).
 */
export function precacheList(files: readonly string[]): string[] {
	return files.filter(
		(f) =>
			!MODEL_FILE.test(f) &&
			!f.startsWith('/screenshots/') &&
			!f.startsWith('/voice/') &&
			!f.startsWith('/models/') &&
			// Das Manifest liest der Browser selbst und prüft es auf Änderungen
			!f.endsWith('.webmanifest')
	);
}

/** So alt darf ein offline gezeigter Stand höchstens sein. */
export const MAX_OFFLINE_AGE_MS = 7 * 24 * 3600_000;

/**
 * Darf eine gespeicherte Seite offline noch gezeigt werden? Nach einer Woche nicht
 * mehr: Ein verlorenes Handy soll keine alten Familiendaten auf Dauer vorhalten.
 */
export function freshEnough(dateHeader: string | null, now: number): boolean {
	const saved = dateHeader ? Date.parse(dateHeader) : NaN;
	return Number.isFinite(saved) && now - saved <= MAX_OFFLINE_AGE_MS;
}

/** Unveränderliche Build-Dateien (Name enthält einen Hash): dürfen dauerhaft aus dem Cache kommen. */
export function isImmutable(url: URL): boolean {
	return url.pathname.startsWith('/_app/immutable/');
}
