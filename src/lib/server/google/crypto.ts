import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { GOOGLE_CLIENT_SECRET } from '$app/env/private';

/**
 * Refresh-Tokens werden mit AES-256-GCM verschlüsselt gespeichert. Der Schlüssel wird aus dem
 * Client-Secret abgeleitet: Ein Datenbank-Dump allein reicht so nicht, um auf Kalender zuzugreifen.
 */
function key() {
	if (!GOOGLE_CLIENT_SECRET) throw new Error('GOOGLE_CLIENT_SECRET fehlt');
	return createHash('sha256').update(`famhub-token-key:${GOOGLE_CLIENT_SECRET}`).digest();
}

export function encryptToken(plain: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key(), iv);
	const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	return ['v1', iv, cipher.getAuthTag(), data]
		.map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
		.join('.');
}

export function decryptToken(sealed: string): string {
	const [version, iv, tag, data] = sealed.split('.');
	if (version !== 'v1' || !iv || !tag || !data) throw new Error('Unbekanntes Token-Format');
	const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
	decipher.setAuthTag(Buffer.from(tag, 'base64url'));
	return Buffer.concat([
		decipher.update(Buffer.from(data, 'base64url')),
		decipher.final()
	]).toString('utf8');
}
