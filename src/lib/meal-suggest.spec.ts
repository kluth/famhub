import { describe, expect, it } from 'vitest';
import {
	ingredientName,
	keyIngredients,
	parsePlan,
	planPrompt,
	rateDish,
	spokenSuggestions,
	suggestWeek,
	totalSavings,
	type SuggestDish,
	type SuggestInput
} from './meal-suggest';

const dish = (
	id: string,
	name: string,
	icon: string,
	ingredients: string[],
	minutes: number | null = null
): SuggestDish => ({
	id,
	name,
	icon,
	ingredients,
	minutes
});

const BOLO = dish('bolo', 'Spaghetti Bolognese', '🍝', ['500 g Hackfleisch', 'Spaghetti', 'Salz']);
const CARBO = dish('carbo', 'Carbonara', '🍝', ['Spaghetti', '200 ml Sahne', 'Speck']);
const SOUP = dish('soup', 'Kartoffelsuppe', '🍲', ['1 kg Kartoffeln', 'Lauch', 'Sahne']);
const FISH = dish('fish', 'Fischstäbchen', '🐟', ['Fischstäbchen', 'Kartoffeln'], 20);
const ROAST = dish('roast', 'Schweinebraten', '🥩', ['Schweinebraten', 'Knödel'], 150);

// Montag 21.12.2026 bis Sonntag 27.12.2026
const WEEK = [
	'2026-12-21',
	'2026-12-22',
	'2026-12-23',
	'2026-12-24',
	'2026-12-25',
	'2026-12-26',
	'2026-12-27'
];

const base = (over: Partial<SuggestInput> = {}): SuggestInput => ({
	dishes: [BOLO, CARBO, SOUP, FISH, ROAST],
	history: [],
	slots: WEEK.slice(0, 3).map((date) => ({ date, slot: 'dinner' as const })),
	planned: [],
	today: '2026-12-21',
	offerFor: () => null,
	pantry: [],
	random: () => 0,
	...over
});

describe('Zutaten', () => {
	it('ohne Menge und ohne Salz und Pfeffer', () => {
		expect(ingredientName('500 g Hackfleisch')).toBe('Hackfleisch');
		expect(keyIngredients(BOLO)).toEqual(['Hackfleisch', 'Spaghetti']);
	});
});

describe('rateDish', () => {
	const ctx = {
		date: '2026-12-22',
		today: '2026-12-21',
		history: [],
		offerFor: () => null,
		pantry: [],
		neighbours: []
	};
	it('Angebote zählen – mit Preis und Ersparnis', () => {
		const c = rateDish(BOLO, {
			...ctx,
			offerFor: (n) =>
				n === 'Hackfleisch' ? { retailer: 'REWE', price: 399, oldPrice: 599 } : null
		});
		expect(c.reasons[0].replace(/\u00a0/g, ' ')).toBe('Im Angebot: Hackfleisch (REWE 3,99 €)');
		expect(c.savings).toBe(200);
		expect(c.onOffer).toEqual(['Hackfleisch']);
		expect(c.score).toBeGreaterThan(rateDish(BOLO, ctx).score);
	});
	it('Vorrat, der am Kochtag noch gut ist, zählt – abgelaufener nicht', () => {
		const good = rateDish(CARBO, { ...ctx, pantry: [{ name: 'Sahne', expiresOn: '2026-12-23' }] });
		expect(good.reasons[0]).toBe('Verbraucht Sahne (bis 23.12.)');
		expect(good.usesUp).toEqual(['Sahne']);
		const late = rateDish(CARBO, { ...ctx, pantry: [{ name: 'Sahne', expiresOn: '2026-12-21' }] });
		expect(late.usesUp).toEqual([]);
	});
	it('Reste vom selben Gericht: erst aufessen, auch wenn es gerade erst gab', () => {
		const history = [{ date: '2026-12-21', dishId: 'bolo', title: 'Spaghetti Bolognese' }];
		const withRest = rateDish(BOLO, {
			...ctx,
			history,
			pantry: [{ name: 'Reste Bolognese', expiresOn: '2026-12-23' }]
		});
		expect(withRest.reasons[0]).toBe('Reste aufessen (bis 23.12.)');
		expect(withRest.usesUp).toEqual(['Reste Bolognese']);
		expect(withRest.score).toBeGreaterThan(rateDish(BOLO, { ...ctx, history }).score + 10);
		const old = rateDish(BOLO, {
			...ctx,
			pantry: [{ name: 'Reste Bolognese', expiresOn: '2026-12-21' }]
		});
		expect(old.usesUp).toEqual([]);
	});
	it('vor Kurzem gegessen: lieber nicht; lange her oder beliebt: gern', () => {
		const recent = rateDish(BOLO, {
			...ctx,
			history: [{ date: '2026-12-19', dishId: 'bolo', title: 'Spaghetti Bolognese' }]
		});
		expect(recent.score).toBeLessThan(-5);
		const longAgo = rateDish(BOLO, {
			...ctx,
			history: ['2026-10-01', '2026-10-15', '2026-11-01'].map((date) => ({
				date,
				dishId: null,
				title: 'spaghetti bolognese'
			}))
		});
		expect(longAgo.reasons).toEqual([
			'Lange nicht gegessen (zuletzt vor 7 Wochen)',
			'Beliebt: 3× in den letzten Wochen'
		]);
	});
	it('unter der Woche Schnelles, am Wochenende Zeit zum Kochen', () => {
		expect(rateDish(FISH, ctx).reasons).toContain('Schnell: 20 Minuten');
		expect(rateDish(ROAST, ctx).score).toBeLessThan(0);
		expect(rateDish(ROAST, { ...ctx, date: '2026-12-27' }).reasons).toContain(
			'Zeit fürs Kochen am So'
		);
	});
	it('ohne Besonderes: aus dem Rezeptbuch', () => {
		expect(rateDish(SOUP, ctx).reasons).toEqual(['Aus eurem Rezeptbuch']);
	});
});

