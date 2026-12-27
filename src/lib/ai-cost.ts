/**
 * Was eine KI-Anfrage mit dem Anthropic-Schlüssel kostet (Listenpreise in US-Dollar je
 * Million Tokens). Abos (Claude, ChatGPT, Gemini) kosten pro Anfrage nichts extra.
 */

type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

/** Dollar je Million Tokens; Schreiben in den Zwischenspeicher kostet das 1,25-Fache */
export const AI_PRICES: Record<string, Price> = {
	'claude-opus-5-6': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
	'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
	'claude-sonnet-5-6': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
	'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
	'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
	'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 }
};

/** Unbekanntes Modell (z. B. ein Ausweichmodell): lieber zu teuer schätzen als zu billig */
const UNKNOWN: Price = { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 };

export type AiUsageTokens = {
	input_tokens?: number | null;
	output_tokens?: number | null;
	cache_read_input_tokens?: number | null;
	cache_creation_input_tokens?: number | null;
};

/** Kosten in Millionstel-Dollar (ganzzahlig, aufgerundet) */
export function costMicros(model: string, usage: AiUsageTokens): number {
	const p = AI_PRICES[model] ?? UNKNOWN;
	// Preis je Million Tokens = Millionstel-Dollar je Token
	const micros =
		(usage.input_tokens ?? 0) * p.input +
		(usage.output_tokens ?? 0) * p.output +
		(usage.cache_read_input_tokens ?? 0) * p.cacheRead +
		(usage.cache_creation_input_tokens ?? 0) * p.cacheWrite;
	return Math.ceil(micros);
}

/** Ist die Monatsgrenze erreicht? null/0 = keine Grenze */
export function capReached(spentMicros: number, capCents: number | null): boolean {
	if (!capCents || capCents <= 0) return false;
	return spentMicros >= capCents * 10_000;
}

/** „0,42 $“ – deutsch formatiert, ab 10 $ ohne Cent */
export function formatUsd(micros: number): string {
	const dollars = micros / 1_000_000;
	if (dollars > 0 && dollars < 0.01) return 'unter 0,01 $';
	return `${dollars.toLocaleString('de-DE', {
		minimumFractionDigits: dollars >= 10 ? 0 : 2,
		maximumFractionDigits: dollars >= 10 ? 0 : 2
	})} $`;
}

/** Monat (UTC) als JJJJ-MM */
export function usageMonth(now: Date): string {
	return now.toISOString().slice(0, 7);
}

/** Ein Claude-Abo-Token aus `claude setup-token` gilt ein Jahr */
export const CLAUDE_TOKEN_DAYS = 365;

export function tokenExpiry(savedAt: Date): Date {
	return new Date(savedAt.getTime() + CLAUDE_TOKEN_DAYS * 24 * 60 * 60 * 1000);
}

/** Erinnerungsstufe: 14 Tage vorher, 3 Tage vorher, abgelaufen – sonst null */
export function expiryStage(expiry: Date, now: Date): '14' | '3' | 'over' | null {
	const days = (expiry.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
	if (days <= 0) return 'over';
	if (days <= 3) return '3';
	if (days <= 14) return '14';
	return null;
}

/** Ausweichmodell, wenn das gewählte nicht (mehr) nutzbar ist */
export function fallbackModel(model: string): string {
	if (model.startsWith('claude-opus')) return 'claude-sonnet-5-6';
	if (model.startsWith('claude-sonnet')) return 'claude-haiku-5-5';
	return 'claude-sonnet-5-6';
}
