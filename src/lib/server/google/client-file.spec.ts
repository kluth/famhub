import { describe, expect, it } from 'vitest';
import {
	ClientFileError,
	isValidClientId,
	isValidClientSecret,
	maskSecret,
	parseClientFile,
	redirectUriProblem
} from './client-file.js';

const FILE = JSON.stringify({
	web: {
		client_id: '1234-abc.apps.googleusercontent.com',
		project_id: 'famhub-123',
		auth_uri: 'https://accounts.google.com/o/oauth2/auth',
		token_uri: 'https://oauth2.googleapis.com/token',
		client_secret: 'GOCSPX-geheim_123',
		redirect_uris: ['https://famhub.example.de/app/calendar/google/callback']
	}
});

describe('parseClientFile', () => {
	it('liest Client-ID, Secret und Weiterleitungs-URIs', () => {
		expect(parseClientFile(FILE)).toEqual({
			clientId: '1234-abc.apps.googleusercontent.com',
			clientSecret: 'GOCSPX-geheim_123',
			redirectUris: ['https://famhub.example.de/app/calendar/google/callback']
		});
	});

	it('ohne eingetragene Weiterleitungs-URIs', () => {
		const file = JSON.stringify({ web: { client_id: 'abc-1', client_secret: 'xyz-2' } });
		expect(parseClientFile(file).redirectUris).toEqual([]);
	});

	it('entfernt Leerzeichen und überspringt Einträge, die keine Adresse sind', () => {
		const file = JSON.stringify({
			web: {
				client_id: '  abc-1 \n',
				client_secret: ' xyz-2 ',
				redirect_uris: ['https://a.example.de/cb', 5, null]
			}
		});
		expect(parseClientFile(file)).toEqual({
			clientId: 'abc-1',
			clientSecret: 'xyz-2',
			redirectUris: ['https://a.example.de/cb']
		});
	});

	it('Webanwendung gewinnt, wenn beides in der Datei steht', () => {
		const file = JSON.stringify({
			web: { client_id: 'web-1', client_secret: 's-1' },
			installed: { client_id: 'x', client_secret: 'y' }
		});
		expect(parseClientFile(file).clientId).toBe('web-1');
	});

	it('Fehlermeldungen sagen, was los ist', () => {
		expect(() => parseClientFile('hallo')).toThrow('keine gültige JSON-Datei');
		expect(() => parseClientFile('5')).toThrow('keine gültige JSON-Datei');
		expect(() => parseClientFile('null')).toThrow('keine gültige JSON-Datei');
		expect(() => parseClientFile('{}')).toThrow('fehlen Client-ID oder Client-Secret');
		expect(() =>
			parseClientFile(JSON.stringify({ web: { client_id: 'abc-1', client_secret: 7 } }))
		).toThrow('fehlen Client-ID oder Client-Secret');
	});

	it('Desktop-Client wird mit Erklärung abgelehnt', () => {
		const file = JSON.stringify({ installed: { client_id: 'a', client_secret: 'b' } });
		expect(() => parseClientFile(file)).toThrow(/Webanwendung/);
	});

	it.each([
		['kein JSON', 'hallo'],
		['leer', 'null'],
		['ohne Secret', JSON.stringify({ web: { client_id: 'abc-1' } })],
		['falsche Typen', JSON.stringify({ web: { client_id: 1, client_secret: ['x'] } })],
		['Zeichen, die nicht passen', JSON.stringify({ web: { client_id: 'a b', client_secret: 'c' } })]
	])('%s → verständlicher Fehler', (_, text) => {
		expect(() => parseClientFile(text)).toThrow(ClientFileError);
	});
});

describe('Eingaben prüfen', () => {
	it('Client-ID', () => {
		expect(isValidClientId('1234-abc.apps.googleusercontent.com')).toBe(true);
		expect(isValidClientId('ab')).toBe(false);
		expect(isValidClientId('mit leerzeichen')).toBe(false);
		expect(isValidClientId('x'.repeat(201))).toBe(false);
	});

	it('Client-Secret', () => {
		expect(isValidClientSecret('GOCSPX-abc_DEF-123')).toBe(true);
		expect(isValidClientSecret('a"b')).toBe(false);
		expect(isValidClientSecret('')).toBe(false);
	});

	it('maskiert bis auf die letzten vier Zeichen', () => {
		expect(maskSecret('GOCSPX-abcdWXYZ')).toBe('•••• WXYZ');
	});
});

describe('redirectUriProblem', () => {
	it.each([
		'https://famhub.example.de/app/calendar/google/callback',
		'http://localhost:4174/app/calendar/google/callback',
		'http://127.0.0.1:3000/app/calendar/google/callback',
		'http://[::1]:3000/app/calendar/google/callback',
		'https://famhub.local-heroes.de/cb',
		'https://1.2.3.example.de/cb'
	])('%s ist in Ordnung', (uri) => {
		expect(redirectUriProblem(uri)).toBeNull();
	});

	it.each([
		['http://famhub.example.de/x', /https/],
		['https://192.168.178.20:3000/x', /echte Domain/],
		['http://192.168.178.20:3000/x', /https/],
		['https://famhub.local/x', /echte Domain/],
		['https://minipc/x', /echte Domain/],
		['https://famhub.fritz.box/x', /echte Domain/],
		['https://famhub.lan/x', /echte Domain/],
		['https://[fd00::1]/x', /echte Domain/],
		['https://10.0.0.2/x', /echte Domain/],
		['kaputt', /ungültig/]
	])('%s wird erklärt', (uri, message) => {
		expect(redirectUriProblem(uri)).toMatch(message);
	});
});
