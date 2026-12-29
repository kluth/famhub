import { describe, expect, it } from 'vitest';
import { amountAnswer, cookView, stepDanger, stepMinutes, stepSpeech } from './cooking';
import { dishIngredients } from './recipes/dish';

describe('Kochassistent (P10)', () => {
	it('erkennt gefährliche Schritte', () => {
		expect(stepDanger('Den Backofen auf 200 °C vorheizen.')).toBe('oven');
		expect(stepDanger('Zwiebeln fein würfeln.')).toBe('knife');
		expect(stepDanger('Nudeln in kochendem Wasser garen.')).toBe('stove');
		expect(stepDanger('Mehl und Zucker verrühren.')).toBeNull();
	});
	it('findet Wartezeiten', () => {
		expect(stepMinutes('Im Ofen 20 Minuten backen.')).toBe(20);
		expect(stepMinutes('10–15 Min. ruhen lassen')).toBe(15);
		expect(stepMinutes('1,5 Stunden schmoren')).toBe(90);
		expect(stepMinutes('Bake for 25 minutes')).toBe(25);
		expect(stepMinutes('Alles verrühren')).toBeNull();
	});
	it('rechnet Mengen um', () => {
		const ings = dishIngredients(['500 g Mehl', '2 Eier', '250 ml Milch', 'Salz'], 4, 6);
		expect(amountAnswer(ings, 'Mehl', 6)).toBe('Für 6 Portionen: 750 g Mehl.');
		expect(amountAnswer(ings, 'Eier', 6)).toBe('Für 6 Portionen: 3 Eier.');
		expect(amountAnswer(ings, 'Zucker', 6)).toBe('Zucker steht nicht in den Zutaten.');
	});
	it('sperrt im Kinder-Kochmodus', () => {
		const steps = ['Mehl verrühren.', 'Den Backofen auf 180 °C vorheizen.', '25 Minuten backen.'];
		const v = cookView(steps, 1, true, []);
		expect(v.locked).toBe(true);
		expect(stepSpeech(v)).toBe(
			'Schritt 2 von 3: Hier ist ein Backofen im Spiel – hol bitte einen Erwachsenen. Der sagt dann „Ich helfe“.'
		);
		expect(cookView(steps, 1, true, [1]).locked).toBe(false);
		expect(cookView(steps, 1, false, []).locked).toBe(false);
		expect(stepSpeech(cookView(steps, 0, false, []))).toBe('Schritt 1 von 3: Mehl verrühren.');
		expect(stepSpeech(cookView(steps, 2, false, []))).toBe(
			'Schritt 3 von 3: 25 Minuten backen. Sag „Timer 25 Minuten“, wenn es losgeht. Das ist der letzte Schritt.'
		);
		expect(cookView(steps, 9, false, []).step).toBe(2);
	});
});
