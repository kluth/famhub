import { describe, expect, it } from 'vitest';
import { focus, focusItems, inWords, type FocusInput } from './focus';

const TZ = 'Europe/Berlin';
const t = (hhmm: string, day = '2026-03-10') => new Date(`${day}T${hhmm}:00+01:00`);

function ev(id: string, start: Date, end: Date, memberIds: string[] = []) {
	return {
		id,
		title: id,
		allDay: false,
		startDate: null,
		endDate: null,
		startAt: start,
		endAt: end,
		memberIds,
		calendarMemberId: null
	};
}

function allDay(id: string, from: string, to: string) {
	return {
		...ev(id, t('00:00', from), t('00:00', to)),
		allDay: true,
		startDate: from,
		endDate: to
	};
}

function input(now: string, extra: Partial<FocusInput> = {}): FocusInput {
	return {
		now: t(now),
		timeZone: TZ,
		today: '2026-03-10',
		tomorrow: '2026-03-11',
		members: [
			{ id: 'lina', displayName: 'Lina' },
			{ id: 'mama', displayName: 'Mama' }
		],
		events: [],
		waste: null,
		pickups: [],
		meal: null,
		special: [],
		chores: { total: 0, open: [] },
		jar: null,
		...extra
	};
}

const keys = (i: FocusInput) => focusItems(i).map((x) => x.key);

