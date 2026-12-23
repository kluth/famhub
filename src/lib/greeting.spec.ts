import { describe, expect, it } from 'vitest';
import {
	ageOn,
	cleanGreeting,
	daypartOf,
	greetingPrompt,
	isBirthday,
	shouldTease,
	teaseGreeting,
	templateGreeting,
	type GreetingFacts
} from './greeting';

const base: GreetingFacts = {
	name: 'Lina',
	child: true,
	age: 8,
	time: '07:15',
	weekday: 'Mittwoch',
	birthdayToday: false,
	otherBirthdays: [],
	nextEvent: null,
	openChores: [],
	choresDone: false,
	points: null,
	weather: null
};

/** Wiederholbare Zufallsfolge */
function seeded(seed: number) {
	let s = seed;
	return () => {
		s = (s * 1103515245 + 12345) % 2147483648;
		return s / 2147483648;
	};
}

describe('daypartOf', () => {
	it('teilt den Tag in vier Abschnitte', () => {
		expect(daypartOf('06:00')).toBe('morning');
		expect(daypartOf('12:30')).toBe('midday');
		expect(daypartOf('15:00')).toBe('afternoon');
		expect(daypartOf('19:45')).toBe('evening');
		expect(daypartOf('02:00')).toBe('evening');
	});
});

describe('templateGreeting', () => {
	it('nennt immer den Namen', () => {
		for (let i = 0; i < 30; i++) {
			expect(templateGreeting(base, [], seeded(i))).toContain('Lina');
		}
	});

	it('ist abwechslungsreich', () => {
		const texts = new Set(
			Array.from({ length: 40 }, (_, i) => templateGreeting(base, [], seeded(i * 7 + 1)))
		);
		expect(texts.size).toBeGreaterThan(8);
	});

	it('wiederholt die letzte Begrüßung nicht und beginnt anders', () => {
		const random = seeded(3);
		let recent: string[] = [];
		for (let i = 0; i < 20; i++) {
			const text = templateGreeting(base, recent, random);
			expect(recent).not.toContain(text);
			if (recent[0]) expect(text.split('!')[0]).not.toBe(recent[0].split('!')[0]);
			recent = [text, ...recent].slice(0, 8);
		}
	});

	it('passt zur Tageszeit', () => {
		const evening = Array.from({ length: 20 }, (_, i) =>
			templateGreeting({ ...base, child: false, time: '20:00' }, [], seeded(i))
		);
		expect(evening.some((t) => t.includes('Abend'))).toBe(true);
		expect(evening.some((t) => t.includes('Morgen'))).toBe(false);
	});

	it('gratuliert zum Geburtstag – mit Alter', () => {
		const text = templateGreeting({ ...base, birthdayToday: true, age: 9 }, [], seeded(1));
		expect(text).toMatch(/Geburtstag|Birthday/);
		expect(text).toContain('9');
	});

	it('erinnert an den Geburtstag der anderen', () => {
		const text = templateGreeting({ ...base, otherBirthdays: ['Ben'] }, [], seeded(2));
		expect(text).toContain('Ben Geburtstag');
	});

	it('greift Termin, Aufgaben, Sterne und Wetter auf', () => {
		const facts: GreetingFacts = {
			...base,
			nextEvent: { title: 'Schwimmen', time: '08:00', inMinutes: 45 },
			openChores: ['Zähne putzen'],
			points: 42,
			weather: { temperature: 3, label: 'Bewölkt' }
		};
		const all = Array.from({ length: 60 }, (_, i) => templateGreeting(facts, [], seeded(i))).join(
			' '
		);
		expect(all).toContain('Schwimmen');
		expect(all).toContain('Zähne putzen');
		expect(all).toContain('42 Sterne');
		expect(all).toContain('3 Grad');
	});

	it('Eltern bekommen keine Sterne und keine Kinder-Sprüche', () => {
		const all = Array.from({ length: 40 }, (_, i) =>
			templateGreeting({ ...base, child: false, points: 10, name: 'Mama' }, [], seeded(i))
		).join(' ');
		expect(all).not.toContain('Sterne');
		expect(all).not.toContain('Frühaufsteher');
	});
});

