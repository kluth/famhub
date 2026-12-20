import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Lokaler Testserver: hier ist das Heimnetz ausdrücklich erlaubt (wie in den E2E-Tests)
vi.mock('$app/env/private', () => ({ ALLOW_PRIVATE_FETCH: true }));
const { fetchPublicText } = await import('./safe-fetch');

let server: Server;
let base = '';
const seen: { accept?: string; agent?: string }[] = [];

beforeAll(async () => {
	server = createServer((req, res) => {
		const url = new URL(req.url ?? '/', 'http://x');
		seen.push({ accept: req.headers.accept, agent: req.headers['user-agent'] });
		const hops = Number(url.searchParams.get('hops') ?? 0);
		switch (url.pathname) {
			case '/ok':
				res.writeHead(200, { 'content-type': 'text/calendar' });
				return res.end('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n');
			case '/redirect':
				res.writeHead(302, { location: hops > 0 ? `/redirect?hops=${hops - 1}` : '/ok' });
				return res.end();
			case '/no-location':
				res.writeHead(302);
				return res.end('ohne Ziel');
			case '/to-https-only':
				res.writeHead(301, { location: 'ftp://example.org/a.ics' });
				return res.end();
			case '/big-header':
				res.writeHead(200, { 'content-length': String(5000) });
				return res.end('x'.repeat(5000));
			case '/big-stream':
				res.writeHead(200);
				for (let i = 0; i < 10; i++) res.write('y'.repeat(1000));
				return res.end();
			case '/exact':
				res.writeHead(200);
				return res.end('z'.repeat(1000));
			case '/slow':
				return setTimeout(() => res.end('spät'), 2000);
			case '/umlaut':
				res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' });
				res.write(Buffer.from('Müll', 'utf8').subarray(0, 2));
				return setTimeout(() => res.end(Buffer.from('Müll', 'utf8').subarray(2)), 20);
			default:
				res.writeHead(404);
				return res.end('fehlt');
		}
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const address = server.address();
	base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('fetchPublicText – Grenzen', () => {
	it('lädt den Text und schickt Accept und User-Agent mit', async () => {
		seen.length = 0;
		expect(await fetchPublicText(`${base}/ok`, { accept: 'text/calendar' })).toBe(
			'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'
		);
		expect(seen[0]).toEqual({ accept: 'text/calendar', agent: 'FamHub' });
		await fetchPublicText(`${base}/ok`);
		expect(seen[1].accept).toBe('*/*');
	});

	it('folgt höchstens drei Weiterleitungen', async () => {
		expect(await fetchPublicText(`${base}/redirect?hops=2`)).toContain('VCALENDAR');
		await expect(fetchPublicText(`${base}/redirect?hops=3`)).rejects.toThrow(
			'Zu viele Weiterleitungen.'
		);
	});

	it('prüft auch das Ziel einer Weiterleitung', async () => {
		await expect(fetchPublicText(`${base}/to-https-only`)).rejects.toThrow('https');
	});

	it('meldet Fehlercodes mit Status', async () => {
		await expect(fetchPublicText(`${base}/fehlt`)).rejects.toThrow(
			'Der Kalender konnte nicht geladen werden (404).'
		);
		await expect(fetchPublicText(`${base}/no-location`)).rejects.toThrow(
			'Der Kalender konnte nicht geladen werden (302).'
		);
	});

	it('bricht zu große Antworten ab – angekündigt oder gestreamt', async () => {
		await expect(fetchPublicText(`${base}/big-header`, { maxBytes: 4999 })).rejects.toThrow(
			'Der Kalender ist zu groß.'
		);
		expect(await fetchPublicText(`${base}/big-header`, { maxBytes: 5000 })).toHaveLength(5000);
		await expect(fetchPublicText(`${base}/big-stream`, { maxBytes: 9999 })).rejects.toThrow(
			'Der Kalender ist zu groß.'
		);
		expect(await fetchPublicText(`${base}/exact`, { maxBytes: 1000 })).toHaveLength(1000);
		await expect(fetchPublicText(`${base}/exact`, { maxBytes: 999 })).rejects.toThrow('zu groß');
	});

	it('hält das Zeitlimit ein', async () => {
		const started = Date.now();
		await expect(fetchPublicText(`${base}/slow`, { timeoutMs: 200 })).rejects.toThrow(
			'Der Kalender konnte nicht geladen werden (keine Antwort).'
		);
		expect(Date.now() - started).toBeLessThan(1500);
	});

	it('setzt Umlaute über Paketgrenzen hinweg richtig zusammen', async () => {
		expect(await fetchPublicText(`${base}/umlaut`)).toBe('Müll');
	});

	it('meldet nicht erreichbare Server', async () => {
		await expect(fetchPublicText('http://127.0.0.1:1/a.ics')).rejects.toThrow('keine Antwort');
	});
});