describe('suggestWeek', () => {
	it('füllt jeden freien Platz mit einem anderen Gericht und bietet Ausweich-Gerichte', () => {
		const plan = suggestWeek(base());
		expect(plan.map((p) => p.date)).toEqual(WEEK.slice(0, 3));
		expect(new Set(plan.map((p) => p.dishId)).size).toBe(3);
		for (const p of plan) {
			expect(p.alternatives.length).toBeGreaterThan(0);
			expect(p.alternatives.map((a) => a.dishId)).not.toContain(p.dishId);
		}
	});
	it('nicht zweimal Nudeln hintereinander', () => {
		const plan = suggestWeek(
			base({
				dishes: [BOLO, CARBO, SOUP],
				offerFor: (n) => (n === 'Spaghetti' ? { retailer: 'Lidl', price: 79, oldPrice: 129 } : null)
			})
		);
		expect(plan.map((p) => p.icon)).toEqual(['🍝', '🍲', '🍝']);
	});
	it('ein Vorrat wird nur einmal eingeplant', () => {
		const plan = suggestWeek(
			base({ dishes: [CARBO, SOUP, FISH], pantry: [{ name: 'Sahne', expiresOn: '2026-12-25' }] })
		);
		expect(plan.filter((p) => p.usesUp.includes('Sahne'))).toHaveLength(1);
		expect(plan[0].usesUp).toEqual(['Sahne']);
	});
	it('Vorräte, die erst in Wochen ablaufen, spielen keine Rolle', () => {
		const plan = suggestWeek(base({ pantry: [{ name: 'Sahne', expiresOn: '2027-02-01' }] }));
		expect(plan.every((p) => p.usesUp.length === 0)).toBe(true);
	});
	it('schon Geplantes kommt nicht noch einmal und zählt für die Abwechslung', () => {
		const plan = suggestWeek(
			base({
				dishes: [BOLO, CARBO, SOUP],
				slots: [{ date: '2026-12-22', slot: 'dinner' }],
				planned: [{ date: '2026-12-21', slot: 'dinner', dishId: 'bolo', icon: '🍝' }]
			})
		);
		expect(plan.map((p) => p.dishId)).toEqual(['soup']);
	});
	it('gehen die Gerichte aus, bleiben die übrigen Tage frei', () => {
		const plan = suggestWeek(
			base({ dishes: [SOUP], slots: WEEK.map((date) => ({ date, slot: 'dinner' })) })
		);
		expect(plan).toHaveLength(1);
	});
	it('Zufall bringt bei „Neu vorschlagen“ andere Gerichte', () => {
		const names = new Set<string>();
		let seed = 1;
		for (let i = 0; i < 20; i++) {
			const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
			names.add(suggestWeek(base({ random }))[0].dishId);
		}
		expect(names.size).toBeGreaterThan(1);
	});
	it('Ersparnis summiert', () => {
		expect(totalSavings([{ savings: 120 }, { savings: 0 }, { savings: 80 }])).toBe(200);
	});
});

