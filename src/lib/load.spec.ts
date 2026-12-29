import { describe, expect, it } from 'vitest';
import { loadSummary, type LoadItem } from './load.js';

function item(day: string, kind: LoadItem['kind'], label: string = kind): LoadItem {
	return { day, kind, label };
}

describe('Belastungs-Überblick', () => {
	it('zählt je Elternteil und erkennt Schieflage', () => {
		const mama = {
			id: 'm',
			name: 'Mama',
			items: [
				item('2027-12-13', 'event'),
				item('2027-12-13', 'ride', 'Ida abholen'),
				item('2027-12-14', 'ride', 'Ben bringen'),
				item('2027-12-15', 'event'),
				item('2027-12-15', 'due'),
				item('2027-12-16', 'event')
			]
		};
		const papa = { id: 'p', name: 'Papa', items: [item('2027-12-15', 'event')] };
		const s = loadSummary([mama, papa]);
		expect(s.total).toBe(7);
		expect(s.parents[0]).toMatchObject({ events: 3, rides: 2, dues: 1, total: 6 });
		expect(s.heavy).toBe('m');
		expect(s.handover).toEqual([
			{ day: '2027-12-13', label: 'Ida abholen', to: 'Papa' },
			{ day: '2027-12-14', label: 'Ben bringen', to: 'Papa' }
		]);
	});
	it('ausgeglichen oder wenig: kein Hinweis', () => {
		const a = {
			id: 'a',
			name: 'A',
			items: [item('d', 'event'), item('d', 'event'), item('d', 'ride')]
		};
		const b = {
			id: 'b',
			name: 'B',
			items: [item('d', 'event'), item('d', 'event'), item('d', 'ride')]
		};
		expect(loadSummary([a, b]).heavy).toBeNull();
		expect(loadSummary([a, { ...b, items: [] }]).heavy).toBeNull();
		expect(loadSummary([a]).heavy).toBeNull();
		expect(loadSummary([]).total).toBe(0);
	});
});
