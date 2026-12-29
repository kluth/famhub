import { describe, expect, it } from 'vitest';
import { focusItems, type FocusInput } from './focus';
import {
	START_PRESETS,
	ageOn,
	defaultPreset,
	parseStartTopics,
	personalize,
	presetOf,
	simplify,
	startView,
	visibleEvents,
	visibleTurns
} from './start-view';

const TODAY = '2026-03-10';
const at = (hhmm: string) => new Date(`${TODAY}T${hhmm}:00+01:00`);

function ev(id: string, memberIds: string[], calendarMemberId: string | null = null) {
	return {
		id,
		title: id,
		allDay: false,
		startDate: null,
		endDate: null,
		startAt: at('16:00'),
		endAt: at('17:00'),
		memberIds,
		calendarMemberId
	};
}

const mama = { id: 'mama', role: 'parent', birthday: '1988-05-01', startTopics: null };
const ben = { id: 'ben', role: 'child', birthday: '2022-06-01', startTopics: null };
const lina = { id: 'lina', role: 'child', birthday: '2018-03-11', startTopics: null };

function input(now = '18:00'): FocusInput {
	return {
		now: at(now),
		timeZone: 'Europe/Berlin',
		today: TODAY,
		tomorrow: '2026-03-11',
		members: [
			{ id: 'mama', displayName: 'Mama' },
			{ id: 'ben', displayName: 'Ben' },
			{ id: 'lina', displayName: 'Lina' }
		],
		events: [ev('Elternabend', ['mama']), ev('Turnen', ['ben']), ev('Alle', [])],
		waste: { when: 'Morgen', icons: '🟡', label: 'Gelber Sack' },
		pickups: [
			{ memberId: 'ben', status: 'set', escortId: 'mama', time: '18:30' },
			{ memberId: 'lina', status: 'open', escortId: null, time: '18:30' }
		],
		meal: { slot: 'dinner', icon: '🍝', title: 'Nudeln' },
		special: [{ key: 'b', icon: '🎂', title: 'Oma hat Geburtstag', days: 0 }],
		chores: {
			total: 4,
			open: [
				{ memberId: 'ben', count: 1 },
				{ memberId: 'lina', count: 2 },
				{ memberId: null, count: 1 }
			]
		},
		jar: null,
		delivery: { start: at('19:00').toISOString(), end: at('20:00').toISOString() },
		parcels: null,
		pantry: null
	};
}

