import { describe, expect, it } from 'vitest';
import { cancelEnroll, pendingEnroll, requestEnroll, takeEnroll } from './enroll';

const lina = { id: 'lina', displayName: 'Lina' };

describe('Einlernen am Tablet', () => {
	it('Anfrage gilt fünf Minuten für genau ein Tablet', () => {
		const r = requestEnroll('tab-1', lina, 'face', 1000);
		expect(pendingEnroll('tab-1', 1000)).toMatchObject({
			memberId: 'lina',
			name: 'Lina',
			kind: 'face'
		});
		expect(pendingEnroll('tab-2', 1000)).toBeNull();
		expect(pendingEnroll('tab-1', r.expires - 1)).not.toBeNull();
		expect(pendingEnroll('tab-1', r.expires)).toBeNull();
		// verfallen = weg
		expect(pendingEnroll('tab-1', 1000)).toBeNull();
	});

	it('wird mit dem richtigen Token genau einmal abgeholt', () => {
		const r = requestEnroll('tab-1', lina, 'voice', 1000);
		expect(takeEnroll('tab-1', 'falsch', 1000)).toBeNull();
		expect(takeEnroll('tab-1', r.token, 1000)).toMatchObject({ kind: 'voice' });
		expect(takeEnroll('tab-1', r.token, 1000)).toBeNull();
	});

	it('eine neue Anfrage ersetzt die alte, Abbrechen löscht sie', () => {
		const first = requestEnroll('tab-1', lina, 'face', 1000);
		const second = requestEnroll('tab-1', { id: 'ben', displayName: 'Ben' }, 'face', 1000);
		expect(takeEnroll('tab-1', first.token, 1000)).toBeNull();
		expect(pendingEnroll('tab-1', 1000)?.token).toBe(second.token);
		cancelEnroll('tab-1');
		expect(pendingEnroll('tab-1', 1000)).toBeNull();
	});
});