describe('Fokus der Startseite', () => {
	it('beschreibt Zeitabstände kurz', () => {
		expect(inWords(0)).toBe('jetzt');
		expect(inWords(-5)).toBe('jetzt');
		expect(inWords(25)).toBe('in 25 Min.');
		expect(inWords(60)).toBe('in 1 Std.');
		expect(inWords(70)).toBe('in 1 Std. 10 Min.');
		expect(inWords(200)).toBe('in 3 Std.');
	});

	it('Zettel zum Unterschreiben: am Vorabend vorn, morgens noch einmal', () => {
		const signatures = [
			{ id: 'z', title: 'Abschnitt Ausflug', memberId: 'lina', due: '2026-03-11' },
			{ id: 'y', title: 'Einverständnis Fotos', memberId: null, due: '2026-03-10' },
			{ id: 'x', title: 'Später', memberId: null, due: '2026-03-20' }
		];
		const evening = focus(input('19:00', { signatures }));
		expect(evening.hero).toMatchObject({
			key: 'sign:z',
			eyebrow: 'Heute Abend unterschreiben',
			title: 'Abschnitt Ausflug',
			memberIds: ['lina'],
			tone: 'warn'
		});
		// heute fällig, aber nach 9 Uhr: nicht mehr
		expect(keys(input('19:00', { signatures }))).not.toContain('sign:y');
		expect(keys(input('19:00', { signatures }))).not.toContain('sign:x');
		const morning = focusItems(input('07:30', { signatures }));
		expect(morning.find((i) => i.key === 'sign:y')).toMatchObject({
			eyebrow: 'Heute abgeben',
			score: 76
		});
		expect(morning.find((i) => i.key === 'sign:z')).toMatchObject({
			eyebrow: 'Morgen abgeben',
			score: 36
		});
	});

	it('Morgen-Erinnerungen: morgens weit vorn, nachmittags ruhig, abends weg', () => {
		const notes = [
			{ id: 'a', memberId: 'mama', text: 'Arzt anrufen', icon: '📞' },
			{ id: 'b', memberId: null, text: 'Bio-Tonne raus', icon: '🗑️' }
		];
		const morning = focus(input('07:10', { notes }));
		expect(morning.hero).toMatchObject({
			key: 'note:a',
			eyebrow: 'Nicht vergessen',
			title: 'Arzt anrufen',
			detail: 'Mama',
			memberIds: ['mama'],
			tone: 'warn'
		});
		expect(focusItems(input('07:10', { notes })).find((i) => i.key === 'note:b')).toMatchObject({
			detail: 'Für alle',
			memberIds: [],
			score: 88
		});
		expect(focusItems(input('15:00', { notes })).find((i) => i.key === 'note:a')).toMatchObject({
			tone: 'info',
			score: 32
		});
		expect(keys(input('20:30', { notes }))).not.toContain('note:a');
	});

	it('ohne alles: ein ruhiger Tag', () => {
		const f = focus(input('10:00'));
		expect(f.hero.key).toBe('calm');
		expect(f.more).toEqual([]);
	});

	it('der nächste Termin steht vorn, mit Countdown', () => {
		const i = input('16:05', {
			events: [
				ev('Elternabend', t('19:30'), t('21:00'), ['mama']),
				ev('Schwimmkurs', t('16:30'), t('17:30'), ['lina']),
				ev('Vorbei', t('09:00'), t('10:00'))
			]
		});
		const { hero, more } = focus(i);
		expect(hero).toMatchObject({
			key: 'event:Schwimmkurs',
			eyebrow: 'Gleich',
			tone: 'warn',
			detail: 'um 16:30 · in 25 Min.',
			memberIds: ['lina'],
			href: '/kiosk/calendar'
		});
		// spätere Termine stehen schon in der Tagesliste – klein daneben nicht noch einmal
		expect(more).toEqual([]);
		const later = focusItems(i).find((x) => x.key === 'event:Elternabend');
		expect(later).toMatchObject({ eyebrow: 'Heute', detail: 'um 19:30 · in 3 Std.' });
	});

	it('kurz vorher: was mit muss', () => {
		const packRules = [
			{ id: 'b', memberId: null, weekdays: [], keyword: 'Schwimm', item: 'Badesachen', icon: '🩱' },
			{ id: 't', memberId: 'papa', weekdays: [], keyword: 'Tennis', item: 'Schläger', icon: '🎾' }
		];
		const [hero] = focusItems(
			input('16:05', {
				events: [ev('Schwimmkurs', t('16:30'), t('17:30'), ['lina'])],
				packRules
			})
		);
		expect(hero.detail).toBe('um 16:30 · in 25 Min. · Denk an 🩱 Badesachen');
		// Später am Tag noch nicht
		const [later] = focusItems(
			input('14:00', { events: [ev('Schwimmkurs', t('16:30'), t('17:30'))], packRules })
		);
		expect(later.detail).toBe('um 16:30 · in 2 Std. 30 Min.');
	});

	it('amtliche Warnungen: schwere ganz vorn, leichte nur ruhig', () => {
		const alert = (severity: 'minor' | 'moderate' | 'severe', event: string) => ({
			id: event,
			event,
			headline: event,
			severity,
			onset: t('06:00').toISOString(),
			expires: t('23:00').toISOString(),
			instruction: null
		});
		const [hero] = focusItems(
			input('16:05', {
				events: [ev('Schwimmkurs', t('16:30'), t('17:30'))],
				alerts: [alert('severe', 'ORKANBÖEN')]
			})
		);
		expect(hero).toMatchObject({
			key: 'alert:ORKANBÖEN',
			tone: 'alert',
			icon: '🌬️',
			eyebrow: 'Amtliche Unwetterwarnung',
			title: 'Orkanböen',
			detail: 'bis 23 Uhr'
		});
		const items = focusItems(
			input('16:05', {
				events: [ev('Schwimmkurs', t('16:30'), t('17:30'))],
				alerts: [alert('minor', 'FROST')]
			})
		);
		expect(items[0].key).not.toBe('alert:FROST');
		expect(items.find((i) => i.key === 'alert:FROST')?.tone).toBe('info');
	});

	it('Kurzfrist-Unwetter mit Countdown und Checkliste', () => {
		const hour = {
			time: '2026-12-20T18:00',
			temp: 20,
			rainProb: 90,
			rain: 6,
			code: 95,
			gusts: 75
		};
		const [hero] = focusItems(input('16:05', { storm: { hour, kind: 'gewitter', minutes: 115 } }));
		expect(hero).toMatchObject({
			key: 'storm:2026-12-20T18:00',
			tone: 'alert',
			icon: '⛈️',
			eyebrow: 'Gewitter in etwa 2 Stunden',
			title: 'Gegen 18 Uhr: Gewitter',
			detail: 'Gartenmöbel und Sonnenschirm rein · Fenster und Dachfenster zu · Trampolin sichern'
		});
		const later = focusItems(input('12:05', { storm: { hour, kind: 'sturm', minutes: 300 } }));
		expect(later.find((i) => i.key.startsWith('storm:'))?.tone).toBe('warn');
	});

	it('was gerade läuft, zeigt das Ende', () => {
		const [hero] = focusItems(
			input('16:45', { events: [ev('Schwimmkurs', t('16:30'), t('17:30'))] })
		);
		expect(hero).toMatchObject({ eyebrow: 'Läuft gerade', detail: 'bis 17:30' });
	});

	it('abends rückt der erste Termin von morgen nach vorn', () => {
		const events = [
			ev('Zahnarzt', t('09:15', '2026-03-11'), t('10:00', '2026-03-11'), ['lina']),
			ev('Turnen', t('15:00', '2026-03-11'), t('16:00', '2026-03-11'))
		];
		const evening = focus(input('19:00', { events }));
		expect(evening.hero).toMatchObject({
			key: 'event:Zahnarzt',
			eyebrow: 'Morgen früh',
			detail: 'um 09:15'
		});
		// vormittags ist morgen noch weit weg
		expect(focusItems(input('10:00', { events }))[0].score).toBe(20);
		const late = focus(input('19:00', { events: [events[1]] })).hero;
		expect(late).toMatchObject({ eyebrow: 'Morgen', score: 50 });
	});

	it('ganztägige Termine heute und morgen', () => {
		const events = [
			allDay('Schulfrei', '2026-03-10', '2026-03-11'),
			allDay('Ausflug', '2026-03-11', '2026-03-12')
		];
		const morning = focusItems(input('08:00', { events }));
		expect(morning[0]).toMatchObject({
			key: 'event:Schulfrei',
			eyebrow: 'Heute ganztägig',
			score: 50
		});
		const evening = focusItems(input('18:00', { events }));
		expect(evening[0]).toMatchObject({ key: 'event:Ausflug', eyebrow: 'Morgen ganztägig' });
		expect(evening.find((e) => e.key === 'event:Schulfrei')?.score).toBe(28);
	});

	it('Müll: am Vorabend ganz vorn, morgens am Abholtag noch einmal', () => {
		const waste = { when: 'Morgen' as const, icons: '⚫', label: 'Restmüll' };
		const evening = focus(
			input('19:00', { waste, events: [ev('Elternabend', t('19:30'), t('21:00'))] })
		);
		expect(evening.hero.key).toBe('event:Elternabend'); // in 30 Min. – noch wichtiger
		expect(evening.more[0]).toMatchObject({
			key: 'waste',
			eyebrow: 'Heute Abend rausstellen',
			title: 'Restmüll'
		});
		expect(focus(input('20:00', { waste })).hero.tone).toBe('warn');
		expect(focusItems(input('10:00', { waste }))[0]).toMatchObject({
			eyebrow: 'Morgen wird abgeholt',
			score: 38
		});

		const today = { when: 'Heute' as const, icons: '🟤', label: 'Bio' };
		expect(focusItems(input('07:00', { waste: today }))[0]).toMatchObject({
			eyebrow: 'Wird heute abgeholt'
		});
		expect(keys(input('10:00', { waste: today }))).toEqual([]);
	});

	it('Abholen: offen ist am dringendsten, sonst kurz vorher', () => {
		const open = { memberId: 'lina', status: 'open', escortId: null, time: '16:00' };
		const f = focus(
			input('10:00', { pickups: [open], events: [ev('Bald', t('10:20'), t('11:00'))] })
		);
		expect(f.hero).toMatchObject({
			key: 'pickup:lina',
			tone: 'alert',
			title: 'Wer holt Lina ab?',
			detail: 'um 16:00'
		});

		const mama = { memberId: 'lina', status: 'planned', escortId: 'mama', time: '16:00' };
		expect(focusItems(input('14:30', { pickups: [mama] }))[0]).toMatchObject({
			eyebrow: 'Gleich abholen',
			title: 'Mama holt Lina ab',
			score: 70
		});
		expect(focusItems(input('09:00', { pickups: [mama] }))[0]).toMatchObject({
			eyebrow: 'Heute abholen',
			score: 32
		});
		expect(keys(input('16:10', { pickups: [mama] }))).toEqual(['pickup:lina']);
		expect(keys(input('16:20', { pickups: [mama] }))).toEqual([]);
		const noTime = { ...mama, time: '' };
		expect(focusItems(input('18:00', { pickups: [noTime] }))[0].detail).toBeNull();
	});

	it('Essen kurz vor der Mahlzeit', () => {
		const dinner = { slot: 'dinner' as const, title: 'Spaghetti', icon: '🍝' };
		expect(focusItems(input('17:00', { meal: dinner }))[0]).toMatchObject({
			eyebrow: 'Heute Abend gibt es',
			score: 52
		});
		expect(focusItems(input('14:00', { meal: dinner }))[0].score).toBe(16);
		const lunch = { slot: 'lunch' as const, title: 'Suppe', icon: '🥣' };
		expect(focusItems(input('11:00', { meal: lunch }))[0]).toMatchObject({
			eyebrow: 'Heute Mittag gibt es',
			score: 52
		});
		expect(focusItems(input('14:00', { meal: lunch }))[0].score).toBe(16);
	});

	it('besondere Tage: heute groß, sonst Vorfreude', () => {
		const special = [
			{ key: 'b', icon: '🎂', title: 'Lina wird 8', days: 0 },
			{ key: 'z', icon: '🦒', title: 'Zoo', days: 1 },
			{ key: 'u', icon: '🏖️', title: 'Urlaub', days: 5 },
			{ key: 'w', icon: '🎄', title: 'Weihnachten', days: 30 }
		];
		const items = focusItems(input('10:00', { special }));
		expect(items.map((i) => [i.key, i.score, i.eyebrow])).toEqual([
			['special:b', 88, 'Heute'],
			['special:z', 30, 'Morgen'],
			['special:u', 18, 'Noch 5× schlafen'],
			['special:w', 15, 'Noch 30× schlafen']
		]);
		expect(items[0].tone).toBe('happy');
		expect(focusItems(input('18:00', { special: [special[1]] }))[0].score).toBe(55);
		expect(items[0].href).toBeNull();
		const birthday = focusItems(
			input('10:00', {
				special: [
					{ ...special[0], key: 'member:1' },
					{ ...special[1], key: 'member:2' }
				]
			})
		);
		expect(birthday.map((i) => i.href)).toEqual(['/kiosk/geburtstag', null]);
	});

	it('Aufgaben: nachmittags vorn, erledigt nur noch klein', () => {
		const chores = {
			total: 5,
			open: [
				{ memberId: 'lina', count: 2 },
				{ memberId: null, count: 1 },
				{ memberId: 'mama', count: 0 }
			]
		};
		expect(focusItems(input('16:00', { chores }))[0]).toMatchObject({
			title: '3 Aufgaben',
			detail: 'Lina 2 · Wer mag 1',
			score: 48,
			memberIds: ['lina', 'mama']
		});
		expect(focusItems(input('09:00', { chores }))[0].score).toBe(22);
		expect(
			focusItems(input('16:00', { chores: { total: 1, open: [{ memberId: 'x', count: 1 }] } }))[0]
		).toMatchObject({
			title: '1 Aufgabe',
			detail: 'Jemand 1'
		});
		expect(focusItems(input('16:00', { chores: { total: 3, open: [] } }))[0]).toMatchObject({
			title: 'Alles erledigt!',
			tone: 'happy'
		});
		expect(keys(input('16:00', { chores: { total: 0, open: [] } }))).toEqual([]);
	});

	it('volles Familien-Glas', () => {
		expect(
			focusItems(input('10:00', { jar: { title: 'Pizza', icon: '🍕', full: true } }))[0]
		).toMatchObject({
			key: 'jar',
			score: 60
		});
		expect(keys(input('10:00', { jar: { title: 'Pizza', icon: '🍕', full: false } }))).toEqual([]);
	});

	it('höchstens drei kleine Einträge, Unwichtiges fällt weg', () => {
		const events = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, n) =>
			ev(id, t(`1${n}:00`), t(`1${n}:30`))
		);
		// Spätere Termine verlieren je Platz 8 Punkte, bis sie unter die Schwelle fallen
		expect(focusItems(input('09:30', { events })).map((e) => e.score)).toEqual([92, 58, 50, 22]);

		const busy = input('17:00', {
			events: [ev('Gleich', t('17:20'), t('18:00')), ev('Bald', t('17:50'), t('18:30'))],
			waste: { when: 'Morgen', icons: '⚫', label: 'Restmüll' },
			meal: { slot: 'dinner', title: 'Pizza', icon: '🍕' },
			chores: { total: 2, open: [{ memberId: 'lina', count: 2 }] },
			special: [{ key: 'u', icon: '🏖️', title: 'Urlaub', days: 5 }]
		});
		const f = focus(busy);
		expect(f.hero.key).toBe('event:Gleich');
		// „Bald“ (in 50 Min.) darf klein daneben, danach nach Wichtigkeit, höchstens drei
		expect(f.more.map((m) => m.key)).toEqual(['waste', 'event:Bald', 'meal']);
	});

	it('Picnic: am Liefertag, kurz vorher ganz vorn, am Vortag leise', () => {
		const delivery = { start: t('17:20').toISOString(), end: t('17:40').toISOString() };
		const later = focusItems(input('10:00', { delivery })).find((i) => i.key === 'delivery');
		expect(later).toMatchObject({
			score: 44,
			eyebrow: 'Heute kommt Picnic',
			title: '17:20–17:40',
			detail: 'in 7 Std.'
		});
		const soon = focusItems(input('16:40', { delivery }))[0];
		expect(soon).toMatchObject({ key: 'delivery', score: 80, tone: 'warn', detail: 'in 40 Min.' });
		const running = focusItems(input('17:25', { delivery }))[0];
		expect(running).toMatchObject({ eyebrow: 'Picnic ist unterwegs', detail: null });
		expect(keys(input('17:45', { delivery }))).not.toContain('delivery');

		const tomorrow = {
			start: t('09:00', '2026-03-11').toISOString(),
			end: t('10:00', '2026-03-11').toISOString()
		};
		expect(focusItems(input('18:00', { delivery: tomorrow }))[0]).toMatchObject({
			key: 'delivery',
			score: 24,
			eyebrow: 'Morgen kommt Picnic'
		});
		expect(keys(input('10:00', { delivery: tomorrow }))).toContain('delivery');
		const later2 = {
			start: t('09:00', '2026-03-13').toISOString(),
			end: t('10:00', '2026-03-13').toISOString()
		};
		expect(keys(input('10:00', { delivery: later2 }))).not.toContain('delivery');
	});

	it('Vorrat: heute Fälliges warnt, morgen zählt abends mehr', () => {
		const today = focusItems(
			input('09:00', { pantry: { names: ['Joghurt', 'Sahne'], days: 0, recipe: '🍝 Lasagne' } })
		)[0];
		expect(today).toMatchObject({
			key: 'pantry',
			score: 54,
			tone: 'warn',
			eyebrow: 'Heute aufbrauchen',
			title: 'Joghurt, Sahne',
			detail: 'Passt zu 🍝 Lasagne',
			href: '/kiosk/shopping/vorrat'
		});
		const many = { names: ['A', 'B', 'C', 'D', 'E'], days: 1, recipe: null };
		expect(focusItems(input('10:00', { pantry: many }))[0]).toMatchObject({
			score: 30,
			title: 'A, B, C +2',
			eyebrow: 'Läuft morgen ab',
			detail: null
		});
		expect(focusItems(input('16:00', { pantry: many }))[0].score).toBe(40);
		expect(focusItems(input('10:00', { pantry: { ...many, days: 2 } }))[0]).toMatchObject({
			score: 17,
			eyebrow: 'Bald aufbrauchen'
		});
		expect(keys(input('10:00', { pantry: { names: [], days: 0, recipe: null } }))).toEqual([]);
	});
});

