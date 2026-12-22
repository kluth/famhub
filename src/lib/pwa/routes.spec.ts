import { describe, expect, it } from 'vitest';
import {
	MAX_OFFLINE_AGE_MS,
	freshEnough,
	precacheList,
	purgesCache,
	queueableAction,
	strategyFor
} from './routes';

const ORIGIN = 'https://famhub.example';
const url = (path: string) => new URL(path, ORIGIN);
const ASSETS = new Set(['/_app/immutable/entry/app.js', '/icons/icon-192.png']);
const get = (path: string, mode = 'cors') =>
	strategyFor({ method: 'GET', url: url(path), mode }, ORIGIN, ASSETS);
const post = (path: string) => strategyFor({ method: 'POST', url: url(path) }, ORIGIN, ASSETS);

describe('queueableAction', () => {
	it('puffert nur die Artikel-Actions der Einkaufsliste', () => {
		expect(queueableAction(url('/app/shopping?/add'), ORIGIN)).toBe('add');
		expect(queueableAction(url('/app/shopping/abc?/toggle'), ORIGIN)).toBe('toggle');
		expect(queueableAction(url('/app/shopping/abc/?/remove'), ORIGIN)).toBe('remove');
		expect(queueableAction(url('/app/shopping?/update'), ORIGIN)).toBe('update');
		expect(queueableAction(url('/app/shopping?/clearChecked'), ORIGIN)).toBe('clearChecked');
	});

	it('lässt Listen-Verwaltung, andere Seiten und fremde Server durch', () => {
		expect(queueableAction(url('/app/shopping?/deleteList'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/app/shopping?/createList'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/app/shopping'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/app/shopping?/add&x=1'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/app/shopping/a/b?/add'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/kiosk/shopping?/add'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/app/board?/create'), ORIGIN)).toBeNull();
		expect(queueableAction(url('/x/app/shopping?/add'), ORIGIN)).toBeNull();
		expect(queueableAction(new URL('https://evil.example/app/shopping?/add'), ORIGIN)).toBeNull();
	});
});

describe('strategyFor', () => {
	it('Build-Dateien und statische Dateien kommen aus dem Cache', () => {
		expect(get('/_app/immutable/entry/app.js')).toBe('asset');
		expect(get('/icons/icon-192.png')).toBe('asset');
		expect(get('/_app/immutable/chunks/ABC123.js')).toBe('asset');
		expect(get('/_app/version.json')).toBe('network');
	});

	it('das Sprachmodell wird einmal geladen und gespeichert', () => {
		expect(get('/voice/vosk-model-small-de-0.15.tar.gz')).toBe('model');
		expect(get('/voice/capture-worklet.js')).toBe('network');
		expect(get('/voice/sub/model.tar.gz')).toBe('network');
	});

	it('Seiten von App und Tablet: Netz zuerst, offline gespeichert', () => {
		expect(get('/app', 'navigate')).toBe('page');
		expect(get('/app/shopping', 'navigate')).toBe('page');
		expect(get('/app/shopping/__data.json?x-sveltekit-invalidated=01')).toBe('page');
		expect(get('/app/__data.json')).toBe('page');
		expect(get('/kiosk', 'navigate')).toBe('page');
		expect(get('/kiosk/calendar/__data.json')).toBe('page');
	});

	it('Kopplung, Sitzung, Sprache, Live-Updates und Rest gehen nur ans Netz', () => {
		expect(get('/kiosk/pair', 'navigate')).toBe('network');
		expect(get('/kiosk/pair/__data.json')).toBe('network');
		expect(get('/kiosk/session')).toBe('network');
		expect(get('/kiosk/voice', 'navigate')).toBe('network');
		expect(get('/events')).toBe('network');
		expect(get('/login', 'navigate')).toBe('network');
		expect(get('/admin', 'navigate')).toBe('network');
		expect(get('/application', 'navigate')).toBe('network');
		// Bilder o. Ä. unter /app, die weder Seite noch Daten sind
		expect(get('/app/calendar/export.ics')).toBe('network');
		expect(
			strategyFor({ method: 'GET', url: new URL('https://cdn.example/app') }, ORIGIN, ASSETS)
		).toBe('network');
	});

	it('nur Einkaufs-Änderungen landen in der Warteschlange', () => {
		expect(post('/app/shopping?/add')).toBe('outbox');
		expect(post('/app/board?/create')).toBe('network');
		expect(post('/_app/immutable/entry/app.js')).toBe('network');
		expect(strategyFor({ method: 'PUT', url: url('/app') }, ORIGIN, ASSETS)).toBe('network');
		expect(strategyFor({ method: 'DELETE', url: url('/icons/icon-192.png') }, ORIGIN, ASSETS)).toBe(
			'network'
		);
	});
});

describe('purgesCache', () => {
	it('Anmeldung, Abmeldung und Kopplung verwerfen den Offline-Speicher', () => {
		expect(purgesCache(url('/login'))).toBe(true);
		expect(purgesCache(url('/login?redirectTo=%2Fapp'))).toBe(true);
		expect(purgesCache(url('/logout'))).toBe(true);
		expect(purgesCache(url('/kiosk/pair'))).toBe(true);
		expect(purgesCache(url('/kiosk/pair/'))).toBe(true);
	});

	it('normale Seiten nicht', () => {
		expect(purgesCache(url('/app'))).toBe(false);
		expect(purgesCache(url('/kiosk'))).toBe(false);
		expect(purgesCache(url('/loginhilfe'))).toBe(false);
		expect(purgesCache(url('/app/login'))).toBe(false);
		expect(purgesCache(url('/kiosk/pairing'))).toBe(false);
	});
});

describe('freshEnough', () => {
	const now = Date.parse('2026-12-21T12:00:00Z');
	it('bis zu einer Woche alte Stände werden offline gezeigt', () => {
		expect(freshEnough('Mon, 21 Dec 2026 11:00:00 GMT', now)).toBe(true);
		expect(freshEnough(new Date(now - MAX_OFFLINE_AGE_MS).toUTCString(), now)).toBe(true);
		expect(MAX_OFFLINE_AGE_MS).toBe(7 * 24 * 3600_000);
	});

	it('ältere, fehlende oder kaputte Datumsangaben nicht', () => {
		expect(freshEnough(new Date(now - MAX_OFFLINE_AGE_MS - 1000).toUTCString(), now)).toBe(false);
		expect(freshEnough(null, now)).toBe(false);
		expect(freshEnough('', now)).toBe(false);
		expect(freshEnough('gestern', now)).toBe(false);
	});
});

describe('precacheList', () => {
	it('lädt nur kleine statische Dateien vorab, nicht Modelle, Sprache und Screenshots', () => {
		expect(
			precacheList([
				'/icons/icon-192.png',
				'/voice/vosk-model-small-de-0.15.tar.gz',
				'/voice/capture-worklet.js',
				'/screenshots/app-handy.png',
				'/models/face/faceres.bin',
				'/offline.html',
				'/manifest.webmanifest'
			])
		).toEqual(['/icons/icon-192.png', '/offline.html']);
	});
});
