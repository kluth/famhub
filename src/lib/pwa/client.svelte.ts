/**
 * PWA-Zustand im Browser: Verbindung, Offline-Warteschlange, Installation,
 * App-Badge. Wird im Client-Hook `init` gestartet, damit kein Ereignis
 * (z. B. `beforeinstallprompt`) vor der Hydration verloren geht.
 */
import { invalidateAll } from '$app/navigation';
import { outbox } from './idb.js';
import type { OutboxEntry } from './outbox.js';

type InstallPrompt = Event & {
	prompt(): Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

class PwaState {
	online = $state(true);
	pending = $state<OutboxEntry[]>([]);
	installPrompt = $state<InstallPrompt | null>(null);
	standalone = $state(false);
	ios = $state(false);

	get canInstall() {
		return !this.standalone && (this.installPrompt !== null || this.ios);
	}
}

export const pwa = new PwaState();

function controller(): ServiceWorker | null {
	return 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
}

function post(message: unknown) {
	controller()?.postMessage(message);
}

export async function refreshPending() {
	try {
		pwa.pending = await outbox.all();
	} catch {
		pwa.pending = [];
	}
	if (pwa.pending.length > 0) void requestPersistence();
}

/** Warteschlange jetzt abschicken (z. B. wenn das Netz zurück ist). */
export function flushOutbox() {
	if (pwa.pending.length > 0) post({ type: 'flush' });
}

export function clearBadge() {
	post({ type: 'badge-clear' });
	const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
	void nav.clearAppBadge?.().catch(() => undefined);
}

/** Bittet den Browser, die Offline-Daten nicht bei Platzmangel zu löschen. */
async function requestPersistence() {
	try {
		if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
			await navigator.storage.persist();
		}
	} catch {
		// nicht unterstützt
	}
}

/** Installierte App: Seiten regelmäßig im Hintergrund auffrischen (Chrome/Edge). */
async function registerPeriodicSync() {
	try {
		const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
			periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> };
		};
		if (!registration.periodicSync) return;
		const status = await navigator.permissions.query({
			name: 'periodic-background-sync' as PermissionName
		});
		if (status.state !== 'granted') return;
		await registration.periodicSync.register('famhub-refresh', { minInterval: 12 * 3600_000 });
	} catch {
		// nicht unterstützt
	}
}

export async function promptInstall(): Promise<boolean> {
	const prompt = pwa.installPrompt;
	if (!prompt) return false;
	await prompt.prompt();
	const { outcome } = await prompt.userChoice;
	pwa.installPrompt = null;
	return outcome === 'accepted';
}

let started = false;

export function startPwa() {
	if (started || typeof window === 'undefined') return;
	started = true;

	pwa.online = navigator.onLine;
	pwa.standalone =
		matchMedia('(display-mode: standalone)').matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true;
	pwa.ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !pwa.standalone;

	addEventListener('online', () => {
		pwa.online = true;
		flushOutbox();
	});
	addEventListener('offline', () => (pwa.online = false));
	addEventListener('beforeinstallprompt', (e) => {
		e.preventDefault();
		pwa.installPrompt = e as InstallPrompt;
	});
	addEventListener('appinstalled', () => {
		pwa.installPrompt = null;
		pwa.standalone = true;
	});

	if (!('serviceWorker' in navigator)) return;
	navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
		const data = event.data as { type?: string; sent?: number } | null;
		if (data?.type === 'outbox-changed') void refreshPending();
		if (data?.type === 'outbox-flushed') {
			void refreshPending();
			if (data.sent) void invalidateAll();
		}
	});
	void refreshPending().then(() => {
		if (navigator.onLine) flushOutbox();
	});
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && navigator.onLine) flushOutbox();
	});
	if (pwa.standalone) void registerPeriodicSync();
}
