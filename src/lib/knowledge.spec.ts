import { describe, expect, it } from 'vitest';
import { dayLabel, freshness, knowledgeText, type Access, type Snapshot } from './knowledge';

const base: Snapshot = {
	now: new Date('2026-12-28T09:00:00Z'),
	today: '2026-12-28',
	timezone: 'Europe/Berlin',
	people: [
		{ id: 'p', name: 'Papa', child: false, age: 41, bedtime: null, healthNotes: null },
		{ id: 'b', name: 'Ben', child: true, age: 6, bedtime: '19:30', healthNotes: 'Nussallergie' }
	],
	days: [
		{ day: '2026-12-28', off: 'Weihnachtsferien bis 06.01.', weekend: false },
		{ day: '2026-12-29', off: null, weekend: false }
	],
	calendar: {
		events: [
			{ title: 'Kinderarzt', day: '2026-12-29', time: '10:15', who: ['Ben'], location: null }
		],
		google: { lastSyncAt: new Date('2026-12-26T17:04:00Z'), error: null }
	},
	escorts: [
		{ day: '2026-12-29', child: 'Ben', kind: 'pick', who: null, time: '15:00', status: 'open' },
		{
			day: '2026-12-29',
			child: 'Ben',
			kind: 'bring',
			who: 'Papa',
			time: '07:45',
			status: 'planned'
		}
	],
	absences: [{ name: 'Ben', from: '2026-12-28', to: '2026-12-28', reason: 'krank' }],
	chores: [{ title: 'Spülmaschine', who: 'Ben', done: true, by: 'Ben' }],
	points: [{ name: 'Ben', points: 42 }],
	meals: [{ day: '2026-12-28', title: 'Pfannkuchen' }],
	dishes: [{ name: 'Schoko-Muffins', servings: 12, ingredients: '250 g Mehl\n2 Eier' }],
	pantry: [{ name: 'Mehl', quantity: '400 g', expiresOn: null }],
	shopping: [{ list: 'Einkauf', name: 'Waschmittel', quantity: null, offer: 'Lidl 3,99 €' }],
	medications: [
		{
			person: 'Ben',
			name: 'Fiebersaft',
			dose: '5 ml',
			times: null,
			asNeeded: true,
			lastGiven: new Date('2026-12-28T06:30:00Z'),
			note: null
		}
	],
	deadlines: [{ title: 'Kfz-Steuer', due: '2027-01-15', who: null }],
	appliances: ['Spülmaschine, Modell Bosch SMS4HVI33E, Garantie bis 2027-03-01'],
	parcels: [{ label: 'Druckerpatronen', status: 'in Zustellung', expected: null }],
	waste: [{ day: '2026-12-29', label: 'Papier' }],
	wasteFeed: null,
	babysitter: { note: 'Licht im Flur anlassen', contacts: [{ name: 'Oma', phone: '0171 123' }] },
	tallies: [{ name: 'Ben', label: 'Eis', count: 2 }],
	rules: [
		{ text: 'Süßes nur nach dem Mittagessen', topic: 'Süßes', who: [], author: 'Mama', since: null }
	]
};

const guest: Access = { level: 'guest', viewerId: null, babysitter: false };
const child: Access = { level: 'child', viewerId: 'b', babysitter: false };
const parent: Access = { level: 'parent', viewerId: 'p', babysitter: false };

describe('Familienwissen', () => {
	it('Tage relativ benennen', () => {
		expect(dayLabel('2026-12-28', '2026-12-28')).toBe('heute (Montag, 28.12.)');
		expect(dayLabel('2026-12-29', '2026-12-28')).toBe('morgen (Dienstag, 29.12.)');
		expect(dayLabel('2027-01-01', '2026-12-28')).toBe('Freitag 01.01.');
	});

	it('Datenstand und Fehler der Quelle', () => {
		expect(
			freshness(
				'Kalender',
				{ lastSyncAt: new Date('2026-12-26T17:04:00Z'), error: null },
				'Europe/Berlin'
			)
		).toBe('Quelle: Kalender, zuletzt abgeglichen Sa., 26.12., 18:04');
		expect(
			freshness('Kalender', { lastSyncAt: null, error: 'invalid_grant' }, 'Europe/Berlin')
		).toContain('ACHTUNG: Abgleich klappt gerade nicht');
	});

	it('Gäste: keine Gesundheit, keine Fristen, kein Grund der Abwesenheit', () => {
		const text = knowledgeText(base, guest, 'Wer holt Ben morgen?');
		expect(text).toContain('Ben abholen um 15:00 – NOCH OFFEN');
		expect(text).toContain('Papa bringt Ben um 07:45');
		expect(text).toContain('Ben: heute (Montag, 28.12.)\n');
		expect(text).not.toContain('krank');
		expect(text).not.toContain('Fiebersaft');
		expect(text).not.toContain('Nussallergie');
		expect(text).not.toContain('Kfz-Steuer');
		expect(text).not.toContain('SMS4HVI33E');
		expect(text).not.toContain('Druckerpatronen');
		expect(text).toContain('Schultag');
		expect(text).toContain('frei: Weihnachtsferien');
	});

	it('Kinder sehen Pakete, aber keine Medikamente', () => {
		const text = knowledgeText(base, child, 'Kommt heute ein Paket?');
		expect(text).toContain('Druckerpatronen');
		expect(text).not.toContain('Fiebersaft');
	});

	it('Eltern: Medizin mit letzter Gabe, Fristen; Quelle beim Kalender', () => {
		const text = knowledgeText(base, parent, 'Wann zuletzt Fiebersaft?');
		expect(text).toContain('Ben: Fiebersaft 5 ml bei Bedarf, zuletzt gegeben Mo., 28.12., 07:30');
		expect(text).toContain('Kfz-Steuer');
		expect(text).toContain('## Geräte (Quelle: Geräte-Akte in FamHub');
		expect(text).toContain('- Spülmaschine, Modell Bosch SMS4HVI33E, Garantie bis 2027-03-01');
		expect(text).toContain('zuletzt abgeglichen Sa., 26.12., 18:04');
	});

	it('Babysitter-Modus: Allergien, Schlafenszeit und Nummern auch ohne Anmeldung', () => {
		const text = knowledgeText(base, { ...guest, babysitter: true }, 'Wann muss Ben ins Bett?');
		expect(text).toContain('Schlafenszeit 19:30');
		expect(text).toContain('Nussallergie');
		expect(text).toContain('Telefon Oma: 0171 123');
	});

	it('Gemeintes Rezept mit Zutaten, Regeln wörtlich', () => {
		const text = knowledgeText(base, parent, 'Reicht das Mehl für 24 Muffins?');
		expect(text).toContain('Schoko-Muffins (für 12 Portionen): Zutaten 250 g Mehl; 2 Eier');
		expect(text).toContain('Mehl: 400 g');
		expect(text).toContain('Süßes: „Süßes nur nach dem Mittagessen“ – Mama');
		expect(text).toContain('Ben: Eis 2×');
		expect(knowledgeText(base, parent, 'Ist morgen Schule?')).not.toContain('Zutaten');
	});
});
