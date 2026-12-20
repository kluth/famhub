/**
 * Web Push ohne Fremdbibliothek:
 * - Verschlüsselung der Nachricht nach RFC 8291 (Content-Encoding aes128gcm, RFC 8188)
 * - Absenderkennung per VAPID nach RFC 8292 (JWT mit ES256)
 */
import {
	createCipheriv,
	createECDH,
	createHmac,
	createPrivateKey,
	randomBytes,
	sign,
	type ECDH
} from 'node:crypto';

export type VapidKeys = {
	/** Unkomprimierter P-256-Punkt (65 Bytes), base64url */
	publicKey: string;
	/** Privater Skalar d (32 Bytes), base64url */
	privateKey: string;
};

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

const b64 = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');
const unb64 = (s: string) => Buffer.from(s, 'base64url');

export function generateVapidKeys(): VapidKeys {
	const ecdh = createECDH('prime256v1');
	ecdh.generateKeys();
	return { publicKey: b64(ecdh.getPublicKey()), privateKey: b64(ecdh.getPrivateKey()) };
}

export function isValidVapidKeys(keys: VapidKeys): boolean {
	try {
		const ecdh = createECDH('prime256v1');
		ecdh.setPrivateKey(unb64(keys.privateKey));
		return b64(ecdh.getPublicKey()) === keys.publicKey;
	} catch {
		return false;
	}
}

function hmac(key: Uint8Array, data: Uint8Array) {
	return createHmac('sha256', key).update(data).digest();
}

/** HKDF mit einer Ausgabe von höchstens 32 Bytes (ein Block reicht für alle Ableitungen hier). */
function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
	const prk = hmac(salt, ikm);
	return hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, length);
}

/** Pflichtgröße eines Datensatzes; wir schicken immer genau einen. */
const RECORD_SIZE = 4096;

/**
 * Verschlüsselt eine Nachricht für ein Browser-Abo.
 * `serverKeys` und `salt` nur für Tests vorgeben.
 */
export function encryptPayload(
	plaintext: Uint8Array,
	target: Pick<PushTarget, 'p256dh' | 'auth'>,
	opts: { serverKeys?: ECDH; salt?: Uint8Array } = {}
): Buffer {
	const uaPublic = unb64(target.p256dh);
	const authSecret = unb64(target.auth);
	if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('Ungültiger p256dh-Schlüssel');
	if (authSecret.length < 16) throw new Error('Ungültiges auth-Geheimnis');
	if (plaintext.length > RECORD_SIZE - 17 - 86) throw new Error('Nachricht zu groß');

	const server = opts.serverKeys ?? createECDH('prime256v1');
	if (!opts.serverKeys) server.generateKeys();
	const asPublic = server.getPublicKey();
	const ecdhSecret = server.computeSecret(uaPublic);
	const salt = opts.salt ?? randomBytes(16);

	const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
	const ikm = hkdf(authSecret, ecdhSecret, keyInfo, 32);
	const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
	const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);

	const cipher = createCipheriv('aes-128-gcm', cek, nonce);
	// 0x02 = Trennzeichen des letzten (einzigen) Datensatzes, keine weitere Auffüllung
	const encrypted = Buffer.concat([
		cipher.update(Buffer.concat([plaintext, Buffer.from([2])])),
		cipher.final(),
		cipher.getAuthTag()
	]);

	const header = Buffer.alloc(16 + 4 + 1);
	Buffer.from(salt).copy(header, 0);
	header.writeUInt32BE(RECORD_SIZE, 16);
	header.writeUInt8(asPublic.length, 20);
	return Buffer.concat([header, asPublic, encrypted]);
}

/** Authorization-Header für einen Push-Dienst (gültig 12 Stunden). */
export function vapidAuthorization(
	endpoint: string,
	keys: VapidKeys,
	subject: string,
	now = Date.now()
): string {
	const pub = unb64(keys.publicKey);
	const key = createPrivateKey({
		key: {
			kty: 'EC',
			crv: 'P-256',
			d: keys.privateKey,
			x: b64(pub.subarray(1, 33)),
			y: b64(pub.subarray(33, 65))
		},
		format: 'jwk'
	});
	const header = b64(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
	const claims = b64(
		Buffer.from(
			JSON.stringify({
				aud: new URL(endpoint).origin,
				exp: Math.floor(now / 1000) + 12 * 60 * 60,
				sub: subject
			})
		)
	);
	const unsigned = `${header}.${claims}`;
	const signature = sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' });
	return `vapid t=${unsigned}.${b64(signature)}, k=${keys.publicKey}`;
}

export type SendOptions = {
	/** Wie lange der Push-Dienst die Nachricht für ein Gerät aufbewahrt (Sekunden) */
	ttl?: number;
	urgency?: 'very-low' | 'low' | 'normal' | 'high';
	/** Gleiche Topics ersetzen sich beim Push-Dienst, solange das Gerät offline ist */
	topic?: string;
	timeoutMs?: number;
};

export async function sendPush(
	target: PushTarget,
	payload: unknown,
	keys: VapidKeys,
	subject: string,
	opts: SendOptions = {}
): Promise<{ status: number }> {
	const body = encryptPayload(Buffer.from(JSON.stringify(payload)), target);
	const headers: Record<string, string> = {
		'Content-Type': 'application/octet-stream',
		'Content-Encoding': 'aes128gcm',
		TTL: String(opts.ttl ?? 24 * 60 * 60),
		Urgency: opts.urgency ?? 'normal',
		Authorization: vapidAuthorization(target.endpoint, keys, subject)
	};
	if (opts.topic) headers.Topic = opts.topic.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
	const res = await fetch(target.endpoint, {
		method: 'POST',
		headers,
		body: new Uint8Array(body),
		signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000)
	});
	await res.body?.cancel();
	return { status: res.status };
}
