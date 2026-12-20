import { describe, expect, it } from 'vitest';
import { deviceLabel, isAllowedEndpoint, parseSubscription } from './endpoints';

const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };

describe('Push-Abos', () => {
	it('erlaubt nur bekannte Push-Dienste per https', () => {
		expect(isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/x', false)).toBe(true);
		expect(isAllowedEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x', false)).toBe(
			true
		);
		expect(isAllowedEndpoint('https://web.push.apple.com/abc', false)).toBe(true);
		expect(isAllowedEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x', false)).toBe(
			true
		);
		expect(isAllowedEndpoint('http://fcm.googleapis.com/x', false)).toBe(false);
		expect(isAllowedEndpoint('https://fcm.googleapis.com:8443/x', false)).toBe(false);
		expect(isAllowedEndpoint('https://evilpush.apple.com.example.org/x', false)).toBe(false);
		expect(isAllowedEndpoint('https://192.168.1.10/x', false)).toBe(false);
		expect(isAllowedEndpoint('http://localhost:4199/mock/push/1', true)).toBe(true);
		expect(isAllowedEndpoint('file:///etc/passwd', true)).toBe(false);
	});

	it('prüft das Abo-Format', () => {
		const endpoint = 'https://fcm.googleapis.com/fcm/send/x';
		expect(parseSubscription({ endpoint, keys }, false)).toEqual({ endpoint, keys });
		expect(parseSubscription({ endpoint, keys: { ...keys, auth: 'x' } }, false)).toBeNull();
		expect(parseSubscription({ endpoint: 'https://example.org/x', keys }, false)).toBeNull();
		expect(parseSubscription('nope', false)).toBeNull();
	});

	it('benennt Geräte verständlich', () => {
		expect(
			deviceLabel(
				'Mozilla/5.0 (Linux; Android 15; SM-X230) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'
			)
		).toBe('Android · Chrome');
		expect(
			deviceLabel(
				'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
			)
		).toBe('iPhone/iPad · Safari');
		expect(deviceLabel(null)).toBe('Gerät · Browser');
	});
});
