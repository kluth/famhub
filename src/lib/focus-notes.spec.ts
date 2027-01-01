import { describe, expect, it } from 'vitest';
import { focus, focusItems, type FocusInput } from './focus';

/** Morgen-Erinnerungen im Fokus (eigene Datei, damit focus.spec.ts für Stryker unverändert bleibt) */
const t = (hhmm: string) => new Date(`2026-03-10T${hhmm}:00+01:00`);

function input(now: string, extra: Partial<FocusInput> = {}): FocusInput {
	return {
		now: t(now),
		timeZone: 'Europe/Berlin',
		today: '2026-03-10',
		tomorrow: '2026-03-11',
		members: [
			{ id: 'lina', displayName: 'Lina' },
			{ id: 'mama', displayName: 'Mama' }
		],
		events: [],
		waste: null,
		pickups: [],
		meal: null,
		special: [],
		chores: { total: 0, open: [] },
		jar: null,
		...extra
	};
}

const keys = (i: FocusInput) => focusItems(i).map((x) => x.key);

describe('Fokus: Morgen-Erinnerungen', () => {
	it('Morgen-Erinnerungen: morgens weit vorn, nachmittags ruhig, abends weg', () => {
		const notes = [
			{ id: 'a', memberId: 'mama', text: 'Arzt anrufen', icon: '📞' },
			{ id: 'b', memberId: null, text: 'Bio-Tonne raus', icon: '🗑️' }
		];
		const morning = focus(input('07:10', { notes }));
		expect(morning.hero).toMatchObject({
			key: 'note:a',
			eyebrow: 'Nicht vergessen',
			title: 'Arzt anrufen',
			detail: 'Mama',
			memberIds: ['mama'],
			tone: 'warn'
		});
		expect(focusItems(input('07:10', { notes })).find((i) => i.key === 'note:b')).toMatchObject({
			detail: 'Für alle',
			memberIds: [],
			score: 88
		});
		expect(focusItems(input('15:00', { notes })).find((i) => i.key === 'note:a')).toMatchObject({
			tone: 'info',
			score: 32
		});
		expect(keys(input('20:30', { notes }))).not.toContain('note:a');
	});
});
