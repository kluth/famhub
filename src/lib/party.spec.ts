import { describe, expect, it } from 'vitest';
import { favorsCount, parseSchedule, partySpeech, partySummary, rsvpNotice } from './party';

const g = (name: string, rsvp: string, extra: Partial<Record<string, string>> = {}) => ({
	name,
	rsvp,
	allergies: extra.allergies ?? null,
	pickupBy: extra.pickupBy ?? null,
	pickupAt: null,
	ride: null
});

describe('Fest-Planer (P11)', () => {
	it('liest den Ablauf', () => {
		expect(parseSchedule('16:30 Kuchen\n15.00 Uhr – Ankommen\nSchatzsuche\n25:00 Quatsch')).toEqual(
			[
				{ time: '15:00', what: 'Ankommen' },
				{ time: '16:30', what: 'Kuchen' },
				{ time: null, what: 'Schatzsuche' },
				{ time: null, what: '25:00 Quatsch' }
			]
		);
	});
	it('fasst Zusagen, Allergien und Abholer zusammen', () => {
		const guests = [
			g('Emma', 'yes', { allergies: 'Nüsse', pickupBy: 'Mutter 18 Uhr' }),
			g('Paul', 'yes'),
			g('Tim', 'no', { allergies: 'Laktose' }),
			g('Lea', 'open'),
			g('Mo', 'maybe', { allergies: 'Gluten' })
		];
		const s = partySummary(guests);
		expect(s.yes).toEqual(['Emma', 'Paul']);
		expect(s.no).toEqual(['Tim']);
		expect(s.open).toEqual(['Lea', 'Mo']);
		expect(s.allergies).toEqual(['Nüsse (Emma)', 'Gluten (Mo)']);
		expect(s.noPickup).toEqual(['Paul']);
		expect(favorsCount(guests)).toBe(4);
		expect(partySpeech('Bens Geburtstag', 'am Samstag', guests)).toBe(
			'Bens Geburtstag am Samstag: Es kommen Emma und Paul. Abgesagt: Tim. Offen: Lea und Mo. Achtung: Nüsse (Emma) und Gluten (Mo).'
		);
		expect(partySpeech('Fest', 'heute', [])).toBe('Fest heute: Noch sind keine Gäste eingetragen.');
	});
	it('meldet Zusagen', () => {
		expect(rsvpNotice('Emma', 'yes', 'Bens Geburtstag')).toBe('Emma kommt zu „Bens Geburtstag“.');
		expect(rsvpNotice('Tim', 'no', 'Fest')).toBe('Tim kann nicht zu „Fest“ kommen.');
	});
});
