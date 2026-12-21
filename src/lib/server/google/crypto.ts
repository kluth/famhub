import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { initSetting } from '../settings.js';
import { getGoogleConfig } from './config.js';

/**
 * Refresh-Tokens werden mit AES-256-GCM verschlüsselt gespeichert.
 *
 * v2: zufälliger Schlüssel des Servers (server_settings). Unabhängig vom Client-Secret,
 *     damit ein neues Secret nicht alle Verbindungen kappt.
 * v1: älteres Format, Schlüssel aus dem Client-Secret abgeleitet. Wird noch gelesen und
 *     beim nächsten Abgleich auf v2 umgeschlüsselt.
 */

export class TokenKeyError extends Error {}

const KEY_SETTING = 'google_token_key';

export function sealWith(key: Buffer, version: string, plain: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key, iv);
	const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	return [version, iv, cipher.getAuthTag(), data]
		.map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
		.join('.');
}

export function openWith(key: Buffer, sealed: string): string {
	const [, iv, tag, data] = sealed.split('.');
	if (!iv || !tag || !data) throw new TokenKeyError('Unbekanntes Token-Format');
	try {
		const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
		decipher.setAuthTag(Buffer.from(tag, 'base64url'));
		return Buffer.concat([
			decipher.update(Buffer.from(data, 'base64url')),
			decipher.final()
		]).toString('utf8');
	} catch {
		throw new TokenKeyError('Token lässt sich nicht entschlüsseln');
	}
}

export function legacyKey(clientSecret: string) {
	return createHash('sha256').update(`famhub-token-key:${clientSecret}`).digest();
}

let keyPromise: Promise<Buffer> | null = null;

function serverKey(): Promise<Buffer> {
	keyPromise ??= initSetting(KEY_SETTING, randomBytes(32).toString('base64url'))
		.then((value) => Buffer.from(value, 'base64url'))
		.catch((e: unknown) => {
			keyPromise = null;
			throw e;
		});
	return keyPromise;
}

export async function encryptToken(plain: string): Promise<string> {
	return sealWith(await serverKey(), 'v2', plain);
}

/** Muss das Token mit dem aktuellen Schlüssel neu verschlüsselt werden? */
export function isLegacyToken(sealed: string) {
	return sealed.startsWith('v1.');
}

export async function decryptToken(sealed: string): Promise<string> {
	const version = sealed.split('.')[0];
	if (version === 'v2') return openWith(await serverKey(), sealed);
	if (version === 'v1') {
		const config = await getGoogleConfig();
		if (!config) throw new TokenKeyError('Kein Google-Zugang eingerichtet');
		return openWith(legacyKey(config.clientSecret), sealed);
	}
	throw new TokenKeyError('Unbekanntes Token-Format');
}
