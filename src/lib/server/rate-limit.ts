/**
 * Einfacher In-Memory-Rate-Limiter (Fixed Window).
 * Reicht für eine einzelne Server-Instanz; bei mehreren Instanzen müsste er in die DB/Redis.
 */
export class RateLimiter {
	private hits = new Map<string, { count: number; resetAt: number }>();

	constructor(
		private readonly max: number,
		private readonly windowMs: number
	) {}

	/** Zählt einen Versuch. Gibt false zurück, wenn das Limit überschritten ist. */
	consume(key: string, now = Date.now()): boolean {
		const entry = this.hits.get(key);
		if (!entry || entry.resetAt <= now) {
			this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
			this.prune(now);
			return true;
		}
		entry.count++;
		return entry.count <= this.max;
	}

	/** Anzahl gemerkter Schlüssel (für Tests und Überwachung) */
	get size() {
		return this.hits.size;
	}

	reset(key: string) {
		this.hits.delete(key);
	}

	/** Einen gezählten Versuch zurücknehmen (z. B. nach erfolgreicher Anmeldung). */
	refund(key: string, now = Date.now()) {
		const entry = this.hits.get(key);
		if (entry && entry.resetAt > now && entry.count > 0) entry.count--;
	}

	private prune(now: number) {
		if (this.hits.size < 10_000) return;
		for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
	}
}

/** Fehlgeschlagene Login- und Registrierungsversuche: 10 pro 15 Minuten je IP. */
export const authLimiter = new RateLimiter(10, 15 * 60 * 1000);
/** Eingabe von Kopplungscodes: 20 pro 15 Minuten je Benutzer. */
export const pairingLimiter = new RateLimiter(20, 15 * 60 * 1000);

/**
 * IP-Adresse für Rate-Limits. Hinter Cloudflare kommt sie aus `ADDRESS_HEADER`.
 * Fehlt der Header (Zugriff direkt im Heimnetz), teilen sich diese Anfragen einen
 * gemeinsamen Zähler, statt mit einem Fehler abzubrechen.
 */
export function clientAddress(event: { getClientAddress(): string }): string {
	try {
		return event.getClientAddress();
	} catch {
		return 'ohne-adresse';
	}
}