describe('Startseite je Person', () => {
	it('rechnet das Alter am Stichtag', () => {
		expect(ageOn('2022-06-01', TODAY)).toBe(3);
		expect(ageOn('2018-03-10', TODAY)).toBe(8);
		expect(ageOn('2018-03-11', TODAY)).toBe(7);
		expect(ageOn(null, TODAY)).toBeNull();
		expect(ageOn('kaputt', TODAY)).toBeNull();
	});

	it('wählt ohne Einstellung die Vorlage nach Rolle und Alter', () => {
		expect(defaultPreset(mama, TODAY)).toBe('all');
		expect(defaultPreset(ben, TODAY)).toBe('small');
		expect(defaultPreset(lina, TODAY)).toBe('school');
		// Kind ohne Geburtstag: lieber Schulkind als zu wenig
		expect(defaultPreset({ role: 'child', birthday: null }, TODAY)).toBe('school');
	});

	it('zeigt ohne Anmeldung alles für die Familie', () => {
		const v = startView(null, TODAY);
		expect(v.scope).toBe('family');
		expect(v.topics.has('waste')).toBe(true);
		expect(visibleEvents(input().events, v)).toHaveLength(3);
	});

	it('zeigt kleinen Kindern nur ihre eigenen Sachen – ohne Müll, Picnic und Elternabend', () => {
		const v = startView(ben, TODAY);
		const p = personalize(input(), v);
		expect(p.events.map((e) => e.id)).toEqual(['Turnen']);
		expect(p.waste).toBeNull();
		expect(p.delivery).toBeNull();
		expect(p.pickups.map((x) => x.memberId)).toEqual(['ben']);
		expect(p.chores.open.map((o) => o.memberId)).toEqual(['ben', null]);
		const keys = focusItems(p).map((i) => i.key);
		expect(keys).not.toContain('waste');
		expect(keys).not.toContain('delivery');
		expect(keys).not.toContain('pickup:lina');
		expect(keys).toContain('special:b');
	});

	it('spricht die angemeldete Person direkt an', () => {
		const p = personalize(input(), startView(ben, TODAY));
		const pickup = focusItems(p).find((i) => i.key === 'pickup:ben');
		expect(pickup?.title).toBe('Mama holt dich ab');
		const chores = focusItems(p).find((i) => i.key === 'chores');
		expect(chores?.detail).toBe('Du 1 · Wer mag 1');
		const asMama = personalize(input(), startView(mama, TODAY));
		expect(focusItems(asMama).find((i) => i.key === 'pickup:ben')?.title).toBe('Du holst Ben ab');
	});

	it('lässt bei Eltern alles der Familie stehen', () => {
		const p = personalize(input(), startView(mama, TODAY));
		expect(p.events).toHaveLength(3);
		expect(p.waste).not.toBeNull();
		expect(p.pickups).toHaveLength(2);
		expect(p.chores.open).toHaveLength(3);
	});

	it('nimmt eigene Auswahl statt der Vorlage, auch eine leere', () => {
		const v = startView({ ...lina, startTopics: ['meal', 'quatsch'] }, TODAY);
		expect([...v.topics]).toEqual(['meal']);
		const p = personalize(input(), v);
		expect(p.events).toEqual([]);
		expect(p.special).toEqual([]);
		expect(focusItems(p).map((i) => i.key)).toEqual(['meal']);
		expect(startView({ ...lina, startTopics: [] }, TODAY).topics.size).toBe(0);
	});

	it('zeigt Termine von Kalendern der Person, wenn niemand eingetragen ist', () => {
		const v = startView(lina, TODAY);
		const events = [ev('Lina-Kalender', [], 'lina'), ev('Familie', [], null)];
		expect(visibleEvents(events, v).map((e) => e.id)).toEqual(['Lina-Kalender']);
		const withAll = startView({ ...lina, startTopics: ['familyEvents'] }, TODAY);
		expect(visibleEvents(events, withAll)).toHaveLength(2);
	});

	it('lässt bei Kindern ohne „Uhrzeiten“ die Erklärzeile weg', () => {
		const item = focusItems(personalize(input('17:30'), startView(ben, TODAY))).find(
			(i) => i.key === 'pickup:ben'
		)!;
		expect(item.detail).toBe('um 18:30');
		expect(simplify(item, startView(ben, TODAY)).detail).toBeNull();
		expect(simplify(item, startView(lina, TODAY)).detail).toBe('um 18:30');
	});

	it('zeigt Kindern nur die Reihenfolgen, bei denen sie mitmachen', () => {
		const turns = [
			{ id: 'a', memberIds: ['ben', 'lina'] },
			{ id: 'b', memberIds: ['lina', 'mama'] }
		];
		expect(visibleTurns(turns, startView(ben, TODAY)).map((t) => t.id)).toEqual(['a']);
		expect(visibleTurns(turns, startView(mama, TODAY))).toHaveLength(2);
		expect(visibleTurns(turns, startView({ ...ben, startTopics: ['meal'] }, TODAY))).toEqual([]);
	});

	it('zeigt Medizin, Pollen und Vorsorge nur der Person selbst', () => {
		const slot = (memberId: string) => ({
			medicationId: memberId,
			memberId,
			name: 'Saft',
			dose: null,
			time: '18:00',
			given: false,
			inMinutes: 0
		});
		const health: FocusInput = {
			...input(),
			doses: [slot('ben'), slot('lina')],
			uv: 7,
			pollen: {
				people: [
					{ id: 'ben', allergies: ['Birke'] },
					{ id: 'mama', allergies: ['Birke'] }
				],
				today: { Birke: 3 },
				tomorrow: {}
			},
			checkups: [
				{ memberId: 'ben', code: 'U8', state: 'due', tolFrom: TODAY, tolTo: '2026-08-01' }
			],
			vaccines: [{ id: 'v', memberId: 'lina', name: 'Masern', dueOn: TODAY }]
		};
		const small = personalize(health, startView(ben, TODAY));
		expect(small.doses?.map((d) => d.memberId)).toEqual(['ben']);
		expect(small.pollen?.people.map((p) => p.id)).toEqual(['ben']);
		expect(small.uv).toBe(7);
		// Vorsorge gehört nicht zu den Themen für Kleine
		expect(small.checkups).toEqual([]);
		expect(small.vaccines).toEqual([]);
		const parent = personalize(health, startView(mama, TODAY));
		expect(parent.doses).toHaveLength(2);
		expect(parent.vaccines).toHaveLength(1);
		const none = personalize(health, startView({ ...ben, startTopics: ['chores'] }, TODAY));
		expect(none.doses).toEqual([]);
		expect(none.pollen).toBeNull();
		expect(none.uv).toBeNull();
	});

	it('zeigt Kindern nur Abstimmungen, bei denen sie noch fehlen', () => {
		const fam: FocusInput = {
			...input(),
			polls: [
				{ id: 'p1', question: 'Pizza?', missing: ['ben', 'mama'] },
				{ id: 'p2', question: 'Zoo?', missing: ['mama'] }
			],
			voice: { fromIds: ['mama'] },
			outing: { title: 'Zoo', icon: '🌳', place: null, weatherIcon: null },
			memory: { years: 1, title: null, photoId: 'f', photos: 2 }
		};
		const small = personalize(fam, startView(ben, TODAY));
		expect(small.polls?.map((p) => p.id)).toEqual(['p1']);
		expect(small.voice?.fromIds).toEqual(['mama']);
		expect(small.memory?.photos).toBe(2);
		expect(personalize(fam, startView(mama, TODAY)).polls).toHaveLength(2);
		const none = personalize(fam, startView({ ...ben, startTopics: ['meal'] }, TODAY));
		expect(none.polls).toEqual([]);
		expect(none.voice).toBeNull();
		expect(none.outing).toBeNull();
		expect(none.memory).toBeNull();
	});

	it('erkennt Vorlagen in einer Auswahl und filtert Formularwerte', () => {
		expect(presetOf([...START_PRESETS.small.topics].reverse())).toBe('small');
		expect(presetOf(['meal'])).toBeNull();
		expect(parseStartTopics(['meal', 'meal', 'waste', '<script>'])).toEqual(['meal', 'waste']);
	});
});

describe('Vorlage „Ab 10“ (P18)', () => {
	it('gilt ab 10 Jahren ohne eigene Einstellung, ohne Familien-Glas', () => {
		const big = { id: 'mia', role: 'child', birthday: '2016-01-01', startTopics: null };
		expect(defaultPreset(big, '2026-12-29')).toBe('teen');
		expect(defaultPreset({ ...big, birthday: '2017-01-01' }, '2026-12-29')).toBe('school');
		const v = startView(big, '2026-12-29');
		expect(v.topics.has('jar')).toBe(false);
		expect(v.topics.has('school')).toBe(true);
		expect(presetOf(START_PRESETS.teen.topics)).toBe('teen');
	});
});
