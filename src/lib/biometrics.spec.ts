import { describe, expect, it } from 'vitest';
import {
	correctionProbe,
	MIN_SAMPLES,
	THRESHOLDS,
	cosine,
	identify,
	isVector,
	limitsFor,
	noMatchText,
	parseLevel,
	parseVectors,
	personScore
} from './biometrics';

/** Vektor in Richtung `base`, um `noise` in Richtung einer zweiten Achse gekippt */
function vec(base: number, noise = 0, size = 8, other = (base + 1) % size): number[] {
	const v = new Array<number>(size).fill(0);
	v[base] = 1;
	v[other] += noise;
	return v;
}

const normal = THRESHOLDS.face.normal;

describe('cosine', () => {
	it('gleiche Richtung 1, senkrecht 0, entgegengesetzt -1', () => {
		expect(cosine([1, 0], [3, 0])).toBeCloseTo(1);
		expect(cosine([1, 0], [0, 2])).toBeCloseTo(0);
		expect(cosine([1, 1], [-1, -1])).toBeCloseTo(-1);
	});
	it('unpassende oder leere Vektoren ergeben 0', () => {
		expect(cosine([1, 0], [1, 0, 0])).toBe(0);
		expect(cosine([], [])).toBe(0);
		expect(cosine([0, 0], [1, 0])).toBe(0);
		expect(cosine([1, 0], [0, 0])).toBe(0);
	});
});

describe('Vektoren prüfen', () => {
	it('verlangt Länge, endliche Zahlen und nicht nur Nullen', () => {
		expect(isVector([1, 2, 3], 3)).toBe(true);
		expect(isVector([1, 2], 3)).toBe(false);
		expect(isVector([1, Number.NaN, 3], 3)).toBe(false);
		expect(isVector([1, Infinity, 3], 3)).toBe(false);
		expect(isVector([1, '2', 3], 3)).toBe(false);
		expect(isVector([0, 0, 0], 3)).toBe(false);
		expect(isVector('abc', 3)).toBe(false);
	});
	it('parseVectors behält nur gültige und begrenzt die Anzahl', () => {
		const ok = new Array<number>(256).fill(0.1);
		expect(parseVectors([ok, [1, 2], ok, 'x'], 'voice')).toHaveLength(2);
		expect(parseVectors([ok, ok, ok], 'voice', 2)).toHaveLength(2);
		expect(parseVectors({ length: 2 }, 'voice')).toEqual([]);
		expect(parseVectors([ok], 'face')).toEqual([]);
	});
});

describe('personScore', () => {
	it('zählt den Schnitt der besten drei Treffer', () => {
		const probe = [vec(0)];
		const samples = [vec(0), vec(0), vec(0), vec(1), vec(1)];
		expect(personScore(probe, samples)).toBeCloseTo(1);
		// zwei Treffer 1, einer 0 → 2/3
		expect(personScore(probe, [vec(0), vec(0), vec(1)])).toBeCloseTo(2 / 3);
	});
	it('ohne Aufnahmen 0', () => {
		expect(personScore([], [vec(0)])).toBe(0);
		expect(personScore([vec(0)], [])).toBe(0);
	});
});

