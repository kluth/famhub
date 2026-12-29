import { describe, expect, it } from 'vitest';
import { findStay, nightPlan, nights, type Bed, type Stay } from './sleepover.js';

const beds: Bed[] = [
	{ id: 'g', name: 'Gästezimmer', places: 2 },
	{ id: 's', name: 'Sofa', places: 1 }
];
const oma: Stay = { id: '1', guest: 'Oma', bedId: 'g', arrive: '2027-12-22', depart: '2027-12-26' };
const onkel: Stay = {
	id: '2',
	guest: 'Onkel Tom',
	bedId: 's',
	arrive: '2027-12-25',
	depart: '2027-12-26'
};
const tante: Stay = {
	id: '3',
	guest: 'Tante Eva',
	bedId: 's',
	arrive: '2027-12-25',
	depart: '2027-12-27'
};

describe('Übernachtungsplan', () => {
	it('Nächte gehören zum Anreisetag', () => {
		expect(nights(oma)).toEqual(['2027-12-22', '2027-12-23', '2027-12-24', '2027-12-25']);
		expect(nights({ arrive: '2027-12-22', depart: '2027-12-22' })).toEqual([]);
	});
	it('zeigt Überbelegung und Gäste ohne Platz', () => {
		const plan = nightPlan(
			beds,
			[oma, onkel, tante, { ...tante, id: '4', guest: 'Ida', bedId: null }],
			'2027-12-23'
		);
		expect(plan.map((n) => n.date)).toEqual([
			'2027-12-23',
			'2027-12-24',
			'2027-12-25',
			'2027-12-26'
		]);
		const xmas = plan[2];
		expect(xmas.beds.find((b) => b.bedId === 's')).toMatchObject({
			guests: ['Onkel Tom', 'Tante Eva'],
			over: true
		});
		expect(xmas.beds.find((b) => b.bedId === 'g')).toMatchObject({ guests: ['Oma'], over: false });
		expect(xmas.unplaced).toEqual(['Ida']);
		expect(plan[3].beds.find((b) => b.bedId === 'g')?.guests).toEqual([]);
	});
	it('findet den Besuch per Name', () => {
		expect(findStay([oma, onkel], 'oma', '2027-12-20')?.id).toBe('1');
		expect(findStay([oma, onkel], 'Tom', '2027-12-20')?.id).toBe('2');
		expect(findStay([oma], 'Oma', '2027-12-26')).toBeNull();
		expect(findStay([oma], 'Opa', '2027-12-20')).toBeNull();
		expect(findStay([onkel, tante], 'tante eva', '2027-12-20')?.id).toBe('3');
	});
});
