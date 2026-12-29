import { describe, expect, it } from 'vitest';
import { clockLabel, cookPlan, courseAllergens, courseWarnings, type Course } from './feast.js';

const course = (o: Partial<Course>): Course => ({
	id: 'x',
	course: 'Hauptgang',
	dish: '',
	contains: [],
	readyAt: null,
	cookMinutes: null,
	ovenMinutes: null,
	ovenTemp: null,
	...o
});

describe('Festmenü: Allergene', () => {
	it('aus dem Namen und von Hand', () => {
		expect(courseAllergens({ dish: 'Nudelauflauf mit Käse', contains: ['Ei'] })).toEqual([
			'Milch',
			'Gluten',
			'Ei'
		]);
		expect(courseAllergens({ dish: 'Rinderbraten', contains: [] })).toEqual([]);
	});
	it('Warnungen je Esser', () => {
		const people = [
			{ name: 'Lina', allergens: ['Nüsse'] },
			{ name: 'Gast Max', allergens: ['Milch', 'Ei'] },
			{ name: 'Papa', allergens: [] }
		];
		expect(courseWarnings(['Milch', 'Ei', 'Gluten'], people)).toEqual(['Gast Max: Milch, Ei']);
		expect(courseWarnings([], people)).toEqual([]);
	});
});

describe('Garplan rückwärts', () => {
	it('Uhrzeiten auch an Vortagen', () => {
		expect(clockLabel(17 * 60 + 5)).toBe('17:05');
		expect(clockLabel(-6 * 60)).toBe('Vortag 18:00');
		expect(clockLabel(-1440 - 60)).toBe('2 Tage vorher 23:00');
		expect(clockLabel(1440 + 30)).toBe('+1 00:30');
	});
	it('Schritte und Ofen-Konflikte', () => {
		const plan = cookPlan([
			course({
				dish: 'Braten',
				readyAt: '18:00',
				cookMinutes: 180,
				ovenMinutes: 120,
				ovenTemp: 160
			}),
			course({ dish: 'Gratin', readyAt: '18:00', cookMinutes: 60, ovenMinutes: 45, ovenTemp: 200 }),
			course({ dish: 'Rotkohl', readyAt: '18:00', cookMinutes: 1440 }),
			course({ dish: 'Brot', readyAt: '17:00', cookMinutes: 30, ovenMinutes: 30, ovenTemp: 160 }),
			course({ dish: 'Salat' })
		]);
		expect(plan.steps.map((s) => `${s.label} ${s.text}`)).toEqual([
			'Vortag 18:00 Rotkohl anfangen',
			'15:00 Braten anfangen',
			'16:00 Braten in den Ofen bei 160°',
			'16:30 Brot in den Ofen bei 160°',
			'17:00 Brot servieren',
			'17:00 Gratin anfangen',
			'17:15 Gratin in den Ofen bei 200°',
			'18:00 Braten servieren',
			'18:00 Gratin servieren',
			'18:00 Rotkohl servieren'
		]);
		expect(plan.clashes).toEqual([{ a: 'Braten', b: 'Gratin', from: '17:15', to: '18:00' }]);
	});
	it('nur Ofen: kein eigener Anfang', () => {
		const plan = cookPlan([
			course({ dish: 'Pizza', readyAt: '19:00', cookMinutes: 20, ovenMinutes: 20 })
		]);
		expect(plan.steps.map((s) => s.text)).toEqual(['Pizza in den Ofen', 'Pizza servieren']);
		expect(cookPlan([course({ course: 'Suppe', readyAt: '12:00' })]).steps[0].text).toBe(
			'Suppe servieren'
		);
	});
});
