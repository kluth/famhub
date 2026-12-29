import { describe, expect, it } from 'vitest';
import { GO_LOCAL_AFTER_MS, isLocalHost, parseLocalUrl, shouldGoLocal } from './local-url.js';

describe('Ausweichadresse', () => {
	it('nimmt nur Adressen im Heimnetz', () => {
		expect(parseLocalUrl('192.168.1.10:3000')).toBe('http://192.168.1.10:3000');
		expect(parseLocalUrl(' http://famhub.local/ ')).toBe('http://famhub.local');
		expect(parseLocalUrl('https://nas.fritz.box:8443')).toBe('https://nas.fritz.box:8443');
		expect(parseLocalUrl('http://10.0.0.5')).toBe('http://10.0.0.5');
		expect(parseLocalUrl('http://172.20.1.1')).toBe('http://172.20.1.1');
		expect(parseLocalUrl('http://127.0.0.1:4174')).toBe('http://127.0.0.1:4174');
		expect(parseLocalUrl('famhub')).toBe('http://famhub');
	});
	it('lehnt Fremdes ab', () => {
		for (const bad of [
			'',
			'https://famhub.example.de',
			'http://8.8.8.8',
			'http://172.32.0.1',
			'http://192.168.1.300',
			'ftp://192.168.1.10',
			'http://user:pw@192.168.1.10',
			'http://192.168.1.10/app',
			'http://192.168.1.10?x=1',
			'http://.local',
			'http://[::1'
		]) {
			expect(parseLocalUrl(bad), bad).toBeNull();
		}
		expect(isLocalHost('evil.com')).toBe(false);
		expect(isLocalHost('box.home.arpa')).toBe(true);
	});
	it('wechselt erst nach einer Weile ohne Server', () => {
		const base = { onLocal: false, hasTicket: true, deviceOffline: false };
		expect(shouldGoLocal({ ...base, offlineMs: GO_LOCAL_AFTER_MS })).toBe(true);
		expect(shouldGoLocal({ ...base, offlineMs: GO_LOCAL_AFTER_MS - 1 })).toBe(false);
		expect(shouldGoLocal({ ...base, onLocal: true, offlineMs: 1e9 })).toBe(false);
		expect(shouldGoLocal({ ...base, hasTicket: false, offlineMs: 1e9 })).toBe(false);
		expect(shouldGoLocal({ ...base, deviceOffline: true, offlineMs: 1e9 })).toBe(false);
	});
});