describe('Schule & Unterwegs', () => {
	const day = (over: Partial<import('./school').SchoolDay> = {}) => ({
		day: '2026-03-10',
		start: '07:55',
		end: '13:15',
		regularStart: '07:55',
		regularEnd: '13:15',
		startPeriod: null,
		changes: [],
		...over
	});

	it('Schule heute: später Beginn morgens ganz vorn, nach Schulschluss weg', () => {
		const late = day({
			start: '09:50',
			startPeriod: 3,
			changes: ['Mathematik (1. Std.) fällt aus']
		});
		const school = [{ memberId: 'lina', today: late, tomorrow: null }];
		expect(focusItems(input('07:00', { school }))[0]).toMatchObject({
			key: 'school:lina:2026-03-10',
			score: 66,
			tone: 'warn',
			eyebrow: 'Lina heute',
			title: 'Erst um 09:50',
			memberIds: ['lina'],
			href: '/kiosk/school'
		});
		expect(focusItems(input('11:00', { school }))[0].score).toBe(42);
		expect(keys(input('13:30', { school }))).toEqual([]);
		const early = [
			{ memberId: 'lina', today: day({ end: '11:30', changes: ['x'] }), tomorrow: null }
		];
		expect(focusItems(input('08:00', { school: early }))[0]).toMatchObject({
			score: 56,
			title: 'Schule aus um 11:30'
		});
		const off = [
			{ memberId: 'lina', today: day({ start: null, end: null, changes: ['a'] }), tomorrow: null }
		];
		expect(focusItems(input('08:00', { school: off }))[0]).toMatchObject({
			score: 64,
			title: 'Schule fällt aus'
		});
		const normal = [{ memberId: 'lina', today: day(), tomorrow: day({ day: '2026-03-11' }) }];
		expect(keys(input('16:00', { school: normal }))).toEqual([]);
	});

	it('Schule morgen erst ab Nachmittag', () => {
		const school = [
			{
				memberId: 'lina',
				today: null,
				tomorrow: day({ day: '2026-03-11', start: '09:50', startPeriod: 3 })
			}
		];
		expect(keys(input('10:00', { school }))).toEqual([]);
		expect(focusItems(input('15:00', { school }))[0]).toMatchObject({
			score: 34,
			eyebrow: 'Lina morgen',
			title: 'Erst um 09:50'
		});
	});

	it('Abfahrt im Zeitfenster: je knapper, desto weiter vorn', () => {
		const dep = (min: number, over: Record<string, unknown> = {}) => ({
			line: 'Bus 42',
			headsign: 'Schulzentrum',
			mode: 'BUS',
			planned: new Date(t('07:00').getTime() + min * 60_000).toISOString(),
			expected: new Date(t('07:00').getTime() + min * 60_000).toISOString(),
			realtime: true,
			cancelled: false,
			track: null,
			color: null,
			...over
		});
		const board = (list: ReturnType<typeof dep>[]) => [
			{
				id: 's1',
				name: 'Lindenplatz',
				walkMinutes: 5,
				memberIds: ['lina'],
				showFrom: '06:30',
				showUntil: '08:30',
				departures: list
			}
		];
		expect(focusItems(input('07:00', { departures: board([dep(6), dep(20)]) }))[0]).toMatchObject({
			key: 'departure:s1',
			score: 88,
			tone: 'alert',
			eyebrow: 'Jetzt los!',
			title: 'Bus 42 → Schulzentrum',
			detail: 'ab Lindenplatz um 07:06 · danach in 15 Min. losgehen',
			memberIds: ['lina']
		});
		expect(focusItems(input('07:00', { departures: board([dep(12)]) }))[0]).toMatchObject({
			score: 70,
			eyebrow: 'In 7 Min. losgehen'
		});
		expect(focusItems(input('07:00', { departures: board([dep(40)]) }))[0].score).toBe(40);
		// Ausfall und nicht mehr Erreichbares zählen nicht
		expect(
			keys(input('07:00', { departures: board([dep(3), dep(10, { cancelled: true })]) }))
		).toEqual([]);
		// außerhalb des Fensters nichts
		expect(keys(input('09:00', { departures: board([dep(130)]) }))).toEqual([]);
		expect(keys(input('07:00', { departures: [{ ...board([])[0], departures: null }] }))).toEqual(
			[]
		);
	});

	it('Pakete', () => {
		const parcels = { out: ['Schuhe', 'Buch', 'Lampe'], expected: [], arrived: [] };
		expect(focusItems(input('10:00', { parcels }))[0]).toMatchObject({
			key: 'parcels',
			score: 48,
			eyebrow: 'Kommt heute',
			title: 'Schuhe, Buch +1'
		});
		expect(focusItems(input('20:00', { parcels }))[0].score).toBe(20);
		expect(
			focusItems(input('10:00', { parcels: { out: [], expected: ['Buch'], arrived: [] } }))[0]
		).toMatchObject({ score: 24, eyebrow: 'Heute erwartet' });
		expect(
			focusItems(
				input('10:00', {
					parcels: { out: [], expected: [], arrived: [{ name: 'Buch', where: 'Packstation' }] }
				})
			)[0]
		).toMatchObject({ key: 'parcels:arrived', score: 30, tone: 'happy', detail: 'Packstation' });
		expect(keys(input('10:00', { parcels: null }))).toEqual([]);
	});
});

