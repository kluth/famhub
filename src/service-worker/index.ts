/**
 * Service Worker von FamHub: macht die App installierbar und zeigt
 * Push-Benachrichtigungen an. Seiten werden bewusst nicht offline
 * zwischengespeichert – die Daten sollen immer aktuell sein.
 */
import { self } from '$app/service-worker';

type PushData = { title?: string; body?: string; url?: string; tag?: string };

self.addEventListener('install', () => {
	void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
	let data: PushData;
	try {
		data = (event.data?.json() ?? {}) as PushData;
	} catch {
		data = { body: event.data?.text() };
	}
	event.waitUntil(
		self.registration.showNotification(data.title ?? 'FamHub', {
			body: data.body ?? '',
			tag: data.tag,
			icon: '/icons/icon-192.png',
			badge: '/icons/badge-96.png',
			data: { url: data.url ?? '/app' },
			lang: 'de'
		})
	);
});

self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const data = event.notification.data as { url?: string } | null;
	const target = new URL(data?.url ?? '/app', self.location.origin);
	if (target.origin !== self.location.origin) return;
	event.waitUntil(
		(async () => {
			const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
			// Ein offenes App-Fenster (nicht das Tablet) wiederverwenden
			const existing = windows.find((w) => new URL(w.url).pathname.startsWith('/app'));
			if (existing) {
				await existing.focus();
				await existing.navigate(target.href);
			} else {
				await self.clients.openWindow(target.href);
			}
		})()
	);
});
