import { describe, expect, it } from 'vitest';
import {
	PACK_MAX,
	PACK_TEMPLATES,
	addPackItems,
	isPackTemplate,
	nextOuting,
	packSpeech,
	packProgress,
	resetPack,
	suggestTemplates,
	togglePack,
	weatherFor,
	weatherLine,
	weatherPackHints
} from './outing-assist';

const day = (over: Partial<Parameters<typeof weatherPackHints>[0]> = {}) => ({
	date: '2026-12-30',
	tempMax: 9,
	tempMin: 4,
	precipitationProbability: 80,
	uvIndex: 1,
	label: 'Regen',
	icon: '🌧️',
	...over
});

describe('Ausflugs-Assistent', () => {
	it('füllt die Packliste aus Vorlagen ohne Doppelte', () => {
		let list = addPackItems([], PACK_TEMPLATES.basis.items);
		list = addPackItems(list, [
			...PACK_TEMPLATES.baden.items,
			' trinkflaschen ',
			'',
			'Sonnencreme'
		]);
		expect(list.filter((i) => i.text === 'Sonnencreme')).toHaveLength(1);
		expect(list.some((i) => i.text === 'trinkflaschen')).toBe(false);
		expect(list.every((i) => !i.done)).toBe(true);
		expect(addPackItems([], ['x'.repeat(80)])[0].text).toHaveLength(60);
		const full = addPackItems(
			[],
			Array.from({ length: PACK_MAX + 5 }, (_, i) => `Ding ${i}`)
		);
		expect(full).toHaveLength(PACK_MAX);
	});

	it('hakt ab und setzt fürs nächste Mal zurück', () => {
		const list = addPackItems([], ['Ball', 'Decke']);
		const one = togglePack(list, 1);
		expect(one.map((i) => i.done)).toEqual([false, true]);
		expect(packProgress(one)).toEqual({ done: 1, total: 2 });
		expect(togglePack(one, 1)[1].done).toBe(false);
		expect(resetPack(one).every((i) => !i.done)).toBe(true);
		expect(one[1].done).toBe(true);
	});

	it('rät passende Vorlagen', () => {
		expect(suggestTemplates('Zoo Musterstadt', null)).toEqual(['basis', 'zoo']);
		expect(suggestTemplates('Freibad', 'Am See')).toEqual(['basis', 'baden']);
		expect(suggestTemplates('Phantasialand', null)).toEqual(['basis', 'freizeitpark']);
		expect(suggestTemplates('Rodeln', 'Wasserkuppe')).toEqual(['basis', 'schnee']);
		expect(suggestTemplates('Oma besuchen', null)).toEqual(['basis']);
		expect(isPackTemplate('zoo')).toBe(true);
		expect(isPackTemplate('toString')).toBe(false);
	});

	it('nimmt das Wetter des geplanten Tags, sonst heute', () => {
		const days = [{ date: '2026-12-29' }, { date: '2026-12-30' }];
		expect(weatherFor(days, '2026-12-30', '2026-12-29')?.date).toBe('2026-12-30');
		expect(weatherFor(days, null, '2026-12-29')?.date).toBe('2026-12-29');
		expect(weatherFor(days, '2026-12-01', '2026-12-29')?.date).toBe('2026-12-29');
		expect(weatherFor(days, '2027-01-20', '2026-12-29')).toBeNull();
	});

	it('leitet Pack-Hinweise aus dem Wetter ab', () => {
		expect(weatherPackHints(day())).toEqual(['Regenjacken']);
		expect(
			weatherPackHints(day({ precipitationProbability: 10, tempMax: 28, tempMin: 15 }))
		).toEqual(['Sonnencreme', 'Kappen', 'Extra Wasser']);
		expect(weatherPackHints(day({ precipitationProbability: null, tempMin: 0 }))).toEqual([
			'Mützen',
			'Handschuhe'
		]);
		expect(weatherPackHints(day({ precipitationProbability: 49, uvIndex: 5 }))).toEqual([
			'Sonnencreme',
			'Kappen'
		]);
	});

	it('beschreibt das Wetter am Zielort', () => {
		expect(weatherLine('Musterstadt', day(), '2026-12-29', '2026-12-30')).toBe(
			'Morgen in Musterstadt: 🌧️ Regen, 4° bis 9°, Regen 80 %'
		);
		expect(weatherLine('Zoo', day({ date: '2026-12-29' }), '2026-12-29', '2026-12-30')).toMatch(
			/^Heute in Zoo/
		);
		expect(
			weatherLine(
				'Zoo',
				day({ date: '2027-01-02', precipitationProbability: null }),
				'2026-12-29',
				'2026-12-30'
			)
		).toBe('Am 02.01. in Zoo: 🌧️ Regen, 4° bis 9°');
	});

	it('findet den nächsten Ausflug und sagt die Packliste an', () => {
		const o = (startOn: string | null, packing = [{ text: 'Ball', done: false }]) => ({
			startOn,
			doneOn: null,
			packing
		});
		const list = [o('2027-01-10'), o('2026-12-31'), o('2026-12-01'), o(null)];
		expect(nextOuting(list, '2026-12-29')?.startOn).toBe('2026-12-31');
		expect(nextOuting([o(null, []), o(null)], '2026-12-29')?.packing).toHaveLength(1);
		expect(nextOuting([o('2026-12-01', [])], '2026-12-29')).toBeNull();
		expect(packSpeech(null, null)).toBe('Gerade ist kein Ausflug geplant.');
		const z = { title: 'Zoo', nextTime: null };
		expect(packSpeech({ ...z, packing: [] }, null)).toBe('Für „Zoo“ gibt es noch keine Packliste.');
		expect(packSpeech({ ...z, packing: [{ text: 'Ball', done: true }] }, null)).toBe(
			'Für „Zoo“ ist alles eingepackt.'
		);
		expect(
			packSpeech(
				{
					title: 'Zoo',
					nextTime: 'Parkhaus B',
					packing: [
						{ text: 'Ball', done: false },
						{ text: 'Decke', done: true }
					]
				},
				'Morgen in Zoo: ☀️ Sonnig'
			)
		).toBe('Morgen in Zoo: ☀️ Sonnig. Für „Zoo“ fehlt noch: Ball. Letztes Mal notiert: Parkhaus B');
		const many = Array.from({ length: 10 }, (_, i) => ({ text: `D${i}`, done: false }));
		expect(packSpeech({ ...z, packing: many }, null)).toMatch(/D7 und 2 mehr\.$/);
	});
});
