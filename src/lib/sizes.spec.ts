import { describe, expect, it } from 'vitest';
import { currentSizes, sizeKindIn, sizesSpeech, sizeValueIn } from './sizes';

describe('Kleidergrößen (P21c)', () => {
	it('erkennt Art und Größe', () => {
		expect(sizeKindIn(['ben', 'hat', 'jetzt', 'schuhgroesse', '32'])).toBe('shoes');
		expect(sizeKindIn(['groesse', 'von', 'ben'])).toBe('clothes');
		expect(sizeKindIn(['ben', 'ist', '134', 'zentimeter', 'gross'])).toBe('height');
		expect(sizeKindIn(['hallo'])).toBeNull();
		expect(sizeValueIn(['schuhgroesse', '32'])).toBe('32');
		expect(sizeValueIn(['groesse', '134', '140'])).toBe('134/140');
		expect(sizeValueIn(['groesse', '134', '150'])).toBe('134');
		expect(sizeValueIn(['groesse', 'xl'])).toBe('XL');
		expect(sizeValueIn(['groesse'])).toBeNull();
	});
	it('liest die aktuellen Größen vor', () => {
		const entries = [
			{ kind: 'shoes', value: '32', day: '2026-10-03' },
			{ kind: 'clothes', value: '134/140', day: '2026-09-01' },
			{ kind: 'shoes', value: '31', day: '2026-04-01' },
			{ kind: 'bogus', value: '1', day: '2026-01-01' }
		];
		expect(currentSizes(entries).shoes?.value).toBe('32');
		expect(sizesSpeech('Ben', entries)).toBe(
			'Ben: Kleidung 134/140 (seit 1.9.2026), Schuhe 32 (seit 3.10.2026).'
		);
		expect(sizesSpeech('Ben', entries, 'shoes')).toBe('Ben: Schuhe 32 (seit 3.10.2026).');
		expect(sizesSpeech('Ben', [], null)).toBe('Für Ben sind noch keine Größen eingetragen.');
		expect(sizesSpeech('Ben', entries, 'head')).toBe(
			'Für Ben ist noch keine Kopf (Mütze/Helm)-Größe eingetragen.'
		);
		expect(sizesSpeech('Ben', [{ kind: 'height', value: '134', day: '2026-12-01' }])).toBe(
			'Ben: Körpergröße 134 Zentimeter (seit 1.12.2026).'
		);
	});
});
