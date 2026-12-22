import { describe, expect, it } from 'vitest';
import {
	fullNotice,
	isFull,
	JAR_MARBLES,
	jarPercent,
	jarSentence,
	jarShare,
	jarText,
	marbles
} from './jar.js';

describe('Familien-Glas', () => {
	it('berechnet den Füllstand begrenzt auf 0 bis 1', () => {
		expect(jarShare({ goal: 100, progress: 25 })).toBe(0.25);
		expect(jarShare({ goal: 100, progress: 150 })).toBe(1);
		expect(jarShare({ goal: 100, progress: -5 })).toBe(0);
		expect(jarShare({ goal: 0, progress: 10 })).toBe(0);
		expect(jarPercent({ goal: 3, progress: 2 })).toBe(66);
	});

	it('ist voll ab dem Ziel', () => {
		expect(isFull({ goal: 50, progress: 49 })).toBe(false);
		expect(isFull({ goal: 50, progress: 50 })).toBe(true);
		expect(isFull({ goal: 0, progress: 0 })).toBe(false);
	});

	it('sagt, wie viel noch fehlt', () => {
		expect(jarText({ goal: 50, progress: 49 })).toBe('noch 1 Punkt');
		expect(jarText({ goal: 50, progress: 20 })).toBe('noch 30 Punkte');
		expect(jarText({ goal: 50, progress: 50 })).toBe('Voll!');
		expect(jarText({ goal: 50, progress: 70 })).toBe('Voll!');
	});

	it('legt Murmeln reihenweise von unten ins Glas', () => {
		expect(marbles({ goal: 100, progress: 0 })).toEqual([]);
		const half = marbles({ goal: 100, progress: 50 });
		expect(half).toHaveLength(JAR_MARBLES / 2);
		expect(marbles({ goal: 100, progress: 500 })).toHaveLength(JAR_MARBLES);
		expect(half[0]).toEqual({ x: 20, y: 112, tone: 0 });
		expect(half[5]).toEqual({ x: 75, y: 112, tone: 0 });
		// zweite Reihe versetzt und höher
		expect(half[6]).toEqual({ x: 24, y: 101.5, tone: 0 });
		expect(half[7]).toEqual({ x: 35, y: 101.5, tone: 2 });
		expect(new Set(half.map((m) => m.tone)).size).toBeGreaterThan(2);
		for (const m of marbles({ goal: 1, progress: 1 })) {
			expect(m.x - 5).toBeGreaterThanOrEqual(14);
			expect(m.x + 5).toBeLessThanOrEqual(86);
			expect(m.y - 5).toBeGreaterThan(22);
		}
		expect(marbles({ goal: 10, progress: 10 }, 3)).toHaveLength(3);
	});

	it('formuliert Benachrichtigung und Sprachantwort', () => {
		expect(fullNotice('Pizzaabend', '🍕')).toEqual({
			title: '🍕 Das Familien-Glas ist voll!',
			body: 'Ihr habt es zusammen geschafft: Pizzaabend. Viel Spaß!'
		});
		expect(jarSentence({ title: 'Pizzaabend', goal: 100, progress: 40 })).toBe(
			'Im Familien-Glas sind 40 von 100 Punkten. Noch 60 bis Pizzaabend.'
		);
		expect(jarSentence({ title: 'Pizzaabend', goal: 100, progress: 100 })).toBe(
			'Das Familien-Glas ist voll! Es gibt Pizzaabend.'
		);
	});
});