describe('greetingPrompt', () => {
	it('enthält die Fakten und die letzten Begrüßungen', () => {
		const prompt = greetingPrompt(
			{
				...base,
				nextEvent: { title: 'Turnen', time: '16:00', inMinutes: 300 },
				openChores: ['Zimmer aufräumen'],
				points: 5
			},
			['Guten Morgen, Lina!']
		);
		expect(prompt).toContain('Name: Lina');
		expect(prompt).toContain('Kind, 8 Jahre');
		expect(prompt).toContain('Turnen um 16:00');
		expect(prompt).toContain('Zimmer aufräumen');
		expect(prompt).toContain('Gesammelte Sterne: 5');
		expect(prompt).toContain('- Guten Morgen, Lina!');
		expect(prompt).toMatch(/^<fakten>/);
	});
});

describe('cleanGreeting', () => {
	it('entfernt Anführungszeichen, Emojis und Markdown', () => {
		expect(cleanGreeting('„Guten Morgen, **Lina**! 🌞“', 'Lina')).toBe('Guten Morgen, Lina!');
	});

	it('verwirft Texte ohne Namen oder ohne Inhalt', () => {
		expect(cleanGreeting('Guten Morgen!', 'Lina')).toBeNull();
		expect(cleanGreeting('  ', 'Lina')).toBeNull();
	});

	it('kürzt zu lange Texte am Satzende', () => {
		const long = `Hallo Lina! ${'Heute ist ein schöner Tag. '.repeat(20)}`;
		const out = cleanGreeting(long, 'Lina');
		expect(out?.length).toBeLessThanOrEqual(240);
		expect(out?.endsWith('.')).toBe(true);
	});
});

describe('Geburtstag', () => {
	it('rechnet das Alter am Tag', () => {
		expect(ageOn('2017-12-23', '2026-12-23')).toBe(9);
		expect(ageOn('2017-12-24', '2026-12-23')).toBe(8);
		expect(ageOn(null, '2026-12-23')).toBeNull();
		expect(ageOn('kaputt', '2026-12-23')).toBeNull();
	});

	it('erkennt den Geburtstag heute', () => {
		expect(isBirthday('2017-12-23', '2026-12-23')).toBe(true);
		expect(isBirthday('2017-12-22', '2026-12-23')).toBe(false);
		expect(isBirthday(null, '2026-12-23')).toBe(false);
	});
});

describe('Veräppeln', () => {
	it('nur wer darf, nie am eigenen Geburtstag', () => {
		expect(shouldTease('tease', true, false)).toBe(true);
		expect(shouldTease('tease', false, false)).toBe(false);
		expect(shouldTease('tease', true, true)).toBe(false);
		expect(shouldTease('nice', true, false)).toBe(false);
		expect(shouldTease('mixed', true, false, () => 0.2)).toBe(true);
		expect(shouldTease('mixed', true, false, () => 0.8)).toBe(false);
		expect(shouldTease('kaputt', true, false)).toBe(false);
	});
	it('freche Begrüßung: mit Namen, passend zur Lage, freundlich am Ende', () => {
		const morning = teaseGreeting({ ...base, time: '07:00' }, [], () => 0);
		expect(morning).toContain('Lina');
		expect(morning).toMatch(/[.!?]$/);
		const done = teaseGreeting(
			{ ...base, time: '15:00', choresDone: true, weather: null },
			[],
			() => 0
		);
		expect(done).toContain('Wer bist du und was hast du mit Lina gemacht?');
		const chore = teaseGreeting(
			{ ...base, time: '15:00', openChores: ['Zimmer aufräumen'], weather: null },
			[],
			() => 0
		);
		expect(chore).toContain('Zimmer aufräumen hat schon dreimal nach dir gefragt');
	});
	it('vermeidet die letzten Begrüßungen', () => {
		let i = 0;
		const random = () => [0, 0, 0.99, 0.99][i++ % 4];
		const first = teaseGreeting({ ...base, time: '15:00' }, [], () => 0);
		const second = teaseGreeting({ ...base, time: '15:00' }, [first], random);
		expect(second).not.toBe(first);
	});
});