describe('Mit KI', () => {
	const slots = [
		{ date: '2026-12-21', slot: 'dinner' as const },
		{ date: '2026-12-22', slot: 'dinner' as const }
	];
	it('Prompt: Plätze, Fakten, Wünsche als Daten', () => {
		const prompt = planPrompt({
			slots,
			candidates: [
				{
					...rateDish(BOLO, {
						date: slots[0].date,
						today: slots[0].date,
						history: [],
						offerFor: () => ({ retailer: 'REWE', price: 1, oldPrice: null }),
						pantry: [],
						neighbours: []
					}),
					minutes: 30,
					lastAgo: 12
				}
			],
			wishes: 'Freitag Fisch',
			members: [{ name: 'Lina', child: true }]
		});
		expect(prompt).toContain('2026-12-21 (Mo) Abend: slot=dinner');
		expect(prompt).toContain(
			'dish_id=bolo | Spaghetti Bolognese | im Angebot: Hackfleisch, Spaghetti; zuletzt vor 12 Tagen; 30 Min.'
		);
		expect(prompt).toContain('<wuensche>\nFreitag Fisch\n</wuensche>');
		expect(prompt).toContain('Lina (Kind)');
	});
	it('Antwort streng geprüft', () => {
		const ids = new Set(['bolo', 'soup']);
		const picks = parsePlan(
			{
				plan: [
					{
						date: '2026-12-21',
						slot: 'dinner',
						dish_id: 'bolo',
						title: null,
						reason: 'Hack im Angebot 🎉'
					},
					// doppelt belegt
					{ date: '2026-12-21', slot: 'dinner', dish_id: 'soup', title: null, reason: 'x' },
					// nicht angefragt
					{ date: '2026-12-25', slot: 'dinner', dish_id: 'soup', title: null, reason: 'x' },
					// unbekanntes Gericht wird zur Idee, wenn ein Titel da ist
					{
						date: '2026-12-22',
						slot: 'dinner',
						dish_id: 'fremd',
						title: '„Fisch mit Reis“',
						reason: 'Wunsch: Fisch'
					}
				]
			},
			slots,
			ids
		);
		expect(picks).toEqual([
			{
				date: '2026-12-21',
				slot: 'dinner',
				dishId: 'bolo',
				title: null,
				reason: 'Hack im Angebot'
			},
			{
				date: '2026-12-22',
				slot: 'dinner',
				dishId: null,
				title: 'Fisch mit Reis',
				reason: 'Wunsch: Fisch'
			}
		]);
		expect(parsePlan(null, slots, ids)).toBeNull();
		expect(parsePlan({ plan: [{ date: 'x' }] }, slots, ids)).toBeNull();
		// Dasselbe Gericht zweimal: nur einmal
		expect(
			parsePlan(
				{
					plan: slots.map((s) => ({ ...s, dish_id: 'bolo', title: null, reason: '' }))
				},
				slots,
				ids
			)
		).toHaveLength(1);
	});
});

describe('Vorlesen am Tablet', () => {
	const s = (date: string, name: string, over: object = {}) => ({
		date,
		name,
		usesUp: [] as string[],
		onOffer: [] as string[],
		reasons: [] as string[],
		...over
	});
	it('mehrere Tage, mit kurzem Grund', () => {
		expect(
			spokenSuggestions(
				[
					s('2026-12-21', 'Kartoffelsuppe', { usesUp: ['Sahne'] }),
					s('2026-12-22', 'Milchreis', { onOffer: ['Milch'] }),
					s('2026-12-23', 'Pfannkuchen', { onOffer: ['Milch', 'Eier', 'Mehl'] }),
					s('2026-12-25', 'Bolognese', {
						reasons: ['Lange nicht gegessen (zuletzt vor 7 Wochen)']
					}),
					s('2026-12-26', 'Pizza')
				],
				'2026-12-21'
			)
		).toBe(
			'Mein Vorschlag: Heute Kartoffelsuppe, das verbraucht Sahne aus dem Vorrat. ' +
				'Morgen Milchreis, Milch ist gerade im Angebot. ' +
				'Übermorgen Pfannkuchen, Milch und Eier sind gerade im Angebot. ' +
				'Am Freitag Bolognese, das gab es lange nicht. Am Samstag Pizza.'
		);
	});
	it('ein Tag als Frage', () => {
		expect(
			spokenSuggestions([s('2026-12-22', 'Milchreis', { onOffer: ['Milch'] })], '2026-12-21')
		).toBe('Wie wäre es morgen mit Milchreis? Milch ist gerade im Angebot.');
		expect(spokenSuggestions([s('2026-12-21', 'Pizza')], '2026-12-21')).toBe(
			'Wie wäre es heute mit Pizza?'
		);
	});
});