describe('Fokus: Gesundheit', () => {
	const slot = (time: string, inMinutes: number, given = false) => ({
		medicationId: 'm1',
		memberId: 'lina',
		name: 'Amoxicillin',
		dose: '5 ml',
		time,
		given,
		inMinutes
	});

	it('meldet Medizin vorher, jetzt und vergessen', () => {
		const at = (inMinutes: number) =>
			focusItems(input('12:00', { doses: [slot('12:00', inMinutes)] })).find((i) =>
				i.key.startsWith('dose:')
			);
		expect(at(25)).toMatchObject({ score: 56, eyebrow: 'Gleich Medizin' });
		expect(at(0)).toMatchObject({ score: 78, tone: 'warn', title: 'Amoxicillin · 5 ml' });
		expect(at(-30)).toMatchObject({ score: 86, tone: 'alert', detail: 'für Lina um 12:00' });
		expect(at(45)).toBeUndefined();
		expect(at(-150)).toBeUndefined();
		const given = focusItems(input('12:00', { doses: [slot('12:00', 0, true)] }));
		expect(given.some((i) => i.key.startsWith('dose:'))).toBe(false);
		// Angemeldet: „für dich“
		const mine = focusItems(input('12:00', { doses: [slot('12:00', 0)], viewerId: 'lina' }));
		expect(mine.find((i) => i.key.startsWith('dose:'))?.detail).toBe('für dich um 12:00');
		// Niemand angemeldet: kein Mittel und keine Person (Gäste vor dem Tablet)
		const shy = focusItems(input('12:00', { doses: [slot('12:00', 0)], discreet: true }));
		expect(shy.find((i) => i.key.startsWith('dose:'))).toMatchObject({
			title: 'Medizin',
			detail: 'um 12:00',
			memberIds: []
		});
	});

	it('zeigt Pollen nur, wenn es für jemanden mindestens mittel wird', () => {
		const pollen = {
			people: [{ id: 'lina', allergies: ['Birke', 'Erle'] }],
			today: { Birke: 3, Erle: 2, Graeser: 3 },
			tomorrow: { Birke: 1 }
		};
		const item = focusItems(input('09:00', { pollen })).find((i) => i.key === 'pollen');
		expect(item).toMatchObject({
			score: 58,
			tone: 'warn',
			title: 'Birke stark, Erle mittel',
			detail: 'betrifft Lina',
			memberIds: ['lina']
		});
		// Abends zählt morgen – da ist es schwach
		expect(focusItems(input('18:00', { pollen })).some((i) => i.key === 'pollen')).toBe(false);
		const none = { ...pollen, people: [{ id: 'mama', allergies: ['Hasel'] }] };
		expect(focusItems(input('09:00', { pollen: none })).some((i) => i.key === 'pollen')).toBe(
			false
		);
	});

	it('erinnert tagsüber an Sonnencreme bei hohem UV-Index', () => {
		const uv = (hhmm: string, value: number) =>
			focusItems(input(hhmm, { uv: value })).find((i) => i.key === 'uv');
		expect(uv('11:00', 7)).toMatchObject({ score: 42, eyebrow: 'UV-Index 7 – hoch' });
		expect(uv('11:00', 9)?.tone).toBe('warn');
		expect(uv('11:00', 5)).toBeUndefined();
		expect(uv('17:00', 9)).toBeUndefined();
	});

	it('meldet Vorsorge und Impfungen', () => {
		const items = focusItems(
			input('10:00', {
				checkups: [
					{
						memberId: 'lina',
						code: 'U7',
						state: 'due',
						tolFrom: '2026-01-01',
						tolTo: '2026-06-01'
					},
					{
						memberId: 'mama',
						code: 'J1',
						state: 'grace',
						tolFrom: '2026-01-01',
						tolTo: '2026-03-20'
					}
				],
				vaccines: [
					{ id: 'v1', memberId: 'lina', name: 'Masern', dueOn: '2026-03-15' },
					{ id: 'v2', memberId: 'lina', name: 'HPV', dueOn: '2026-05-01' }
				]
			})
		);
		expect(items.find((i) => i.key === 'checkup:lina')).toMatchObject({
			score: 36,
			eyebrow: 'U7 ist dran',
			title: 'Vorsorge für Lina'
		});
		expect(items.find((i) => i.key === 'checkup:mama')).toMatchObject({
			score: 62,
			eyebrow: 'J1 bald zu spät',
			detail: 'spätestens bis 20.03.'
		});
		expect(items.find((i) => i.key === 'vacc:v1')).toMatchObject({ eyebrow: 'Impfung am 15.03.' });
		expect(items.some((i) => i.key === 'vacc:v2')).toBe(false);
	});
});

