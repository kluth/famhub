import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/** Zufälliges, URL-sicheres Token (256 Bit). Wird nur gehasht gespeichert. */
export function generateToken(): string {
	return randomBytes(32).toString('base64url');
}

/** SHA-256-Hash eines Tokens (hex). Tokens haben genug Entropie, daher reicht ein schneller Hash. */
export function hashToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
	const ba = Buffer.from(a);
	const bb = Buffer.from(b);
	return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Alphabet ohne leicht verwechselbare Zeichen (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Kurzer, gut abtippbarer Code für die Geräte-Kopplung. */
export function generatePairingCode(length = 6): string {
	let code = '';
	for (let i = 0; i < length; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
	return code;
}

/** Normalisiert eine Benutzereingabe des Kopplungscodes (Leerzeichen, Bindestriche, Kleinbuchstaben). */
export function normalizePairingCode(input: string): string {
	return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// OWASP-Empfehlung für Argon2id (m=19 MiB, t=2, p=1)
const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, outputLen: 32, parallelism: 1 };

export function hashSecret(secret: string): Promise<string> {
	return hash(secret, ARGON2_OPTIONS);
}

export async function verifySecret(hashed: string, secret: string): Promise<boolean> {
	try {
		return await verify(hashed, secret);
	} catch {
		return false;
	}
}
