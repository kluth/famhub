import { describe, expect, it } from 'vitest';
import { ENROLL_STEPS, HINTS, checkShot } from './quality';

const shot = (box: [number, number, number, number], score = 0.95) => ({
	box,
	score,
	width: 640,
	height: 480
});

describe('checkShot', () => {
	it('mittig, groß genug und scharf', () => {
		expect(checkShot(shot([240, 140, 160, 200]))).toEqual({ ok: true });
	});
	it('kein Gesicht', () => {
		expect(checkShot(null)).toEqual({ ok: false, hint: 'none' });
		expect(checkShot({ box: [0, 0, 10, 10], score: 1, width: 0, height: 480 })).toEqual({
			ok: false,
			hint: 'none'
		});
	});
	it('zu klein → näher kommen', () => {
		expect(checkShot(shot([300, 200, 70, 100]))).toEqual({ ok: false, hint: 'closer' });
		// genau an der Grenze reicht es
		expect(checkShot(shot([280, 200, 640 * 0.12, 100])).ok).toBe(true);
	});
	it('am Rand → in die Mitte', () => {
		expect(checkShot(shot([0, 140, 120, 200]))).toEqual({ ok: false, hint: 'center' });
		expect(checkShot(shot([240, 0, 160, 40]))).toEqual({ ok: false, hint: 'center' });
	});
	it('unsicher → still halten', () => {
		expect(checkShot(shot([240, 140, 160, 200], 0.5))).toEqual({ ok: false, hint: 'blurry' });
		expect(checkShot(shot([240, 140, 160, 200], 0.75)).ok).toBe(true);
	});
	it('jeder Hinweis hat einen Text, fünf Schritte zum Einlernen', () => {
		expect(Object.keys(HINTS).sort()).toEqual(['blurry', 'center', 'closer', 'none']);
		expect(ENROLL_STEPS).toHaveLength(5);
	});
});