describe('Fokus: Familie', () => {
	it('meldet neue Sprachnachrichten weit vorn', () => {
		const items = focusItems(input('17:00', { voice: { fromIds: ['mama', 'mama'] } }));
		expect(items[0]).toMatchObject({
			key: 'voice',
			eyebrow: '2 neue Sprachnachrichten',
			title: 'von Mama',
			href: '/kiosk/family?tab=voice'
		});
		expect(keys(input('17:00', { voice: { fromIds: [] } }))).not.toContain('voice');
	});

	it('bittet ums Abstimmen – vorn, wenn die angemeldete Person noch fehlt', () => {
		const polls = [{ id: 'p', question: 'Pizza oder Nudeln?', missing: ['lina'] }];
		const lina = focusItems(input('17:00', { polls, viewerId: 'lina' })).find(
			(i) => i.key === 'poll:p'
		);
		expect(lina).toMatchObject({
			score: 58,
			eyebrow: 'Du darfst abstimmen',
			detail: 'Noch nicht: du'
		});
		const all = focusItems(input('17:00', { polls })).find((i) => i.key === 'poll:p');
		expect(all).toMatchObject({ score: 32, detail: 'Noch nicht: Lina' });
		expect(keys(input('17:00', { polls: [{ ...polls[0], missing: [] }] }))).not.toContain('poll:p');
	});

	it('schlägt einen Ausflug nur Freitagnachmittag und am Wochenende vor', () => {
		const outing = { title: 'Zoo', icon: '🌳', place: 'Tiergarten', weatherIcon: '☀️ 12°' };
		const at = (day: string, hhmm: string) => ({
			...input('12:00', { outing }),
			now: t(hhmm, day),
			today: day
		});
		expect(keys(at('2026-03-10', '15:00'))).not.toContain('outing'); // Di
		expect(keys(at('2026-03-13', '13:00'))).not.toContain('outing'); // Fr mittags
		const fri = focusItems(at('2026-03-13', '15:00')).find((i) => i.key === 'outing');
		expect(fri).toMatchObject({ eyebrow: 'Tipp fürs Wochenende', detail: 'Tiergarten · ☀️ 12°' });
		const sat = focusItems(at('2026-03-14', '09:00')).find((i) => i.key === 'outing');
		expect(sat).toMatchObject({ score: 40, eyebrow: 'Heute vielleicht?' });
	});

	it('erinnert an heute vor einem Jahr mit Foto', () => {
		const item = focusItems(
			input('10:00', { memory: { years: 2, title: null, photoId: 'f1', photos: 3 } })
		).find((i) => i.key === 'memory');
		expect(item).toMatchObject({
			eyebrow: 'Heute vor 2 Jahren',
			title: '3 Fotos von damals',
			image: '/media/photo/f1?thumb'
		});
		const ev = focusItems(
			input('10:00', { memory: { years: 1, title: 'Ostsee', photoId: null, photos: 1 } })
		).find((i) => i.key === 'memory');
		expect(ev).toMatchObject({ title: 'Ostsee', detail: '1 Foto', image: null });
	});
});

