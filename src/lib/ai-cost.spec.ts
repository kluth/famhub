import { describe, expect, it } from 'vitest';
import {
	capReached,
	costMicros,
	expiryStage,
	fallbackModel,
	formatUsd,
	tokenExpiry,
	usageMonth
} from './ai-cost';

describe('KI-Kosten', () => {
	it('rechnet Tokens in Millionstel-Dollar', () => {
		// 1000 Eingabe × 4 $ + 200 Ausgabe × 20 $ je Million = 0,004 + 0,004 $
		expect(costMicros('claude-opus-5-6', { input_tokens: 1000, output_tokens: 200 })).toBe(8000);
		expect(
			costMicros('claude-haiku-5-5', {
				input_tokens: 10,
				output_tokens: 10,
				cache_read_input_tokens: 1000,
				cache_creation_input_tokens: 100
			})
		).toBe(Math.ceil(10 * 0.1 + 10 * 0.5 + 1000 * 0.01 + 100 * 0.125));
	});
	it('unbekanntes Modell wird teuer geschätzt', () => {
		expect(costMicros('claude-neu', { input_tokens: 1000 })).toBe(10_000);
	});
	it('Monatsgrenze', () => {
		expect(capReached(4_999_999, 500)).toBe(false);
		expect(capReached(5_000_000, 500)).toBe(true);
		expect(capReached(99_000_000, null)).toBe(false);
		expect(capReached(99_000_000, 0)).toBe(false);
	});
	it('Dollar deutsch', () => {
		expect(formatUsd(0)).toBe('0,00 $');
		expect(formatUsd(4200)).toBe('unter 0,01 $');
		expect(formatUsd(420_000)).toBe('0,42 $');
		expect(formatUsd(12_340_000)).toBe('12 $');
	});
	it('Monat in UTC', () => {
		expect(usageMonth(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12');
	});
	it('Token gilt ein Jahr, Erinnerung 14 und 3 Tage vorher', () => {
		const saved = new Date('2026-01-01T00:00:00Z');
		const end = tokenExpiry(saved);
		expect(end.toISOString()).toBe('2027-01-01T00:00:00.000Z');
		expect(expiryStage(end, new Date('2026-12-01T00:00:00Z'))).toBeNull();
		expect(expiryStage(end, new Date('2026-12-20T00:00:00Z'))).toBe('14');
		expect(expiryStage(end, new Date('2026-12-30T00:00:00Z'))).toBe('3');
		expect(expiryStage(end, new Date('2027-01-02T00:00:00Z'))).toBe('over');
	});
	it('Ausweichmodell', () => {
		expect(fallbackModel('claude-opus-5-6')).toBe('claude-sonnet-5-6');
		expect(fallbackModel('claude-sonnet-5-6')).toBe('claude-haiku-5-5');
		expect(fallbackModel('claude-haiku-5-5')).toBe('claude-sonnet-5-6');
	});
});