describe('identify', () => {
	const lina = { memberId: 'lina', samples: [vec(0, 0.1), vec(0, 0.2), vec(0)] };
	const ben = { memberId: 'ben', samples: [vec(3, 0.1), vec(3), vec(3, 0.2)] };

	it('erkennt die passende Person', () => {
		const r = identify([vec(0, 0.15)], [lina, ben], normal);
		expect(r).toMatchObject({ ok: true, memberId: 'lina' });
		if (r.ok) expect(r.score).toBeGreaterThan(0.95);
	});

	it('Fremde werden nicht erkannt', () => {
		expect(identify([vec(6)], [lina, ben], normal)).toMatchObject({ ok: false, reason: 'unknown' });
	});

	it('zu ähnliche Personen: lieber nachfragen', () => {
		const twin = { memberId: 'tom', samples: [vec(0, 0.12), vec(0, 0.18), vec(0, 0.05)] };
		expect(identify([vec(0, 0.15)], [lina, twin], normal)).toMatchObject({
			ok: false,
			reason: 'unsure'
		});
	});

	it('Personen mit zu wenig Aufnahmen zählen nicht', () => {
		const few = { memberId: 'mia', samples: [vec(6)] };
		expect(MIN_SAMPLES).toBe(3);
		expect(identify([vec(6)], [few], normal)).toMatchObject({ ok: false, reason: 'no-profiles' });
		expect(identify([vec(6)], [few, ben], normal)).toMatchObject({ ok: false, reason: 'unknown' });
	});

	it('ohne Aufnahme vom Tablet', () => {
		expect(identify([], [lina], normal)).toMatchObject({ ok: false, reason: 'no-probe' });
	});

	it('mit Abstand an der Schwelle', () => {
		const limits = { min: 0.5, margin: 0.2 };
		// Lina 1, Ben 0 → klarer Abstand
		expect(identify([vec(0)], [lina, ben], limits).ok).toBe(true);
		// nur eine Person: Abstand zu „niemand“ (0)
		expect(identify([vec(0)], [lina], limits)).toMatchObject({ ok: true, runnerUp: 0 });
	});

	describe('nur eine Person prüfen', () => {
		it('passt', () => {
			expect(identify([vec(0, 0.1)], [lina, ben], normal, 'lina')).toMatchObject({
				ok: true,
				memberId: 'lina'
			});
		});
		it('falsches Gesicht', () => {
			expect(identify([vec(3)], [lina, ben], normal, 'lina')).toMatchObject({
				ok: false,
				reason: 'unknown'
			});
		});
		it('jemand anders passt genauso gut', () => {
			const twin = { memberId: 'tom', samples: [vec(0, 0.1), vec(0, 0.2), vec(0)] };
			expect(identify([vec(0, 0.15)], [lina, twin], normal, 'lina')).toMatchObject({
				ok: false,
				reason: 'unsure'
			});
		});
		it('Person ohne Aufnahmen', () => {
			expect(identify([vec(0)], [lina, ben], normal, 'mia')).toMatchObject({
				ok: false,
				reason: 'no-profiles'
			});
		});
	});
});

describe('Einstellungen und Texte', () => {
	it('Stufe lesen, sonst Vorgabe', () => {
		expect(parseLevel('strict')).toBe('strict');
		expect(parseLevel('off')).toBe('off');
		expect(parseLevel('quatsch')).toBe('normal');
		expect(parseLevel(undefined, 'off')).toBe('off');
	});
	it('aus = keine Schwellen, sonst je Art', () => {
		expect(limitsFor('face', 'off')).toBeNull();
		expect(limitsFor('voice', 'strict')).toEqual(THRESHOLDS.voice.strict);
		// streng verlangt mehr als locker
		for (const kind of ['face', 'voice'] as const) {
			expect(THRESHOLDS[kind].strict.min).toBeGreaterThan(THRESHOLDS[kind].normal.min);
			expect(THRESHOLDS[kind].normal.min).toBeGreaterThan(THRESHOLDS[kind].relaxed.min);
		}
	});
	it('Hinweise ohne Treffer', () => {
		expect(noMatchText('face', 'unknown')).toBe(
			'Ich erkenne dein Gesicht nicht. Tippe auf dein Bild.'
		);
		expect(noMatchText('voice', 'unknown')).toBe(
			'Ich erkenne deine Stimme nicht. Tippe auf dein Bild.'
		);
		expect(noMatchText('face', 'unsure')).toContain('nicht sicher');
		expect(noMatchText('face', 'no-probe')).toBe('Ich sehe kein Gesicht.');
		expect(noMatchText('voice', 'no-probe')).toBe('Ich habe nichts gehört.');
		expect(noMatchText('face', 'no-profiles')).toContain('kein Gesicht eingelernt');
		expect(noMatchText('voice', 'no-profiles')).toContain('keine Stimme eingelernt');
	});
});

describe('aus Korrekturen lernen', () => {
	const v = (a: number, b: number) => [a, b, ...new Array<number>(1022).fill(0)];
	const papa = { memberId: 'papa', samples: [v(1, 0), v(0.98, 0.2), v(0.97, 0.25)] };
	const ben = { memberId: 'ben', samples: [v(0, 1), v(0.2, 0.98), v(0.25, 0.97)] };
	it('lernt nur, was der Person schon ähnlich ist und niemand anderem mehr', () => {
		const limits = { min: 0.95 };
		// Papa bei anderem Licht: knapp unter der Schwelle
		expect(correctionProbe([v(0.85, 0.53)], [papa, ben], 'papa', limits)).not.toBeNull();
		// Sieht eher wie Ben aus: nie Papa zuordnen
		expect(correctionProbe([v(0.4, 0.9)], [papa, ben], 'papa', limits)).toBeNull();
		// Ganz anders: nichts lernen
		expect(correctionProbe([v(-1, 0)], [papa, ben], 'papa', limits)).toBeNull();
		// Ohne eingelerntes Gesicht: nichts
		expect(correctionProbe([v(1, 0)], [ben], 'papa', limits)).toBeNull();
	});
});
