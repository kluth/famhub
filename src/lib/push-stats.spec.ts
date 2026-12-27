import { describe, expect, it } from 'vitest';
import { quota, quotaText } from './push-stats';

describe('Push-Quote', () => {
	it('bewertet erst ab genug Mitteilungen', () => {
		expect(quota({ kind: 'waste', sent: 3, opened: 0 })).toEqual({ rate: 0, low: false });
		expect(quota({ kind: 'waste', sent: 12, opened: 0 })).toEqual({ rate: 0, low: true });
		expect(quota({ kind: 'waste', sent: 10, opened: 4 }).low).toBe(false);
		expect(quota({ kind: 'waste', sent: 0, opened: 2 })).toEqual({ rate: null, low: false });
	});
	it('Text', () => {
		expect(quotaText({ kind: 'chores', sent: 20, opened: 5 })).toBe('5 von 20 geöffnet (25 %)');
		expect(quotaText({ kind: 'chores', sent: 2, opened: 9 })).toBe('9 von 2 geöffnet (100 %)');
	});
});
