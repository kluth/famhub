/**
 * Gegenstück zu src/lib/server/push/webpush.ts für Tests: spielt den Browser,
 * der ein Push-Abo hat, und entschlüsselt empfangene Nachrichten.
 */
import {
	createDecipheriv,
	createECDH,
	createHmac,
	createPublicKey,
	randomBytes,
	verify
} from 'node:crypto';

const b64 = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');

function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
	const prk = createHmac('sha256', salt).update(ikm).digest();
	return createHmac('sha256', prk)
		.update(Buffer.concat([info, Buffer.from([1])]))
		.digest()
		.subarray(0, length);
}

export function createPushClient() {
	const ecdh = createECDH('prime256v1');
	ecdh.generateKeys();
	const auth = randomBytes(16);
	return {
		keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) },
		decrypt(body: Uint8Array): string {
			const buf = Buffer.from(body);
			const salt = buf.subarray(0, 16);
			const idLen = buf.readUInt8(20);
			const asPublic = buf.subarray(21, 21 + idLen);
			const data = buf.subarray(21 + idLen);
			const secret = ecdh.computeSecret(asPublic);
			const keyInfo = Buffer.concat([
				Buffer.from('WebPush: info\0'),
				ecdh.getPublicKey(),
				asPublic
			]);
			const ikm = hkdf(auth, secret, keyInfo, 32);
			const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
			const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
			const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
			decipher.setAuthTag(data.subarray(data.length - 16));
			const plain = Buffer.concat([
				decipher.update(data.subarray(0, data.length - 16)),
				decipher.final()
			]);
			let end = plain.length - 1;
			while (end >= 0 && plain[end] === 0) end--;
			if (plain[end] !== 2) throw new Error('Kein Datensatz-Trennzeichen');
			return plain.subarray(0, end).toString('utf8');
		}
	};
}

/** Prüft einen VAPID-Authorization-Header und gibt die JWT-Claims zurück. */
export function verifyVapid(header: string): { aud: string; exp: number; sub: string; k: string } {
	const m = /^vapid t=([^,]+), k=(.+)$/.exec(header);
	if (!m) throw new Error('Kein VAPID-Header');
	const [h, c, s] = m[1].split('.');
	const pub = Buffer.from(m[2], 'base64url');
	const key = createPublicKey({
		key: { kty: 'EC', crv: 'P-256', x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) },
		format: 'jwk'
	});
	const ok = verify(
		'sha256',
		Buffer.from(`${h}.${c}`),
		{ key, dsaEncoding: 'ieee-p1363' },
		Buffer.from(s, 'base64url')
	);
	if (!ok) throw new Error('VAPID-Signatur ungültig');
	return {
		...(JSON.parse(Buffer.from(c, 'base64url').toString()) as {
			aud: string;
			exp: number;
			sub: string;
		}),
		k: m[2]
	};
}