describe('Fokus: Willkommen zurück (P16)', () => {
	it('steht am Rückkehrtag ganz oben, mit dem Briefing als Detail', () => {
		const items = focusItems(
			input('10:00', {
				welcome: ['Frau Berg hat 3× nach dem Rechten geschaut', 'Morgen: Schwimmen']
			})
		);
		expect(items[0]).toMatchObject({
			key: 'welcome',
			title: 'Willkommen zurück!',
			detail: 'Frau Berg hat 3× nach dem Rechten geschaut · Morgen: Schwimmen'
		});
		expect(focusItems(input('10:00', { welcome: [] }))[0]).toMatchObject({ detail: null });
		expect(keys(input('10:00', { welcome: null }))).not.toContain('welcome');
	});
});

describe('Fokus: Kinder-Selbstständig-Modus (P16)', () => {
	it('steht ganz oben, mit Schritt je Tageszeit und Notfall-Kontakt', () => {
		const selfcare = {
			parents: ['Mama', 'Papa'],
			meal: null,
			contact: { name: 'Oma', phone: '0171 1' }
		};
		const [top] = focusItems(
			input('12:00', { selfcare, meal: { slot: 'lunch', title: 'Nudeln', icon: '🍝' } })
		);
		expect(top).toMatchObject({
			key: 'selfcare',
			eyebrow: 'Im Notfall: Oma (0171 1) oder 112',
			title: 'Mama und Papa sind krank – heute helft ihr mit!',
			detail: 'Mittagessen: Nudeln. Fragt, ob jemand Tee oder Wasser braucht.'
		});
		expect(keys(input('12:00', { selfcare: null }))).not.toContain('selfcare');
	});
});

describe('Haustiere auf der Startseite (P20c)', () => {
	const pet = (late: boolean) => ({
		petId: 'bello',
		name: 'Bello',
		icon: '🐕',
		time: '17:30',
		task: 'Gassi',
		late
	});
	it('zeigt, was beim Tier gerade dran ist – ohne Person', () => {
		const item = focusItems(input('17:20', { pets: [pet(false)] })).find((i) =>
			i.key.startsWith('pet:')
		);
		expect(item).toMatchObject({
			title: 'Bello: Gassi',
			icon: '🐕',
			tone: 'info',
			memberIds: [],
			href: '/kiosk/tiere'
		});
		const late = focusItems(input('18:10', { pets: [pet(true)] })).find((i) =>
			i.key.startsWith('pet:')
		);
		expect(late).toMatchObject({ tone: 'warn', eyebrow: 'Noch nicht erledigt' });
		expect(late!.score).toBeGreaterThan(item!.score);
	});
});
