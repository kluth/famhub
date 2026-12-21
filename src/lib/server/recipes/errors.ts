export class RecipeError extends Error {}

/** Der eigentliche Grund hinter „fetch failed“: DNS, Zeitüberschreitung, Zertifikat … */
export function networkReason(e: unknown): string {
	const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } };
	if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'keine Antwort nach 10 s';
	const code = err?.cause?.code;
	const reasons: Record<string, string> = {
		ENOTFOUND: 'Adresse nicht auflösbar (DNS)',
		EAI_AGAIN: 'DNS antwortet nicht',
		ECONNREFUSED: 'Verbindung abgelehnt',
		ECONNRESET: 'Verbindung abgebrochen',
		ETIMEDOUT: 'Zeitüberschreitung beim Verbinden',
		ENETUNREACH: 'Netz nicht erreichbar',
		EHOSTUNREACH: 'Rechner nicht erreichbar',
		UND_ERR_CONNECT_TIMEOUT: 'Zeitüberschreitung beim Verbinden',
		CERT_HAS_EXPIRED: 'Zertifikat abgelaufen',
		UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'Zertifikat nicht prüfbar (Proxy oder Virenscanner?)',
		SELF_SIGNED_CERT_IN_CHAIN: 'Zertifikat nicht prüfbar (Proxy oder Virenscanner?)'
	};
	if (code && reasons[code]) return `${reasons[code]}, ${code}`;
	if (code) return code;
	return err?.cause?.message || err?.message || String(e);
}

export function unreachable(source: string, e: unknown): never {
	const reason = networkReason(e);
	console.warn(`[rezepte] ${source} nicht erreichbar:`, reason, e);
	throw new RecipeError(`${source} ist nicht erreichbar (${reason}).`);
}

export function cleanSteps(text: string): string[] {
	return text
		.split(/\r?\n+/)
		.map((s) =>
			s
				.replace(/^\s*(?:step\s*\d+|schritt\s*\d+|\d+[.)])\s*[:.-]?\s*/i, '')
				.replace(/\s+/g, ' ')
				.trim()
		)
		.filter((s) => s.length > 1)
		.slice(0, 40);
}
