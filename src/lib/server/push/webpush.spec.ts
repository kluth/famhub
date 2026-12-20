import { describe, expect, it } from 'vitest';
import { createPushClient, verifyVapid } from '../../../../tests/helpers/push-client';
import { encryptPayload, generateVapidKeys, isValidVapidKeys, vapidAuthorization } from './webpush';

describe('Web Push', () => {
	it('verschlüsselt so, dass der Browser es lesen kann', () => {
		const client = createPushClient();
		const message = JSON.stringify({ title: 'Größe 🎉', body: 'x'.repeat(500) });
		const body = encryptPayload(Buffer.from(message), client.keys);
		expect(body.readUInt32BE(16)).toBe(4096);
		expect(body.readUInt8(20)).toBe(65);
		expect(client.decrypt(body)).toBe(message);
	});

	it('nutzt jedes Mal neue Schlüssel und Salz', () => {
		const client = createPushClient();
		const a = encryptPayload(Buffer.from('hallo'), client.keys);
		const b = encryptPayload(Buffer.from('hallo'), client.keys);
		expect(a.equals(b)).toBe(false);
	});

	it('lehnt kaputte Abos und zu große Nachrichten ab', () => {
		const client = createPushClient();
		expect(() => encryptPayload(Buffer.from('x'), { ...client.keys, p256dh: 'abc' })).toThrow();
		expect(() => encryptPayload(Buffer.alloc(5000), client.keys)).toThrow('zu groß');
	});

	it('signiert VAPID-Token für den Push-Dienst', () => {
		const keys = generateVapidKeys();
		expect(isValidVapidKeys(keys)).toBe(true);
		expect(isValidVapidKeys({ ...keys, publicKey: generateVapidKeys().publicKey })).toBe(false);
		const now = Date.UTC(2026, 0, 1);
		const header = vapidAuthorization(
			'https://fcm.googleapis.com/fcm/send/abc',
			keys,
			'mailto:admin@example.org',
			now
		);
		const claims = verifyVapid(header);
		expect(claims).toEqual({
			aud: 'https://fcm.googleapis.com',
			exp: now / 1000 + 12 * 3600,
			sub: 'mailto:admin@example.org',
			k: keys.publicKey
		});
	});
});
